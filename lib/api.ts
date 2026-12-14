import { firebaseIdToken } from "@/lib/firebase";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number = 0,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const STORE_UNAVAILABLE_MESSAGE = "The store is temporarily unavailable. Please try again in a moment.";

const MESSAGES: Record<string, string> = {
  invalid_input: "Please check the details and try again.",
  payload_too_large: "That message is too long.",
  network_error: "We could not reach the studio service. Check your connection.",
  request_timeout: "The request took too long. Please try again.",
  firestore_unavailable: STORE_UNAVAILABLE_MESSAGE,
  invalid_response: "The studio service returned an unexpected response.",
  access_denied: "Sign in with a studio account to continue.",
  forbidden: "This account does not have studio access.",
  admin_not_setup: "The studio owner has not claimed this dashboard yet.",
  already_claimed: "This studio dashboard has already been claimed by another account.",
  not_found: "That record could not be found.",
  order_unavailable: "The order could not be saved. Please try again.",
  contact_unavailable: "The message could not be saved. Please try again.",
  chat_unavailable: "The chat could not be reached. Please try again.",
  invoice_unavailable: "The invoice could not be prepared. Please try again.",
  invoice_immutable: "This invoice is finalised. Create a correction instead of editing it.",
  invoice_not_finalized: "Finalise the invoice before recording payments.",
  invoice_cancelled: "This invoice has been cancelled.",
  invoice_busy: "Another change to this invoice is in progress. Try again in a moment.",
  payment_invalid: "Check the payment amount and method, then try again.",
  payment_exceeds_balance: "That payment is larger than the balance still due.",
  webhook_unconfigured: "Payment webhooks are not configured yet.",
  webhook_signature_invalid: "The payment provider signature did not match.",
  group_unavailable: "That safari group is no longer accepting requests.",
  group_full: "There are not enough places left on this departure.",
  count_unavailable: "Studio totals are temporarily unavailable.",
  request_failed: "The request failed. Please try again.",
  product_unavailable: "That product is no longer in the store.",
  stock_unavailable: "That option has just sold out. Reduce the quantity or choose another size.",
  shipping_unavailable: "We cannot ship to that destination yet. Write to the studio and we will arrange it.",
  discount_invalid: "That discount code is not valid for this order.",
  store_unavailable: "The store service is temporarily unavailable. Please try again.",
  login_required: "Your studio session has ended. Sign in again to continue.",
  invalid_credentials: "That email and password do not match the studio account.",
  invalid_code: "That verification code was not accepted. Use the current code from your authenticator app or one recovery code.",
  studio_configured: "The studio account has already been set up. Sign in instead.",
  owner_signin_required: "Confirm the site owner’s Qoder sign-in again to continue studio setup.",
  rate_limited: "Too many attempts. Wait a few minutes and try again.",
  limiter_busy: "The studio service is busy. Please try again in a moment.",
  limiter_unavailable: "Sign-in checks are temporarily unavailable. Please try again shortly.",
  session_unavailable: "The studio service could not start a session. Please try again.",
  desk_not_ready: "The studio account database has not been set up yet.",
  access_blocked: "This network has been temporarily blocked after unusual activity. Write to the studio if you need access.",
  security_unavailable: "Security settings could not be saved because the security database has not been set up yet.",
  invalid_block_target: "Block private or local network addresses (for example 10.x or 192.168.x) so ordinary visitors are never cut off.",
  invalid_token: "Your sign-in has expired. Please sign in again.",
  email_unverified: "Verify your email address first, then try again.",
  auth_unavailable: "Sign-in is temporarily unavailable. Please try again.",
  auth_configuration: "Sign-in is not configured correctly. Please contact the studio.",
  customer_unavailable: "Your account could not be loaded. Please try again.",
  operator_setup_required: "Set up your operator workspace before opening the desk.",
  email_verification_required: "Verify your email address to accept the team invitation.",
  invitation_unavailable: "That team invitation could not be completed. Ask the workspace owner to resend it.",
  member_exists: "That person already has access to this workspace.",
  override_reason_required: "Add a short reason before overriding the calculated price.",
  invalid_date_range: "The departure date must be on or after the arrival date.",
  reference_unavailable: "A package reference could not be generated. Try again.",
  not_ready: "Finish the missing details before issuing this proposal.",
  proposal_not_found: "This proposal link is not available. It may have been revoked or replaced.",
  proposal_expired: "This proposal link has expired. Ask the operator for a fresh link.",
  proposal_superseded: "A newer version of this proposal has been issued. Open the latest link.",
  proposal_already_accepted: "This proposal version has already been accepted.",
  proposal_declined: "This proposal was declined. Ask the operator for a revised version.",
  travelers_not_requested: "The operator has not requested traveller details for this proposal.",
  deposit_required: "Record the required deposit before confirming this booking.",
  cancel_reason_required: "Add a short reason when cancelling a booking.",
  invalid_transition: "That status change is not allowed from the booking's current state.",
  gateway_unconfigured: "No card payment provider is connected. Record the payment manually when it arrives.",
};

