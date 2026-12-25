const message = document.getElementById("message");
const authForm = document.getElementById("authForm");
const authPanel = document.getElementById("authPanel");
const signedInPanel = document.getElementById("signedInPanel");
const modeSwitch = document.getElementById("modeSwitch");
const heading = document.getElementById("heading");
const intro = document.getElementById("intro");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const newPasswordInput = document.getElementById("newPassword");
const ageConsentInput = document.getElementById("ageConsent");
const passwordField = document.getElementById("passwordField");
const newPasswordField = document.getElementById("newPasswordField");
const ageConsentField = document.getElementById("ageConsentField");
const submitButton = document.getElementById("submitButton");
const forgotPasswordButton = document.getElementById("forgotPasswordButton");
const backToSignInButton = document.getElementById("backToSignInButton");
const signOutButton = document.getElementById("signOutButton");
const userEmail = document.getElementById("userEmail");

let mode = "signIn";

function showMessage(text, kind = "info") {
  message.textContent = text;
  message.dataset.kind = kind;
  message.setAttribute("role", kind === "error" ? "alert" : "status");
}

function setMode(nextMode) {
  mode = nextMode;
  const recovery = mode === "recovery";
  const updatingPassword = mode === "updatePassword";
  const signingUp = mode === "signUp";

  modeSwitch.hidden = recovery || updatingPassword;
  passwordField.hidden = recovery || updatingPassword;
  newPasswordField.hidden = !updatingPassword;
  ageConsentField.hidden = !signingUp;
  forgotPasswordButton.hidden = recovery || updatingPassword || signingUp;
  backToSignInButton.hidden = !recovery && !updatingPassword;
  passwordInput.required = !recovery && !updatingPassword;
  passwordInput.autocomplete = signingUp ? "new-password" : "current-password";
  newPasswordInput.required = updatingPassword;
  ageConsentInput.required = signingUp;

  heading.textContent = {
    signIn: "Welcome back",
    signUp: "Create your account",
    recovery: "Reset your password",
    updatePassword: "Choose a new password"
  }[mode];
  intro.textContent = {
    signIn: "Sign in to your account.",
    signUp: "Create an account using your email address.",
    recovery: "We will email you a secure password reset link.",
    updatePassword: "Set a new password for your account."
  }[mode];
  submitButton.textContent = {
    signIn: "Sign in",
    signUp: "Create account",
    recovery: "Send reset link",
    updatePassword: "Save new password"
  }[mode];

  modeSwitch.querySelectorAll("[data-mode]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
  });
}

function setBusy(isBusy) {
  submitButton.disabled = isBusy;
  forgotPasswordButton.disabled = isBusy;
  backToSignInButton.disabled = isBusy;
  modeSwitch.querySelectorAll("button").forEach((button) => {
    button.disabled = isBusy;
  });
}

function setSignedIn(session) {
  const signedIn = Boolean(session?.user);
  authPanel.hidden = signedIn;
  signedInPanel.hidden = !signedIn;
  userEmail.textContent = session?.user?.email ?? "";
}

function disableAuth(messageText) {
  showMessage(messageText, "error");
  authForm.querySelectorAll("input, button").forEach((control) => {
    control.disabled = true;
  });
  modeSwitch.querySelectorAll("button").forEach((button) => {
    button.disabled = true;
  });
  forgotPasswordButton.disabled = true;
}

const config = window.SUPABASE_CONFIG;
const hasConfig = config
  && typeof config.url === "string"
  && typeof config.anonKey === "string"
  && config.url.startsWith("https://")
  && !config.url.includes("YOUR_PROJECT_REF")
  && config.anonKey.length > 20
  && !config.anonKey.includes("YOUR_SUPABASE");

if (!hasConfig) {
  disableAuth("Authentication is not configured yet. Add your Supabase project URL and publishable/anon key to supabase-config.js.");
} else {
  startAuth(config);
}

async function startAuth(supabaseConfig) {
  try {
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm");
    const supabase = createClient(supabaseConfig.url, supabaseConfig.anonKey);

    modeSwitch.addEventListener("click", (event) => {
      const button = event.target.closest("[data-mode]");
      if (!button) return;
      showMessage("");
      setMode(button.dataset.mode);
    });

    forgotPasswordButton.addEventListener("click", () => {
      showMessage("");
      setMode("recovery");
    });

    backToSignInButton.addEventListener("click", () => {
      showMessage("");
      setMode("signIn");
    });

    authForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      showMessage("");
      setBusy(true);

      try {
        const email = emailInput.value.trim();
        let result;

        if (mode === "signIn") {
          result = await supabase.auth.signInWithPassword({
            email,
            password: passwordInput.value
          });
        } else if (mode === "signUp") {
          if (!ageConsentInput.checked) {
            showMessage("Please confirm that you are at least 18 years old.", "error");
            return;
          }
          result = await supabase.auth.signUp({
            email,
            password: passwordInput.value,
            options: {
              emailRedirectTo: new URL("auth.html", window.location.href).href
            }
          });
        } else if (mode === "recovery") {
          result = await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: new URL("auth.html", window.location.href).href
          });
        } else {
          result = await supabase.auth.updateUser({
            password: newPasswordInput.value
          });
        }

        if (result.error) throw result.error;

        if (mode === "signUp" && !result.data.session) {
          showMessage("Check your email for a confirmation link to finish creating your account.", "success");
        } else if (mode === "recovery") {
          showMessage("If an account exists for that email, a password reset link has been sent.", "success");
        } else if (mode === "updatePassword") {
          showMessage("Your password has been updated.", "success");
          setSignedIn({ user: result.data.user });
        } else {
          setSignedIn(result.data.session);
          showMessage("You are signed in.", "success");
        }
      } catch (error) {
        console.error("Authentication request failed:", error);
        showMessage(error.message || "The authentication request failed. Please try again.", "error");
      } finally {
        setBusy(false);
      }
    });

    signOutButton.addEventListener("click", async () => {
      signOutButton.disabled = true;
      try {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
        setSignedIn(null);
        setMode("signIn");
        showMessage("You have signed out.", "success");
      } catch (error) {
        console.error("Sign out failed:", error);
        showMessage(error.message || "Sign out failed. Please try again.", "error");
      } finally {
        signOutButton.disabled = false;
      }
    });

    supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        setSignedIn(null);
        setMode("updatePassword");
        showMessage("Verify your email and choose a new password.", "info");
      } else if (event === "SIGNED_OUT") {
        setSignedIn(null);
      } else if (session && mode !== "updatePassword") {
        setSignedIn(session);
      }
    });

    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    setSignedIn(data.session);
  } catch (error) {
    console.error("Could not initialize Supabase Authentication:", error);
    disableAuth("Could not load authentication. Check your Supabase settings and network connection, then reload this page.");
  }
}

setMode("signIn");
