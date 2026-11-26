import { useCallback, useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { Link } from "@/lib/router";
import {
  firebaseAuthMessage,
  firebaseCreateAccount,
  firebaseSendPasswordReset,
  firebaseSendVerification,
  firebaseSignIn,
  firebaseSignOut,
  requireFirebaseAuth,
} from "@/lib/firebase";
import {
  ApiError,
  authPostJson,
  authRequestJson,
} from "@/lib/api";
import { btnOutline, btnPrimary, fieldClass, shell } from "@/lib/styles";
import { BrandWordmark } from "@/components/site/BrandMark";

type AuthMode = "signin" | "signup" | "reset";

type CustomerProfile = {
  email: string;
  name: string | null;
  phone: string | null;
  emailVerified: boolean;
  createdAt: string;
};

type OrderItem = {
  name: string;
  variant: string | null;
  qty: number;
  price: number;
  image: string | null;
  demo: boolean;
};

type CustomerOrder = {
  id: string;
  kind: "store" | "print";
  number: string;
  createdAt: string;
  status: string;
  paymentStatus: string | null;
  subtotal: number;
  shipping: number;
  discountTotal: number;
  total: number;
  currency: string;
  city: string | null;
  country: string | null;
  testMode: boolean;
  items: OrderItem[];
};

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormat.format(date);
}

function formatMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat(currency === "TZS" ? "en-TZ" : "en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(Number(value) || 0);
  } catch {
    return `${currency} ${Math.round(Number(value) || 0).toLocaleString()}`;
  }
}

const statusLabel = (status: string) => String(status || "").replaceAll("_", " ");

const messageOf = (error: unknown) =>
  error instanceof ApiError ? error.message : firebaseAuthMessage(error);

