import { useState, type FormEvent } from "react";
import { ArrowRight, Compass, Loader2, MailCheck } from "lucide-react";
import {
  firebaseAuthMessage,
  firebaseCreateAccount,
  firebaseSendPasswordReset,
  firebaseSendVerification,
  firebaseSignIn,
  firebaseSignOut,
} from "@/lib/firebase";
import { createWorkspace } from "@/lib/operator-client";
import { ApiError } from "@/lib/api";
import type { Session } from "@/lib/operator-types";
import { Field, Notice, btnForest, inputClass } from "@/components/operator/ui";

export function OperatorAccess({ onReady }: { onReady: (session: Session) => void }) {
  const [mode, setMode] = useState<"signin" | "create" | "reset">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (mode === "reset") {
        await firebaseSendPasswordReset(email.trim());
        setNotice("If that email has an account, a reset link is on its way.");
        return;
      }
      if (mode === "create") {
        await firebaseCreateAccount(email.trim(), password, name.trim() || undefined);
        try {
          await firebaseSendVerification();
        } catch {
          // Sign-in still works; the desk can resend verification from setup.
        }
      } else {
        await firebaseSignIn(email.trim(), password);
      }
      const { readSession } = await import("@/lib/operator-client");
      const session = await readSession();
      if (!session) throw new Error("session_unavailable");
      onReady(session);
    } catch (err) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: unknown }).code || "")
          : "";
      if (mode === "create" && code === "auth/email-already-in-use") {
        setMode("signin");
        setPassword("");
        setError("That email already has an account. Enter its password to sign in — or use “Forgot password”.");
        return;
      }
      if (err instanceof ApiError) setError(err.message);
      else if (err instanceof Error && err.message === "session_unavailable") {
        setError("You are signed in, but the workspace could not be loaded. Reload and try again.");
      } else setError(firebaseAuthMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="product-surface min-h-dvh">
      <div className="grid min-h-dvh lg:grid-cols-[1.05fr_0.95fr]">
        <div className="relative hidden overflow-hidden bg-forest lg:block">
          <img
            src="/photos/james-north-ridge.jpg"
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-forest via-forest/55 to-forest/20" />
          <div className="relative flex h-full flex-col justify-between p-10 text-ivory xl:p-14">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center border border-ivory/35">
                <Compass className="size-5" strokeWidth={1.4} />
              </span>
              <div>
                <p className="label-caps text-ivory/70">Things to do and safaris</p>
                <p className="font-display text-xl">Operator desk</p>
              </div>
            </div>
            <div className="max-w-md">
              <p className="label-caps text-champagne">Build · Price · Send</p>
              <h1 className="font-display mt-4 text-[3.2rem] leading-[0.98]">
                The quiet work behind a remarkable journey.
              </h1>
              <p className="mt-5 text-sm leading-relaxed text-ivory/75">
                Shape the days, know the numbers, and send a proposal that feels
                like the trip itself. Your clients, costs and versions stay inside
                your workspace.
              </p>
            </div>
            <p className="label-caps text-ivory/50">Arusha · Tanzania</p>
          </div>
        </div>

        <div className="flex flex-col justify-center px-5 py-12 sm:px-10 lg:px-14">
          <div className="mx-auto w-full max-w-md">
            <p className="label-caps text-gold-ink">Operator access</p>
            <h2 className="font-display type-page mt-3 text-foreground">
              {mode === "create" ? "Open your desk." : mode === "reset" ? "Reset your password." : "Welcome back."}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {mode === "create"
                ? "Create a secure account, then name your company. You can invite the rest of the team later."
                : mode === "reset"
                  ? "We will email a reset link through Firebase Authentication."
                  : "Sign in with the account that owns or belongs to an operator workspace."}
            </p>

            <form onSubmit={submit} className="mt-8 space-y-4">
              {mode === "create" ? (
                <Field label="Your name">
                  <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" placeholder="Amina Mwinyi" />
                </Field>
              ) : null}
              <Field label="Email">
                <input
                  className={inputClass}
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  placeholder="you@company.com"
                />
              </Field>
              {mode !== "reset" ? (
                <Field label="Password" hint={mode === "create" ? "At least 8 characters." : undefined}>
                  <input
                    className={inputClass}
                    type="password"
                    required
                    minLength={mode === "create" ? 8 : undefined}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete={mode === "create" ? "new-password" : "current-password"}
                    placeholder="••••••••"
                  />
                </Field>
              ) : null}

              {error ? <Notice tone="error">{error}</Notice> : null}
              {notice ? <Notice tone="success">{notice}</Notice> : null}

              <button type="submit" className={`${btnForest} w-full`} disabled={busy}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : mode === "reset" ? <MailCheck className="size-4" /> : <ArrowRight className="size-4" />}
                {busy ? "Working…" : mode === "create" ? "Create account" : mode === "reset" ? "Send reset link" : "Sign in"}
              </button>
            </form>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5 text-sm">
              <button
                type="button"
                className="font-semibold text-forest underline-offset-4 hover:underline"
                onClick={() => {
                  setMode(mode === "create" ? "signin" : "create");
                  setError("");
                  setNotice("");
                }}
              >
                {mode === "create" ? "I already have an account" : "Create an operator account"}
              </button>
              {mode !== "reset" ? (
                <button
                  type="button"
                  className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  onClick={() => {
                    setMode("reset");
                    setError("");
                    setNotice("");
                  }}
                >
                  Forgot password
                </button>
              ) : (
                <button
                  type="button"
                  className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  onClick={() => setMode("signin")}
                >
                  Back to sign in
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

export function WorkspaceSetup({
  session,
  onReady,
}: {
  session: Session;
  onReady: (session: Session) => void;
}) {
  const [companyName, setCompanyName] = useState("");
  const [contactName, setContactName] = useState(session.identity.name || "");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [address, setAddress] = useState("");
  const [country, setCountry] = useState("Tanzania");
  const [currency, setCurrency] = useState("USD");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  if (session.needsVerification) {
    return (
      <main className="product-surface flex min-h-dvh items-center justify-center px-5 py-16">
        <div className="w-full max-w-lg border border-border bg-white p-8">
          <p className="label-caps text-gold-ink">Team invitation</p>
          <h1 className="font-display type-page mt-3">Verify your email.</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {session.identity.email} was invited to an operator workspace. Verify
            the address, then reload to accept the invitation.
          </p>
          {error ? <div className="mt-5"><Notice tone="error">{error}</Notice></div> : null}
          {notice ? <div className="mt-5"><Notice tone="success">{notice}</Notice></div> : null}
          <div className="mt-7 flex flex-wrap gap-3">
            <button
              type="button"
              className={btnForest}
              onClick={async () => {
                setBusy(true);
                setError("");
                setNotice("");
                try {
                  await firebaseSendVerification();
                  setNotice("Verification email sent. Open it, then reload this page.");
                } catch (err) {
                  setError(firebaseAuthMessage(err));
                } finally {
                  setBusy(false);
                }
              }}
              disabled={busy}
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : <MailCheck className="size-4" />}
              Send verification email
            </button>
            <button type="button" className="label-caps border border-border bg-white px-5" onClick={() => window.location.reload()}>
              Reload
            </button>
          </div>
        </div>
      </main>
    );
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await createWorkspace({
        companyName,
        contactName,
        phone: phone || undefined,
        website: website || undefined,
        address: address || undefined,
        country,
        currency,
      });
      onReady(result as unknown as Session);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The workspace could not be created.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="product-surface min-h-dvh px-5 py-12 sm:px-8 lg:py-20">
      <div className="mx-auto grid max-w-5xl gap-10 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <p className="label-caps text-gold-ink">First step</p>
          <h1 className="font-display type-page mt-3">Name your company.</h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">
            These details appear on every proposal, quotation and booking
            document. You can refine them later in workspace settings.
          </p>
          <div className="mt-8 border-l-2 border-champagne pl-4 text-sm leading-relaxed text-muted-foreground">
            Signed in as <span className="font-semibold text-foreground">{session.identity.email}</span>.
            <button
              type="button"
              className="ml-2 text-forest underline underline-offset-4"
              onClick={async () => {
                await firebaseSignOut();
                window.location.reload();
              }}
            >
              Sign out
            </button>
          </div>
        </div>

        <form onSubmit={submit} className="border border-border bg-white p-6 sm:p-8">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Company name" className="sm:col-span-2">
              <input className={inputClass} required value={companyName} onChange={(event) => setCompanyName(event.target.value)} placeholder="Savannah Trails Safaris" />
            </Field>
            <Field label="Contact name">
              <input className={inputClass} value={contactName} onChange={(event) => setContactName(event.target.value)} />
            </Field>
            <Field label="Phone">
              <input className={inputClass} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+255 700 000 000" />
            </Field>
            <Field label="Website">
              <input className={inputClass} value={website} onChange={(event) => setWebsite(event.target.value)} placeholder="https://" />
            </Field>
            <Field label="Country">
              <input className={inputClass} value={country} onChange={(event) => setCountry(event.target.value)} />
            </Field>
            <Field label="Office address" className="sm:col-span-2">
              <input className={inputClass} value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Arusha, Tanzania" />
            </Field>
            <Field label="Default currency">
              <select className={inputClass} value={currency} onChange={(event) => setCurrency(event.target.value)}>
                {["USD", "EUR", "GBP", "TZS", "KES", "ZAR"].map((code) => (
                  <option key={code} value={code}>{code}</option>
                ))}
              </select>
            </Field>
          </div>
          {error ? <div className="mt-5"><Notice tone="error">{error}</Notice></div> : null}
          <button type="submit" className={`${btnForest} mt-6 w-full`} disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
            {busy ? "Creating workspace…" : "Create workspace"}
          </button>
        </form>
      </div>
    </main>
  );
}
