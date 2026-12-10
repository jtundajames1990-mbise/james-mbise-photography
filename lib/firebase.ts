import type { FirebaseApp } from "firebase/app";
import type { Auth } from "firebase/auth";
import type { Analytics } from "firebase/analytics";

// Firebase web config is a public client identifier; access is governed by
// Firebase Security Rules, not by hiding these values.
const firebaseConfig = {
  apiKey: "AIzaSyD-dV2Qk-8Tbkgl_29RUs78izS5PJQQcRY",
  authDomain: "james-mbise-photographer.firebaseapp.com",
  projectId: "james-mbise-photographer",
  storageBucket: "james-mbise-photographer.firebasestorage.app",
  messagingSenderId: "626611454839",
  appId: "1:626611454839:web:5e6d17af7ee641f9e65772",
  measurementId: "G-K64CY216Q9",
};

let appPromise: Promise<FirebaseApp> | null = null;
let initPromise: Promise<void> | null = null;
let auth: Auth | null = null;
let analytics: Analytics | null = null;
let autoCoveredPath: string | null = null;

async function loadApp() {
  appPromise ??= import("firebase/app").then(({ initializeApp, getApp, getApps }) =>
    getApps().length ? getApp() : initializeApp(firebaseConfig),
  );
  return appPromise;
}

export async function initFirebase() {
  initPromise ??= (async () => {
    const app = await loadApp();
    const [{ getAuth }, analyticsSdk] = await Promise.all([
      import("firebase/auth"),
      import("firebase/analytics"),
    ]);

    auth = getAuth(app);

    try {
      analytics = analyticsSdk.initializeAnalytics(app);
      autoCoveredPath =
        window.location.pathname === "/"
          ? "/"
          : window.location.pathname.replace(/\/+$/, "");
    } catch {
      analytics = null;
    }
  })();
  return initPromise;
}

export function getFirebaseAuth() {
  return auth;
}

export async function requireFirebaseAuth() {
  await initFirebase();
  if (!auth) throw new Error("firebase_unavailable");
  return auth;
}

export async function firebaseIdToken(forceRefresh = false) {
  await initFirebase();
  const user = auth?.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export async function firebaseSignOut() {
  await initFirebase();
  const current = auth;
  if (!current) return;
  const { signOut } = await import("firebase/auth");
  await signOut(current);
}

export async function firebaseSignIn(email: string, password: string) {
  const current = await requireFirebaseAuth();
  const { signInWithEmailAndPassword } = await import("firebase/auth");
  return signInWithEmailAndPassword(current, email, password);
}

export async function firebaseCreateAccount(email: string, password: string, displayName?: string) {
  const current = await requireFirebaseAuth();
  const { createUserWithEmailAndPassword, updateProfile } = await import("firebase/auth");
  const credential = await createUserWithEmailAndPassword(current, email, password);
  if (displayName?.trim()) {
    try {
      await updateProfile(credential.user, { displayName: displayName.trim() });
    } catch {
      // The profile name is cosmetic; the account itself is already created.
    }
  }
  return credential;
}

export async function firebaseSendVerification() {
  const current = await requireFirebaseAuth();
  if (!current.currentUser) throw new Error("firebase_unavailable");
  const { sendEmailVerification } = await import("firebase/auth");
  await sendEmailVerification(current.currentUser);
}

export async function firebaseSendPasswordReset(email: string) {
  const current = await requireFirebaseAuth();
  const { sendPasswordResetEmail } = await import("firebase/auth");
  await sendPasswordResetEmail(current, email);
}

export async function firebaseChangePassword(currentPassword: string, newPassword: string) {
  const current = await requireFirebaseAuth();
  const user = current.currentUser;
  if (!user?.email) throw new Error("firebase_unavailable");
  const { EmailAuthProvider, reauthenticateWithCredential, updatePassword } = await import("firebase/auth");
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword));
  await updatePassword(user, newPassword);
}

const AUTH_MESSAGES: Record<string, string> = {
  "auth/invalid-email": "Enter a valid email address.",
  "auth/missing-email": "Enter your email address.",
  "auth/missing-password": "Enter your password.",
  "auth/weak-password": "Choose a stronger password with at least 8 characters.",
  "auth/email-already-in-use": "An account already exists for that email. Sign in instead.",
  "auth/invalid-credential": "That email and password do not match an account.",
  "auth/wrong-password": "That email and password do not match an account.",
  "auth/user-not-found": "That email and password do not match an account.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
  "auth/network-request-failed": "We could not reach Firebase. Check your connection and try again.",
  "auth/operation-not-allowed": "Email and password sign-in is not enabled in Firebase yet.",
  "auth/configuration-not-found": "Email and password sign-in is not enabled in Firebase yet.",
  "auth/requires-recent-login": "Sign in again before changing the password.",
  "auth/user-disabled": "This account has been disabled.",
  "auth/unauthorized-domain": "This site is not yet authorised in Firebase Authentication.",
  "auth/invalid-api-key": "The Firebase API key is not valid.",
  "auth/internal-error": "Firebase could not complete that request. Please try again.",
  firebase_unavailable: "Firebase sign-in is not available right now. Reload and try again.",
};

export function firebaseAuthMessage(error: unknown) {
  const coded =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code || "")
      : "";
  const code = coded || (error instanceof Error ? error.message : "");
  return AUTH_MESSAGES[code] ?? "Firebase could not complete that request. Please try again.";
}

export async function trackPageView(path: string) {
  if (typeof window === "undefined") return;
  await initFirebase();
  if (!analytics) return;

  // Firebase sends one page_view when Analytics initialises. Reuse it when the
  // route has not changed, and log each later client-side navigation once.
  const covered = autoCoveredPath;
  autoCoveredPath = null;
  if (covered === path) return;

  const { logEvent } = await import("firebase/analytics");
  logEvent(analytics, "page_view", {
    page_path: path,
    page_location: window.location.href,
    page_title: document.title,
  });
}