export function Account() {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<AuthMode>("signin");

  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loadingAccount, setLoadingAccount] = useState(false);
  const [accountError, setAccountError] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    let alive = true;
    let unsubscribe = () => {};

    void (async () => {
      try {
        const auth = await requireFirebaseAuth();
        const { onAuthStateChanged } = await import("firebase/auth");
        unsubscribe = onAuthStateChanged(auth, (next) => {
          if (!alive) return;
          setUser(next);
          setReady(true);
        });
      } catch (err) {
        if (!alive) return;
        setError(messageOf(err));
        setReady(true);
      }
    })();

    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setOrders([]);
      setAccountError("");
    }
  }, [user]);

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoadingAccount(true);
    setAccountError("");
    try {
      const session = await authPostJson("/api/customer/session", {});
      const next = session.customer as CustomerProfile | undefined;
      if (next) setProfile(next);
      if (next?.emailVerified) {
        const data = await authRequestJson("/api/customer/orders");
        setOrders(Array.isArray(data.orders) ? (data.orders as CustomerOrder[]) : []);
      } else {
        setOrders([]);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "email_unverified") {
        setOrders([]);
      } else {
        setAccountError(messageOf(err));
      }
    } finally {
      setLoadingAccount(false);
    }
  }, [user]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const clearMessages = () => {
    setError("");
    setNotice("");
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setResetSent(false);
    clearMessages();
  };

  const signIn = async (event: React.FormEvent) => {
    event.preventDefault();
    clearMessages();
    setBusy(true);
    try {
      await firebaseSignIn(email.trim(), password);
      await authPostJson("/api/customer/session", {});
      setPassword("");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const signUp = async (event: React.FormEvent) => {
    event.preventDefault();
    clearMessages();
    if ([...password].length < 8) {
      setError("Choose a password with at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const displayName = name.trim();
      await firebaseCreateAccount(email.trim(), password, displayName || undefined);
      try {
        await firebaseSendVerification();
      } catch {
        setNotice("Account created. The verification email could not be sent yet — resend it from your account.");
      }
      await authPostJson("/api/customer/session", { name: displayName || undefined });
      setNotice((current) =>
        current || `Account created. Check ${email.trim()} for the verification link.`,
      );
      setPassword("");
      setConfirm("");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    clearMessages();
    setBusy(true);
    try {
      await firebaseSendPasswordReset(email.trim());
      setResetSent(true);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const resendVerification = async () => {
    if (!user) return;
    clearMessages();
    setBusy(true);
    try {
      await firebaseSendVerification();
      setNotice(`Verification email sent to ${user.email}.`);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const checkVerification = async () => {
    if (!user) return;
    clearMessages();
    setBusy(true);
    try {
      await user.reload();
      await user.getIdToken(true);
      await refresh();
      setNotice(user.emailVerified ? "Email verified. Your orders are now visible." : "Still waiting for the verification link.");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    clearMessages();
    setBusy(true);
    try {
      await firebaseSignOut();
      setMode("signin");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  if (!ready) {
    return (
      <main className={`${shell} flex min-h-[55vh] items-center justify-center py-24`}>
        <p className="label-caps text-muted-foreground">Opening your account…</p>
      </main>
    );
  }

  return (
    <main className={`${shell} py-16 lg:py-24`}>
      <div className="mx-auto max-w-6xl">
        <header className="max-w-2xl">
          <p className="label-caps text-champagne">Customer account</p>
          <h1 className="font-display type-page mt-3">
            {user
              ? profile?.name
                ? `Hello, ${profile.name}.`
                : "Your account."
              : "Keep your orders together."}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            {user
              ? "Your Safari Store and print orders, linked to the email you signed in with."
              : "Sign in or create an account with your email. Guest checkout still works without one."}
          </p>
        </header>

        {error && (
          <p role="alert" className="mt-6 border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </p>
        )}
        {notice && (
          <p className="mt-6 border border-champagne/40 bg-champagne/10 px-4 py-3 text-sm text-ivory">
            {notice}
          </p>
        )}

        {user ? (
          <div className="mt-10 grid gap-8 lg:grid-cols-[0.85fr_1.15fr]">
            <section className="h-fit border border-line bg-deep/60 p-6">
              <BrandWordmark compact />
              <p className="label-caps mt-6 text-muted-foreground">Account</p>
              <dl className="mt-5 text-sm">
                <div className="flex justify-between gap-4 border-b border-line py-3">
                  <dt className="text-muted-foreground">Email</dt>
                  <dd className="text-right break-all">{user.email}</dd>
                </div>
                <div className="flex justify-between gap-4 border-b border-line py-3">
                  <dt className="text-muted-foreground">Name</dt>
                  <dd className="text-right">{profile?.name || user.displayName || "—"}</dd>
                </div>
                <div className="flex justify-between gap-4 border-b border-line py-3">
                  <dt className="text-muted-foreground">Email status</dt>
                  <dd className={`text-right ${user.emailVerified ? "text-champagne" : "text-ivory"}`}>
                    {user.emailVerified ? "Verified" : "Not verified"}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 py-3">
                  <dt className="text-muted-foreground">Member since</dt>
                  <dd className="text-right">{profile?.createdAt ? formatDate(profile.createdAt) : "—"}</dd>
                </div>
              </dl>

              {!user.emailVerified && (
                <div className="mt-5 border border-champagne/40 bg-champagne/10 px-4 py-4">
                  <p className="text-sm leading-relaxed">
                    Verify your email to see orders placed with this address.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => void resendVerification()} disabled={busy} className="label-caps border border-champagne/60 px-3 py-2 text-champagne hover:bg-champagne/10">
                      Resend link
                    </button>
                    <button type="button" onClick={() => void checkVerification()} disabled={busy} className="label-caps border border-line px-3 py-2 hover:bg-ivory/5">
                      I have verified
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-6 flex flex-wrap gap-3">
                <Link to="/safari-store" className="label-caps border border-line px-4 py-3 hover:bg-ivory/5">
                  Browse the store
                </Link>
                <button type="button" onClick={() => void signOut()} disabled={busy} className={btnOutline}>
                  Sign out
                </button>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                Password resets are sent by Firebase to your email address.{" "}
                <button
                  type="button"
                  onClick={() => void (async () => {
                    try {
                      if (user.email) await firebaseSendPasswordReset(user.email);
                      setNotice(`Password reset link sent to ${user.email}.`);
                    } catch (err) {
                      setError(messageOf(err));
                    }
                  })()}
                  className="underline underline-offset-4 hover:text-ivory"
                >
                  Send a reset link
                </button>
                .
              </p>
            </section>

            <section>
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
                <div>
                  <p className="label-caps text-muted-foreground">Orders</p>
                  <h2 className="font-display mt-2 text-3xl">Order history</h2>
                </div>
                <button type="button" onClick={() => void refresh()} disabled={loadingAccount} className="label-caps text-muted-foreground underline underline-offset-4 hover:text-ivory">
                  {loadingAccount ? "Refreshing…" : "Refresh"}
                </button>
              </div>

              {accountError && <p className="mt-4 text-sm text-destructive">{accountError}</p>}

              {!user.emailVerified ? (
                <p className="mt-6 border border-line px-4 py-8 text-sm leading-relaxed text-muted-foreground">
                  Verify your email address to see orders placed with {user.email}.
                </p>
              ) : loadingAccount && orders.length === 0 ? (
                <p className="mt-6 text-sm text-muted-foreground">Loading your orders…</p>
              ) : orders.length === 0 ? (
                <div className="mt-6 border border-line px-4 py-10">
                  <p className="font-display text-2xl">No orders yet.</p>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    Orders placed with {user.email} will appear here. Guest checkout is still available.
                  </p>
                </div>
              ) : (
                <ul className="mt-6 space-y-4">
                  {orders.map((order) => (
                    <li key={`${order.kind}-${order.id}`} className="border border-line bg-deep/50">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
                        <div>
                          <p className="label-caps text-champagne">
                            {order.kind === "store" ? "Safari Store" : "Print order"}
                          </p>
                          <p className="mt-1 font-display text-lg">{order.number}</p>
                          <p className="text-xs text-muted-foreground">{formatDate(order.createdAt)}</p>
                        </div>
                        <span className="label-caps border border-line px-2 py-1 text-muted-foreground">
                          {statusLabel(order.status)}
                        </span>
                      </div>
                      <ul className="divide-y divide-line px-4">
                        {order.items.map((item, index) => (
                          <li key={`${item.name}-${index}`} className="flex justify-between gap-4 py-3 text-sm">
                            <div>
                              <p>
                                {item.name}
                                {item.demo && (
                                  <span className="ml-2 border border-champagne/50 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-champagne">
                                    Demo
                                  </span>
                                )}
                              </p>
                              {item.variant && <p className="mt-0.5 text-xs text-muted-foreground">{item.variant}</p>}
                            </div>
                            <p className="whitespace-nowrap text-muted-foreground">× {item.qty}</p>
                          </li>
                        ))}
                      </ul>
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {order.kind === "print"
                            ? "The studio confirms print orders by email."
                            : order.testMode
                              ? "Test mode — no payment provider is connected."
                              : ""}
                        </p>
                        <p className="font-display text-lg">{formatMoney(order.total, order.currency)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        ) : (
          <div className="mt-10 grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
            <aside className="max-w-md">
              <p className="label-caps text-muted-foreground">Why sign in</p>
              <ul className="mt-5 space-y-4 text-sm leading-relaxed text-muted-foreground">
                <li>See Safari Store and print orders in one place.</li>
                <li>Verify your email so your order history stays yours.</li>
                <li>Reset your password from your inbox whenever you need to.</li>
              </ul>
              <p className="mt-6 text-sm leading-relaxed text-muted-foreground">
                Guest checkout remains available. An account only links orders
                already placed with the same email after you verify it.
              </p>
              <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
                Looking for the studio desk?{" "}
                <Link to="/admin" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-ivory">
                  Open the studio sign-in
                </Link>
                .
              </p>
            </aside>

            <section className="border border-line bg-deep/60 p-6 sm:p-8">
              <BrandWordmark compact />
              <div className="mt-6 flex gap-2 border-b border-line pb-4">
                {(["signin", "signup"] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => switchMode(item)}
                    className={`label-caps inline-flex min-h-11 items-center border px-3 py-2 transition-colors ${
                      mode === item
                        ? "border-champagne bg-champagne/10 text-champagne"
                        : "border-transparent text-muted-foreground hover:border-line hover:text-ivory"
                    }`}
                  >
                    {item === "signin" ? "Sign in" : "Create account"}
                  </button>
                ))}
              </div>

              {mode === "reset" ? (
                resetSent ? (
                  <div className="mt-6">
                    <p className="font-display text-2xl">Check your inbox.</p>
                    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                      Firebase sent a password reset link to {email.trim()}. After
                      choosing a new password, sign in here.
                    </p>
                    <button type="button" onClick={() => switchMode("signin")} className={`${btnPrimary} mt-6 w-full`}>
                      Back to sign in
                    </button>
                  </div>
                ) : (
                  <form onSubmit={resetPassword} className="mt-6">
                    <p className="font-display text-2xl">Reset your password.</p>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      Firebase will email you a secure reset link.
                    </p>
                    <label htmlFor="reset-email" className="label-caps mb-2 mt-6 block">Email</label>
                    <input
                      id="reset-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      className={fieldClass}
                    />
                    <button type="submit" disabled={busy} className={`${btnPrimary} mt-6 w-full`}>
                      {busy ? "Sending…" : "Send reset link"}
                    </button>
                    <button type="button" onClick={() => switchMode("signin")} className="label-caps mt-4 text-muted-foreground underline underline-offset-4 hover:text-ivory">
                      Back to sign in
                    </button>
                  </form>
                )
              ) : (
                <form onSubmit={mode === "signup" ? signUp : signIn} className="mt-6">
                  <p className="font-display text-2xl">
                    {mode === "signup" ? "Create your account." : "Welcome back."}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {mode === "signup"
                      ? "Use the email you used at checkout. Firebase will send a verification link."
                      : "Sign in to see your orders and keep your account details current."}
                  </p>

                  {mode === "signup" && (
                    <>
                      <label htmlFor="account-name" className="label-caps mb-2 mt-6 block">Name</label>
                      <input
                        id="account-name"
                        autoComplete="name"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        className={fieldClass}
                        placeholder="Your name"
                      />
                    </>
                  )}

                  <label htmlFor="account-email" className="label-caps mb-2 mt-4 block">Email</label>
                  <input
                    id="account-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={fieldClass}
                  />

                  <label htmlFor="account-password" className="label-caps mb-2 mt-4 block">Password</label>
                  <input
                    id="account-password"
                    type="password"
                    required
                    minLength={mode === "signup" ? 8 : undefined}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className={fieldClass}
                  />

                  {mode === "signup" && (
                    <>
                      <label htmlFor="account-confirm" className="label-caps mb-2 mt-4 block">Repeat password</label>
                      <input
                        id="account-confirm"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={confirm}
                        onChange={(event) => setConfirm(event.target.value)}
                        className={fieldClass}
                      />
                    </>
                  )}

                  <button type="submit" disabled={busy} className={`${btnPrimary} mt-6 w-full`}>
                    {busy
                      ? "Please wait…"
                      : mode === "signup"
                        ? "Create account"
                        : "Sign in"}
                  </button>

                  {mode === "signin" && (
                    <button type="button" onClick={() => switchMode("reset")} className="label-caps mt-4 inline-flex min-h-11 items-center text-muted-foreground underline underline-offset-4 hover:text-ivory">
                      Forgot your password?
                    </button>
                  )}
                </form>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
