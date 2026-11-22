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