export async function requestJson(
  path: string,
  init: RequestInit = {},
): Promise<Record<string, unknown>> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  const controller = new AbortController();
  const externalSignal = init.signal;
  let timedOut = false;
  const onAbort = () => controller.abort();
  if (externalSignal?.aborted) controller.abort();
  else externalSignal?.addEventListener("abort", onAbort, { once: true });
  const timeout = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 18000);
  let response: Response;
  try {
    response = await fetch(`/functions/v1/app${path}`, {
      ...init,
      signal: controller.signal,
      headers,
      credentials: "same-origin",
    });
  } catch (cause) {
    if (externalSignal?.aborted) throw cause;
    if (timedOut) throw new ApiError(MESSAGES.request_timeout, "request_timeout");
    throw new ApiError(MESSAGES.network_error, "network_error");
  } finally {
    globalThis.clearTimeout(timeout);
    externalSignal?.removeEventListener("abort", onAbort);
  }
  if (response.status === 401 || response.status === 403) {
    let code = response.status === 401 ? "access_denied" : "forbidden";
    try {
      const denied = (await response.json()) as { error?: string };
      if (typeof denied?.error === "string") code = denied.error;
    } catch {
      // Keep the status-derived code.
    }
    throw new ApiError(
      MESSAGES[code] ?? MESSAGES.access_denied,
      code,
      response.status,
    );
  }
  if (response.redirected || !response.headers.get("content-type")?.includes("application/json")) {
    throw new ApiError(MESSAGES.invalid_response, "invalid_response", response.status);
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new ApiError(MESSAGES.invalid_response, "invalid_response", response.status);
  }
  const body = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  if (!response.ok || body.ok === false) {
    const code = typeof body.error === "string" ? body.error : "request_failed";
    throw new ApiError(MESSAGES[code] ?? MESSAGES.request_failed, code, response.status);
  }
  return body;
}

export function postJson(path: string, payload: unknown) {
  return requestJson(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

// Studio desk writes carry a custom header so the Function can reject
// cross-site form posts; the session itself rides in an HttpOnly cookie.
export function studioPost(path: string, payload: unknown) {
  return requestJson(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-studio-request": "1",
    },
    body: JSON.stringify(payload),
  });
}

export function studioAuthedPost(path: string, payload: unknown, token: string) {
  return requestJson(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-studio-request": "1",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
}

async function authedRequest(path: string, init: RequestInit = {}) {
  const token = await firebaseIdToken();
  if (!token) throw new ApiError(MESSAGES.invalid_token, "invalid_token", 401);
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  return requestJson(path, { ...init, headers });
}

export function authRequestJson(path: string, init: RequestInit = {}) {
  return authedRequest(path, init);
}

export function authPostJson(path: string, payload: unknown) {
  return authedRequest(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function authPatchJson(path: string, payload: unknown) {
  return authedRequest(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}
