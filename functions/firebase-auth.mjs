// Server-side verification for Firebase Authentication ID tokens.
//
// The web API key below is a public Firebase client identifier already shipped
// to browsers; it is not a secret. Tokens are verified by Google's Identity
// Toolkit, so the Function never trusts a uid or email sent by the browser.

const DEFAULT_API_KEY = "AIzaSyD-dV2Qk-8Tbkgl_29RUs78izS5PJQQcRY";
const DEFAULT_PROJECT_ID = "james-mbise-photographer";
const LOOKUP_URL = "https://identitytoolkit.googleapis.com/v1/accounts:lookup";

const unavailable = () => Object.assign(new Error("auth_unavailable"), { code: "auth_unavailable" });
const misconfigured = () => Object.assign(new Error("auth_configuration"), { code: "auth_configuration" });

export function createIdTokenVerifier({
  apiKey = DEFAULT_API_KEY,
  projectId = DEFAULT_PROJECT_ID,
  fetchImpl = fetch,
} = {}) {
  if (!apiKey) throw misconfigured();

  return async function verifyIdToken(idToken) {
    if (typeof idToken !== "string" || idToken.length < 100 || idToken.length > 4096) return null;

    let response;
    try {
      response = await fetchImpl(`${LOOKUP_URL}?key=${encodeURIComponent(apiKey)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw unavailable();
    }

    let payload = null;
    try {
      payload = await response.json();
    } catch {
      // Keep the status-based handling below.
    }

    if (!response.ok) {
      const message = String(payload?.error?.message || "");
      if (/API_KEY_INVALID|API_KEY_SERVICE_BLOCKED|API_KEY_HTTP_REFERRER_BLOCKED|API_KEY_IP_ADDRESS_BLOCKED|PROJECT_NOT_FOUND|SERVICE_DISABLED/.test(message)) {
        throw misconfigured();
      }
      if (response.status >= 500 || response.status === 429) throw unavailable();
      return null;
    }

    const user = payload?.users?.[0];
    if (!user || typeof user.localId !== "string" || typeof user.email !== "string") return null;
    if (user.disabled === true) return null;

    return {
      uid: user.localId,
      email: user.email,
      emailVerified: user.emailVerified === true,
      name: typeof user.displayName === "string" ? user.displayName : null,
      picture: typeof user.photoUrl === "string" ? user.photoUrl : null,
      projectId,
    };
  };
}
