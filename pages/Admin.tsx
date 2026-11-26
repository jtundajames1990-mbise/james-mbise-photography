import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Fingerprint,
  Inbox,
  KeyRound,
  LogIn,
  LogOut,
  Mail,
  Map,
  MessageSquare,
  Newspaper,
  Package,
  Pencil,
  Receipt,
  RefreshCw,
  Send,
  ShieldCheck,
  ShoppingBag,
  Users,
} from "lucide-react";
import { Link } from "@/lib/router";
import { ApiError, postJson, requestJson, studioAuthedPost, studioPost } from "@/lib/api";
import {
  firebaseAuthMessage,
  firebaseChangePassword,
  firebaseCreateAccount,
  firebaseIdToken,
  firebaseSendPasswordReset,
  firebaseSendVerification,
  firebaseSignIn,
  firebaseSignOut,
} from "@/lib/firebase";
import { money } from "@/data/works";
import { btnPrimary, fieldClass, shell } from "@/lib/styles";
import { StorePanel } from "@/components/admin/StorePanel";
import { SecurityPanel } from "@/components/admin/SecurityPanel";
import { BrandWordmark } from "@/components/site/BrandMark";

type Me = {
  name: string;
  picture: string;
  isAdmin: boolean;
  claimed: boolean;
  email: string;
  whatsapp: string;
};

type OrderItem = {
  title: string;
  sizeDimensions: string;
  frameLabel: string;
  qty: number;
  unitPrice: number;
};

type OrderRow = {
  id: string;
  order_number: string;
  customer_name: string;
  email: string;
  phone: string | null;
  address: string;
  notes: string | null;
  items: OrderItem[];
  subtotal: number;
  shipping: number;
  total: number;
  status: string;
  created_at: string;
  invoice: InvoiceRow | null;
  notice: {
    id: string;
    order_id: string;
    order_number: string;
    email: string;
    phone: string | null;
    subject: string;
    body: string;
    status: string;
    created_at: string;
  } | null;
};

type ChatRow = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  unread_for_owner: number;
  last_message_at: string;
};

type Message = {
  id: string;
  sender: "customer" | "owner";
  body: string;
  created_at: string;
};

type ContactRow = {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  source: string;
  topic: string | null;
  message: string | null;
  marketing_opt_in: boolean;
  created_at: string;
};

type CampaignRow = {
  id: string;
  subject: string;
  body: string;
  recipient_count: number;
  sent_count: number;
  status: string;
  created_at: string;
};

type AlertRow = {
  id: string;
  kind: string;
  subject: string;
  body: string;
  created_at: string;
};

type InvoiceRow = {
  id: string;
  order_id: string;
  invoice_number: string;
  customer_name: string;
  email: string;
  phone: string | null;
  address: string;
  items: OrderItem[];
  subtotal: number;
  shipping: number;
  total: number;
  status: string;
  notes: string | null;
  issued_at: string;
  updated_at: string;
};

type PostRow = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  body: string;
  image: string | null;
  category: string;
  published: boolean;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

type GroupRow = {
  id: string;
  slug: string;
  title: string;
  destination: string;
  start_date: string;
  end_date: string;
  price: number;
  deposit: number | null;
  seats: number;
  seatsTaken: number;
  description: string;
  itinerary: string | null;
  image: string | null;
  status: string;
  created_at: string;
  updated_at: string;
};

type SafariRequestRow = {
  id: string;
  group_id: string;
  name: string;
  email: string;
  phone: string;
  party_size: number;
  message: string | null;
  status: string;
  created_at: string;
};

type Overview = {
  counts: {
    orders: number;
    contacts: number;
    conversations: number;
    campaigns: number;
    posts: number;
    groups: number;
    requests: number;
    invoices: number;
    newOrders: number;
    newRequests: number;
  };
  recentOrders: OrderRow[];
  recentChats: ChatRow[];
  alerts: AlertRow[];
};

type TabKey = "overview" | "orders" | "invoices" | "messages" | "contacts" | "journal" | "safaris" | "news" | "store" | "security" | "alerts" | "account";

const IMAGE_CHOICES = [
  "/photos/james-still-water.jpg",
  "/photos/james-north-ridge.jpg",
  "/photos/james-the-crossing.jpg",
  "/photos/james-atlas.jpg",
  "/photos/james-undertow.jpg",
  "/photos/james-chiaroscuro.jpg",
  "/photos/james-dunes.jpg",
  "/photos/james-ascent.jpg",
  "/photos/james-harvest.jpg",
  "/photos/james-silence.jpg",
];

const ORDER_STATUSES = ["new", "confirmed", "shipped", "completed", "cancelled"];

function fmtDate(iso: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function fmtTime(iso: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function digits(phone: string | null) {
  return (phone || "").replace(/\D/g, "");
}

function waLink(phone: string, text: string) {
  return `https://wa.me/${digits(phone)}?text=${encodeURIComponent(text.slice(0, 1500))}`;
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function authErrorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : firebaseAuthMessage(error);
}

function firebaseCode(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error
    ? String((error as { code?: unknown }).code || "")
    : "";
}

export function Admin() {
  const [session, setSession] = useState<StudioSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState("");
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoError, setDemoError] = useState("");
  const [mode, setMode] = useState<"login" | "setup" | "reset">("login");

  const loadSession = useCallback(async () => {
    try {
      const data = await requestJson("/api/studio/session");
      const next: StudioSession = {
        configured: data.configured === true,
        signedIn: data.signedIn === true,
        platformSignedIn: data.platformSignedIn === true,
        email: typeof data.email === "string" ? data.email : "",
        recoveryCodesLeft: typeof data.recoveryCodesLeft === "number" ? data.recoveryCodesLeft : 0,
        createdAt: typeof data.createdAt === "string" ? data.createdAt : "",
        demo: data.demo === true,
        readOnly: data.readOnly === true,
        expiresAt: typeof data.expiresAt === "string" ? data.expiresAt : "",
      };
      setSession(next);
      setError("");
      setErrorCode("");
      setDemoError("");
      setMode(next.configured ? "login" : "setup");
    } catch (err) {
      setError((err as ApiError).message);
      setErrorCode((err as ApiError).code);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const startDemo = async () => {
    setDemoBusy(true);
    setDemoError("");
    try {
      await studioPost("/api/studio/demo", {});
      await loadSession();
    } catch (cause) {
      setDemoError(cause instanceof ApiError ? cause.message : "The demo could not be opened. Please try again.");
    } finally {
      setDemoBusy(false);
    }
  };

  const signOut = async () => {
    try {
      await studioPost("/api/studio/logout", {});
    } catch {
      // The cookie is cleared on the server response; reload regardless.
    }
    try {
      await firebaseSignOut();
    } catch {
      // The server session is already gone; Firebase persistence can be retried.
    }
    await loadSession();
  };

  if (loading) {
    return (
      <main className={`${shell} flex min-h-[50vh] items-center justify-center py-24`}>
        <p className="label-caps text-muted-foreground">Opening the studio desk…</p>
      </main>
    );
  }

  if (!session) {
    if (errorCode === "desk_not_ready") {
      return (
        <main className={`${shell} flex min-h-[60vh] max-w-xl flex-col justify-center py-24`}>
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-champagne" strokeWidth={1.5} />
            <p className="label-caps text-muted-foreground">Studio desk</p>
          </div>
          <h1 className="font-display type-page mt-3">The desk database is not ready.</h1>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            The site is running the studio desk, but its account and session tables
            could not be reached. Publish the Function with the Firestore service
            account configured, then reload this page — the desk then opens for
            account setup or sign-in.
          </p>
          <button type="button" onClick={() => void loadSession()} className={`${btnPrimary} mt-8 self-start`}>
            Check again
          </button>
        </main>
      );
    }
    return (
      <main className={`${shell} flex min-h-[60vh] max-w-xl flex-col justify-center py-24`}>
        <p className="label-caps text-muted-foreground">Studio desk</p>
        <h1 className="font-display type-page mt-3">The desk is out of reach.</h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          {error || "The studio service could not be reached."}
        </p>
        <button type="button" onClick={() => void loadSession()} className={`${btnPrimary} mt-8 self-start`}>
          Try again
        </button>
        <DemoAccess onStart={() => void startDemo()} busy={demoBusy} error={demoError} />
      </main>
    );
  }

  if (session.signedIn) {
    const me: Me = {
      name: session.demo ? "Demo studio" : "",
      picture: "",
      isAdmin: true,
      claimed: true,
      email: session.email || "",
      whatsapp: session.demo ? "255700000000" : "255747534320",
    };
    return (
      <StudioDesk
        me={me}
        recoveryCodesLeft={session.recoveryCodesLeft ?? 0}
        onSignOut={signOut}
        demo={session.demo}
        readOnly={session.readOnly}
        expiresAt={session.expiresAt}
      />
    );
  }

  if (!session.configured || mode === "setup") {
    return (
      <AccessShell
        title={session.configured ? "The desk already has an account." : "Set up the studio desk."}
        lead={
          session.configured
            ? "This site already has a studio account. Sign in with your studio email and password, then confirm the code from your authenticator app."
            : "The desk uses Firebase Authentication for the studio email and password, plus an authenticator app for the second step. Set both up once, here, and every later sign-in needs the password and a current code."
        }
      >
        {session.configured ? (
          <button type="button" onClick={() => setMode("login")} className={`${btnPrimary} mt-8 self-start`}>
            Go to sign in
          </button>
        ) : !session.platformSignedIn ? (
          <>
            <p className="mt-6 text-sm leading-relaxed text-muted-foreground">
              To create the studio account, first confirm you are the site owner with
              your Qoder sign-in. This is used once, at setup, so only the owner can
              claim the desk.
            </p>
            <a
              href={`/__qoder_auth/start?return_path=${encodeURIComponent("/admin")}`}
              className={`${btnPrimary} mt-6 inline-flex items-center gap-2 self-start`}
            >
              <LogIn className="size-4" strokeWidth={1.5} /> Confirm owner sign-in
            </a>
          </>
        ) : (
          <SetupWizard onReady={() => void loadSession()} />
        )}
        <DemoAccess onStart={() => void startDemo()} busy={demoBusy} error={demoError} />
      </AccessShell>
    );
  }

  if (mode === "reset") {
    return (
      <AccessShell
        title="Reset the studio password."
        lead="Firebase sends a secure reset link to the studio email. The authenticator app is still required the next time you sign in, so keep your recovery codes safe."
      >
        <ResetPanel onDone={() => setMode("login")} />
      </AccessShell>
    );
  }

  return (
    <AccessShell
      title="Sign in to the desk."
      lead="Orders, invoices, chats, the journal and the Safari Store are private to the studio. Your password is checked by Firebase, then the desk asks for a code from your authenticator app."
    >
      <LoginPanel onSignedIn={() => void loadSession()} />
      <DemoAccess onStart={() => void startDemo()} busy={demoBusy} error={demoError} />
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
        <button
          type="button"
          onClick={() => setMode("reset")}
          className="label-caps inline-flex items-center gap-2 text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          <KeyRound className="size-3.5" strokeWidth={1.5} /> Forgot password or lost phone?
        </button>
        <Link to="/" className="label-caps text-muted-foreground hover:text-foreground">
          Back to the site
        </Link>
      </div>
    </AccessShell>
  );
}

type StudioSession = {
  configured: boolean;
  signedIn: boolean;
  platformSignedIn: boolean;
  email: string;
  recoveryCodesLeft: number;
  createdAt: string;
  demo: boolean;
  readOnly: boolean;
  expiresAt: string;
};

function DemoAccess({ onStart, busy, error }: { onStart: () => void; busy: boolean; error: string }) {
  return (
    <div className="mt-8 border border-champagne/60 bg-secondary/40 p-4">
      <p className="label-caps text-muted-foreground">Temporary preview</p>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Open the studio desk with sample data only. Live records and changes are disabled.
      </p>
      <button type="button" onClick={onStart} disabled={busy} className={`${btnPrimary} mt-4 self-start disabled:opacity-50`}>
        {busy ? "Opening demo…" : "Open read-only demo"}
      </button>
      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
    </div>
  );
}

function AccessShell({
  title,
  lead,
  children,
}: {
  title: string;
  lead: string;
  children: React.ReactNode;
}) {
  return (
    <main className={`${shell} flex min-h-[60vh] max-w-xl flex-col justify-center py-20`}>
      <BrandWordmark compact />
      <div className="mt-6 flex items-center gap-2">
        <ShieldCheck className="size-4 text-champagne" strokeWidth={1.5} />
        <p className="label-caps text-muted-foreground">Studio desk</p>
      </div>
      <h1 className="font-display type-page mt-3 leading-tight">{title}</h1>
      <p className="mt-4 text-base leading-relaxed text-muted-foreground">{lead}</p>
      {children}
    </main>
  );
}

function SecretPanel({ secret, otpauthUri }: { secret: string; otpauthUri: string }) {
  const [copied, setCopied] = useState(false);
  const grouped = secret.replace(/(.{4})/g, "$1 ").trim();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="mt-5 border border-border bg-secondary/40 px-4 py-4">
      <p className="label-caps text-muted-foreground">One-time key</p>
      <p className="mt-2 break-all font-mono text-lg tracking-widest">{grouped}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void copy()}
          className="label-caps inline-flex items-center gap-1.5 border border-border px-3 py-2 hover:bg-secondary"
        >
          <Copy className="size-3.5" strokeWidth={1.5} /> {copied ? "Copied" : "Copy key"}
        </button>
        <a href={otpauthUri} className="label-caps text-muted-foreground underline underline-offset-4 hover:text-foreground">
          Open in authenticator
        </a>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        In Google Authenticator, Authy, 1Password or a similar app choose “Set up
        manually” / “Enter a setup key”, paste the key and keep the time-based
        option selected.
      </p>
    </div>
  );
}

function RecoveryCodeList({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="mt-5 border border-champagne/50 bg-champagne/10 px-4 py-4">
      <p className="label-caps text-foreground">Save these recovery codes now</p>
      <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 font-mono text-sm">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        Each code works once, in place of the authenticator code, if the phone is
        lost. They are shown only this time — keep them somewhere safe offline.
      </p>
      <button
        type="button"
        onClick={() => void copy()}
        className="label-caps mt-3 inline-flex items-center gap-1.5 border border-border px-3 py-2 hover:bg-secondary"
      >
        <Copy className="size-3.5" strokeWidth={1.5} /> {copied ? "Copied" : "Copy all codes"}
      </button>
    </div>
  );
}

function SetupWizard({ onReady }: { onReady: () => void }) {
  const [step, setStep] = useState<"intro" | "verify">("intro");
  const [secret, setSecret] = useState("");
  const [otpauth, setOtpauth] = useState("");
  const [email, setEmail] = useState("hello@jamesmbise.photo");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  const [emailVerified, setEmailVerified] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState("");
  const [busy, setBusy] = useState(false);
  const ownerSignInUrl = `/__qoder_auth/start?return_path=${encodeURIComponent("/admin")}`;

  const start = async () => {
    setBusy(true);
    setError("");
    setErrorCode("");
    try {
      const data = await studioPost("/api/studio/setup/start", {});
      setSecret(String(data.secret ?? ""));
      setOtpauth(String(data.otpauthUri ?? ""));
      setStep("verify");
    } catch (err) {
      setError(authErrorMessage(err));
      setErrorCode(err instanceof ApiError ? err.code : "");
    } finally {
      setBusy(false);
    }
  };

  const complete = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setErrorCode("");
    if (password.length < 12) {
      setError("Choose a password with at least 12 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      try {
        await firebaseCreateAccount(email.trim(), password);
      } catch (err) {
        if (firebaseCode(err) !== "auth/email-already-in-use") throw err;
        await firebaseSignIn(email.trim(), password);
      }
      try {
        await firebaseSendVerification();
      } catch {
        // The desk can still be set up; the owner can resend from this screen.
      }
      const token = await firebaseIdToken();
      if (!token) throw new Error("firebase_unavailable");
      const data = await studioAuthedPost("/api/studio/setup/complete", { secret, code }, token);
      setCodes(asArray<string>(data.recoveryCodes));
      setEmailVerified(data.emailVerified === true);
    } catch (err) {
      setError(authErrorMessage(err));
      setErrorCode(err instanceof ApiError ? err.code : "");
    } finally {
      setBusy(false);
    }
  };

  const resendVerification = async () => {
    setBusy(true);
    setNotice("");
    setError("");
    setErrorCode("");
    try {
      await firebaseSendVerification();
      setNotice("Verification email sent. Open the link, then continue to the desk.");
    } catch (err) {
      setError(authErrorMessage(err));
      setErrorCode(err instanceof ApiError ? err.code : "");
    } finally {
      setBusy(false);
    }
  };

  if (codes.length > 0) {
    return (
      <div className="mt-6">
        <p className="text-sm leading-relaxed">
          The studio desk is ready. Every sign-in now needs the studio password and
          a current code from your authenticator app.
        </p>
        {!emailVerified && (
          <div className="mt-4 border border-champagne/50 px-4 py-4">
            <p className="text-sm leading-relaxed">
              Verify <strong>{email}</strong> before you sign out. Firebase will not
              allow a desk sign-in from an unverified address.
            </p>
            <button
              type="button"
              onClick={() => void resendVerification()}
              disabled={busy}
              className="label-caps mt-3 border border-border px-3 py-2 hover:bg-secondary disabled:opacity-50"
            >
              {busy ? "Sending…" : "Send verification email"}
            </button>
            {notice && <p className="mt-2 text-xs text-muted-foreground">{notice}</p>}
          </div>
        )}
        <RecoveryCodeList codes={codes} />
        {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
        <button type="button" onClick={onReady} className={`${btnPrimary} mt-6 w-full`}>
          Continue to the desk
        </button>
      </div>
    );
  }

  if (step === "intro") {
    return (
      <div className="mt-8">
        <ol className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <li>1. Choose the studio email and a password of at least 12 characters.</li>
          <li>2. Add the one-time key to your authenticator app.</li>
          <li>3. Confirm with the first six-digit code and save your recovery codes.</li>
          <li>4. Open the Firebase verification email sent to that address.</li>
        </ol>
        {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
        {errorCode === "owner_signin_required" && (
          <a href={ownerSignInUrl} className={`${btnPrimary} mt-4 inline-flex items-center gap-2 self-start`}>
            <LogIn className="size-4" strokeWidth={1.5} /> Confirm owner sign-in again
          </a>
        )}
        <button type="button" onClick={() => void start()} disabled={busy} className={`${btnPrimary} mt-6 w-full`}>
          {busy ? "Preparing the key…" : "Begin setup"}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={complete} className="mt-6">
      <SecretPanel secret={secret} otpauthUri={otpauth} />
      <label htmlFor="setup-email" className="label-caps mb-2 mt-6 block">Studio email</label>
      <input
        id="setup-email"
        type="email"
        required
        autoComplete="username"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        className={fieldClass}
      />
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        This becomes the Firebase account for the desk. If it already has one, enter
        that account&rsquo;s password to attach it. Site alerts still go to the studio
        contact address.
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="setup-password" className="label-caps mb-2 block">Password</label>
          <input
            id="setup-password"
            type="password"
            required
            minLength={12}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={fieldClass}
            placeholder="At least 12 characters"
          />
        </div>
        <div>
          <label htmlFor="setup-confirm" className="label-caps mb-2 block">Repeat password</label>
          <input
            id="setup-confirm"
            type="password"
            required
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            className={fieldClass}
          />
        </div>
      </div>
      <label htmlFor="setup-code" className="label-caps mb-2 mt-4 block">Six-digit code from the app</label>
      <input
        id="setup-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        pattern="[0-9]{6}"
        maxLength={6}
        value={code}
        onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
        className={`${fieldClass} max-w-[12rem] font-mono text-lg tracking-[0.3em]`}
        placeholder="000000"
      />
      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
      {errorCode === "owner_signin_required" && (
        <a href={ownerSignInUrl} className={`${btnPrimary} mt-4 inline-flex items-center gap-2 self-start`}>
          <LogIn className="size-4" strokeWidth={1.5} /> Confirm owner sign-in again
        </a>
      )}
      <button type="submit" disabled={busy} className={`${btnPrimary} mt-6 w-full`}>
        {busy ? "Verifying…" : "Finish setup"}
      </button>
    </form>
  );
}

function LoginPanel({ onSignedIn }: { onSignedIn: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setErrorCode("");
    setNotice("");
    try {
      await firebaseSignIn(email.trim(), password);
      const token = await firebaseIdToken();
      if (!token) throw new Error("firebase_unavailable");
      await studioAuthedPost("/api/studio/login", { code }, token);
      onSignedIn();
    } catch (err) {
      setError(authErrorMessage(err));
      setErrorCode(err instanceof ApiError ? err.code : "");
    } finally {
      setBusy(false);
    }
  };

  const resendVerification = async () => {
    setBusy(true);
    setError("");
    setErrorCode("");
    setNotice("");
    try {
      await firebaseSendVerification();
      setNotice("Verification email sent. Open the link in that inbox, then sign in again.");
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-8">
      <label htmlFor="login-email" className="label-caps mb-2 block">Studio email</label>
      <input
        id="login-email"
        type="email"
        required
        autoComplete="username"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        className={fieldClass}
      />
      <label htmlFor="login-password" className="label-caps mb-2 mt-4 block">Password</label>
      <input
        id="login-password"
        type="password"
        required
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        className={fieldClass}
      />
      <label htmlFor="login-code" className="label-caps mb-2 mt-4 block">
        Verification code
      </label>
      <input
        id="login-code"
        required
        autoComplete="one-time-code"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        className={`${fieldClass} font-mono`}
        placeholder="6-digit app code or recovery code"
      />
      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
      {errorCode === "email_unverified" && (
        <button
          type="button"
          onClick={() => void resendVerification()}
          disabled={busy}
          className="label-caps mt-3 border border-border px-3 py-2 hover:bg-secondary disabled:opacity-50"
        >
          {busy ? "Sending…" : "Resend verification email"}
        </button>
      )}
      {notice && <p className="mt-3 text-sm text-muted-foreground">{notice}</p>}
      <button type="submit" disabled={busy} className={`${btnPrimary} mt-6 w-full`}>
        {busy ? "Checking…" : "Sign in with 2-step verification"}
      </button>
    </form>
  );
}

function ResetPanel({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <div className="mt-6">
        <p className="text-sm leading-relaxed">
          If <strong>{email}</strong> belongs to the studio account, Firebase has
          sent a reset link. Open it, choose a new password, then return here and
          sign in with that password and a current authenticator code — or one of
          your saved recovery codes.
        </p>
        <button type="button" onClick={onDone} className={`${btnPrimary} mt-6 w-full`}>
          Go to sign in
        </button>
      </div>
    );
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await firebaseSendPasswordReset(email.trim());
      setDone(true);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-6">
      <label htmlFor="reset-email" className="label-caps mb-2 block">Studio email</label>
      <input
        id="reset-email"
        type="email"
        required
        autoComplete="username"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        className={fieldClass}
      />
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        The reset link comes from Firebase. Also check the spam folder, and make
        sure the address is verified — an unverified studio account cannot sign in
        to the desk.
      </p>
      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
      <button type="submit" disabled={busy} className={`${btnPrimary} mt-6 w-full`}>
        {busy ? "Sending…" : "Email me a reset link"}
      </button>
    </form>
  );
}

function StudioDesk({
  me,
  recoveryCodesLeft,
  onSignOut,
  demo,
  readOnly,
  expiresAt,
}: {
  me: Me;
  recoveryCodesLeft: number;
  onSignOut: () => Promise<void>;
  demo: boolean;
  readOnly: boolean;
  expiresAt: string;
}) {
  const [tab, setTab] = useState<TabKey>("overview");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [signingOut, setSigningOut] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      const data = await requestJson("/api/admin/overview");
      setOverview({
        counts: (data.counts ?? {}) as Overview["counts"],
        recentOrders: asArray<OrderRow>(data.recentOrders),
        recentChats: asArray<ChatRow>(data.recentChats),
        alerts: asArray<AlertRow>(data.alerts),
      });
    } catch {
      // Panels keep their own error states; the overview is best-effort.
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview, refreshKey]);

  const tabs = [
    { key: "overview" as const, label: "Overview", icon: Inbox },
    { key: "orders" as const, label: "Orders", icon: Package },
    { key: "invoices" as const, label: "Invoices", icon: Receipt },
    { key: "messages" as const, label: "Messages", icon: MessageSquare },
    { key: "contacts" as const, label: "Contacts", icon: Users },
    { key: "journal" as const, label: "Journal", icon: BookOpen },
    { key: "safaris" as const, label: "Safaris", icon: Map },
    { key: "news" as const, label: "Offers & news", icon: Newspaper },
    { key: "store" as const, label: "Safari Store", icon: ShoppingBag },
    { key: "security" as const, label: "Security", icon: Fingerprint },
    { key: "alerts" as const, label: "Alerts", icon: Bell },
    { key: "account" as const, label: "Account", icon: ShieldCheck },
  ].filter((item) => !demo || (item.key !== "security" && item.key !== "account"));

  return (
    <main className={`${shell} py-10 lg:py-14`}>
      <header className="flex flex-wrap items-end justify-between gap-6 border-b border-border pb-6">
        <div>
          <BrandWordmark compact />
          <p className="label-caps mt-5 text-muted-foreground">Studio desk</p>
          <h1 className="font-display type-section mt-2">
            The studio, in order.
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            {demo
              ? `Demo studio · ${me.email}${expiresAt ? ` · expires ${fmtTime(expiresAt)}` : ""}`
              : `Signed in as ${me.name || "studio owner"} · ${me.email} · 2-step verification on`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setRefreshKey((key) => key + 1)}
            className="label-caps inline-flex items-center gap-2 border border-border px-4 py-2.5 hover:bg-secondary"
          >
            <RefreshCw className="size-3.5" strokeWidth={1.5} /> Refresh
          </button>
          <Link to="/" className="label-caps border border-border px-4 py-2.5 hover:bg-secondary">
            View site
          </Link>
          <button
            type="button"
            onClick={() => {
              setSigningOut(true);
              void onSignOut().finally(() => setSigningOut(false));
            }}
            disabled={signingOut}
            className="label-caps inline-flex items-center gap-2 border border-border px-4 py-2.5 hover:bg-secondary disabled:opacity-50"
          >
            <LogOut className="size-3.5" strokeWidth={1.5} /> {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </header>

      {readOnly && (
        <div className="mt-6 border border-champagne/60 bg-secondary/50 px-5 py-4 text-sm">
          <p className="label-caps text-foreground">Read-only demo — sample data only</p>
          <p className="mt-2 leading-relaxed text-muted-foreground">
            Live records and changes are disabled. Buttons that normally edit the desk will be rejected by the server.
          </p>
        </div>
      )}

      {overview && (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="New orders" value={overview.counts.newOrders} />
          <Stat label="Orders" value={overview.counts.orders} />
          <Stat label="Invoices" value={overview.counts.invoices} />
          <Stat label="Journal posts" value={overview.counts.posts} />
          <Stat label="Conversations" value={overview.counts.conversations} />
          <Stat label="Contacts" value={overview.counts.contacts} />
          <Stat label="Safari groups" value={overview.counts.groups} />
          <Stat label="Trip requests" value={overview.counts.newRequests} />
        </div>
      )}

      <nav className="mt-8 flex flex-wrap gap-x-6 gap-y-2 border-b border-border" aria-label="Studio sections">
        {tabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`label-caps inline-flex items-center gap-2 border-b-2 pb-3 transition-colors ${
                tab === item.key
                  ? "border-foreground text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="size-3.5" strokeWidth={1.5} /> {item.label}
            </button>
          );
        })}
      </nav>

      <div className="mt-8">
        {tab === "overview" && (
          <OverviewPanel me={me} overview={overview} onGoTo={setTab} />
        )}
        {tab === "orders" && <OrdersPanel />}
        {tab === "invoices" && <InvoicesPanel />}
        {tab === "messages" && <ChatsPanel />}
        {tab === "contacts" && <ContactsPanel />}
        {tab === "journal" && <JournalPanel />}
        {tab === "safaris" && <SafarisPanel />}
        {tab === "news" && <NewsPanel />}
        {tab === "store" && <StorePanel />}
        {tab === "security" && <SecurityPanel />}
        {tab === "alerts" && <AlertsPanel me={me} />}
        {tab === "account" && <AccountPanel email={me.email} recoveryCodesLeft={recoveryCodesLeft} />}
      </div>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="border border-border px-4 py-4">
      <p className="font-display text-3xl tabular-nums">{value ?? 0}</p>
      <p className="label-caps mt-1 text-muted-foreground">{label}</p>
    </div>
  );
}

function SectionTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="font-display text-2xl">{title}</h2>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function OverviewPanel({
  me,
  overview,
  onGoTo,
}: {
  me: Me;
  overview: Overview | null;
  onGoTo: (tab: TabKey) => void;
}) {
  if (!overview) {
    return <p className="label-caps text-muted-foreground">Loading the latest activity…</p>;
  }
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section>
        <SectionTitle title="Latest orders" hint={`${overview.counts.orders} total`} />
        <ul className="border border-border">
          {overview.recentOrders.length === 0 && (
            <li className="px-4 py-6 text-sm text-muted-foreground">No orders yet.</li>
          )}
          {overview.recentOrders.map((order) => (
            <li key={order.id} className="flex items-center justify-between gap-4 border-b border-border px-4 py-3 last:border-b-0">
              <div>
                <p className="font-display text-lg leading-tight">{order.order_number}</p>
                <p className="text-xs text-muted-foreground">
                  {order.customer_name} · {fmtDate(order.created_at)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm tabular-nums">{money(order.total)}</p>
                <p className="label-caps text-muted-foreground">{order.status}</p>
              </div>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => onGoTo("orders")} className="label-caps mt-3 underline underline-offset-4 text-muted-foreground hover:text-foreground">
          Manage orders
        </button>
      </section>

      <section>
        <SectionTitle title="Latest conversations" hint={`${overview.counts.conversations} total`} />
        <ul className="border border-border">
          {overview.recentChats.length === 0 && (
            <li className="px-4 py-6 text-sm text-muted-foreground">No chat messages yet.</li>
          )}
          {overview.recentChats.map((chat) => (
            <li key={chat.id} className="flex items-center justify-between gap-4 border-b border-border px-4 py-3 last:border-b-0">
              <div>
                <p className="font-display text-lg leading-tight">{chat.name || "Website visitor"}</p>
                <p className="text-xs text-muted-foreground">
                  {chat.email || chat.phone || "No contact details"} · {fmtTime(chat.last_message_at)}
                </p>
              </div>
              {chat.unread_for_owner > 0 && (
                <span className="label-caps bg-foreground px-2 py-1 text-background">
                  {chat.unread_for_owner} new
                </span>
              )}
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => onGoTo("messages")} className="label-caps mt-3 underline underline-offset-4 text-muted-foreground hover:text-foreground">
          Open messages
        </button>
      </section>

      <section className="lg:col-span-2">
        <SectionTitle
          title="Alerts"
          hint={`Forward any alert to ${me.email} or WhatsApp +${me.whatsapp.replace(/^(\d{3})(\d{3})(\d{3})(\d{3})$/, "$1 $2 $3 $4")}`}
        />
        <ul className="border border-border">
          {overview.alerts.length === 0 && (
            <li className="px-4 py-6 text-sm text-muted-foreground">No alerts yet.</li>
          )}
          {overview.alerts.map((alert) => (
            <li key={alert.id} className="border-b border-border px-4 py-3 last:border-b-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">{alert.subject}</p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                    {alert.body.slice(0, 280)}
                  </p>
                </div>
                <div className="flex gap-3">
                  <a
                    href={waLink(me.whatsapp, `${alert.subject}\n\n${alert.body}`)}
                    target="_blank"
                    rel="noreferrer"
                    className="label-caps underline underline-offset-4 text-muted-foreground hover:text-foreground"
                  >
                    WhatsApp
                  </a>
                  <a
                    href={`mailto:${me.email}?subject=${encodeURIComponent(alert.subject)}&body=${encodeURIComponent(alert.body)}`}
                    className="label-caps underline underline-offset-4 text-muted-foreground hover:text-foreground"
                  >
                    Email
                  </a>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => onGoTo("alerts")} className="label-caps mt-3 underline underline-offset-4 text-muted-foreground hover:text-foreground">
          All alerts
        </button>
      </section>
    </div>
  );
}

function OrdersPanel() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [busyAction, setBusyAction] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await requestJson("/api/admin/orders");
      setOrders(asArray<OrderRow>(data.orders));
      setError("");
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (id: string, status: string) => {
    setBusyId(id);
    try {
      await requestJson(`/api/admin/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      setOrders((current) => current.map((order) => (order.id === id ? { ...order, status } : order)));
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusyId("");
    }
  };

  const createInvoice = async (orderId: string) => {
    setBusyAction(`invoice-${orderId}`);
    try {
      await postJson("/api/admin/invoices", { orderId });
      await load();
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusyAction("");
    }
  };

  const markNoticeSent = async (noticeId: string) => {
    setBusyAction(`notice-${noticeId}`);
    try {
      await requestJson(`/api/admin/notices/${noticeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "sent" }),
      });
      setOrders((current) => current.map((order) =>
        order.notice?.id === noticeId
          ? { ...order, notice: { ...order.notice, status: "sent" } }
          : order,
      ));
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusyAction("");
    }
  };

  return (
    <section>
      <SectionTitle title="Orders" hint={`${orders.length} most recent`} />
      {loading && <p className="label-caps text-muted-foreground">Loading orders…</p>}
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      {!loading && orders.length === 0 && (
        <p className="border border-border px-4 py-8 text-sm text-muted-foreground">
          No orders yet. Orders placed through the checkout appear here.
        </p>
      )}
      <div className="space-y-3">
        {orders.map((order) => (
          <details key={order.id} className="group border border-border">
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-4 marker:content-none">
              <div>
                <p className="font-display text-xl leading-tight">{order.order_number}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {order.customer_name} · {fmtDate(order.created_at)} · {order.email}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-sm tabular-nums">{money(order.total)}</span>
                <select
                  value={order.status}
                  disabled={busyId === order.id}
                  onChange={(event) => void setStatus(order.id, event.target.value)}
                  onClick={(event) => event.stopPropagation()}
                  className="border border-border bg-background px-2 py-1.5 text-xs"
                  aria-label={`Status for ${order.order_number}`}
                >
                  {ORDER_STATUSES.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
              </div>
            </summary>
            <div className="grid gap-6 border-t border-border px-4 py-4 md:grid-cols-2">
              <div>
                <p className="label-caps text-muted-foreground">Ship to</p>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">
                  {order.customer_name}
                  {"\n"}
                  {order.address}
                  {"\n"}
                  {order.phone}
                  {"\n"}
                  {order.email}
                </p>
                {order.notes && (
                  <p className="mt-3 border-l-2 border-border pl-3 text-xs leading-relaxed text-muted-foreground">
                    {order.notes}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap gap-3">
                  <a
                    href={`mailto:${order.email}?subject=${encodeURIComponent(`Your order ${order.order_number}`)}`}
                    className="label-caps underline underline-offset-4 text-muted-foreground hover:text-foreground"
                  >
                    Email customer
                  </a>
                  {order.phone && (
                    <a
                      href={waLink(order.phone, `Hello ${order.customer_name}, about your order ${order.order_number}…`)}
                      target="_blank"
                      rel="noreferrer"
                      className="label-caps underline underline-offset-4 text-muted-foreground hover:text-foreground"
                    >
                      WhatsApp customer
                    </a>
                  )}
                </div>

                <div className="mt-5 border-t border-border pt-4">
                  <p className="label-caps text-muted-foreground">Invoice</p>
                  {order.invoice ? (
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                      <Link
                        to={`/invoice/${order.invoice.invoice_number}`}
                        className="font-medium underline underline-offset-4 hover:text-muted-foreground"
                      >
                        {order.invoice.invoice_number}
                      </Link>
                      <span className="label-caps text-muted-foreground">{order.invoice.status}</span>
                      <Link
                        to={`/invoice/${order.invoice.invoice_number}`}
                        className="label-caps inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                      >
                        Open <ExternalLink className="size-3" />
                      </Link>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void createInvoice(order.id)}
                      disabled={busyAction === `invoice-${order.id}`}
                      className="label-caps mt-2 inline-flex items-center gap-2 border border-border px-3 py-2 hover:bg-secondary"
                    >
                      <Receipt className="size-3.5" strokeWidth={1.5} />
                      {busyAction === `invoice-${order.id}` ? "Preparing…" : "Create invoice"}
                    </button>
                  )}
                </div>

                <div className="mt-5 border-t border-border pt-4">
                  <p className="label-caps text-muted-foreground">Customer acknowledgement</p>
                  {order.notice ? (
                    <>
                      <p className="mt-2 text-sm">
                        {order.notice.status === "sent" ? "Sent to the customer" : "Prepared — ready to send"}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <a
                          href={`mailto:${order.email}?subject=${encodeURIComponent(order.notice.subject)}&body=${encodeURIComponent(order.notice.body)}`}
                          className="label-caps inline-flex items-center gap-1.5 border border-border px-3 py-2 hover:bg-secondary"
                        >
                          <Mail className="size-3.5" strokeWidth={1.5} /> Email receipt
                        </a>
                        {order.phone && (
                          <a
                            href={waLink(order.phone, order.notice.body)}
                            target="_blank"
                            rel="noreferrer"
                            className="label-caps inline-flex items-center gap-1.5 border border-border px-3 py-2 hover:bg-secondary"
                          >
                            <MessageSquare className="size-3.5" strokeWidth={1.5} /> WhatsApp
                          </a>
                        )}
                        {order.notice.status !== "sent" && (
                          <button
                            type="button"
                            onClick={() => void markNoticeSent(order.notice!.id)}
                            disabled={busyAction === `notice-${order.notice.id}`}
                            className="label-caps underline underline-offset-4 text-muted-foreground hover:text-foreground"
                          >
                            Mark sent
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="mt-2 text-sm text-muted-foreground">
                      The acknowledgement is created automatically when an order is placed.
                    </p>
                  )}
                </div>
              </div>
              <div>
                <p className="label-caps text-muted-foreground">Prints</p>
                <ul className="mt-2 space-y-2 text-sm">
                  {(order.items || []).map((item, index) => (
                    <li key={`${order.id}-${index}`} className="flex justify-between gap-3">
                      <span>
                        {item.title} · {item.sizeDimensions} · {item.frameLabel} · ×{item.qty}
                      </span>
                      <span className="tabular-nums">{money(item.unitPrice * item.qty)}</span>
                    </li>
                  ))}
                </ul>
                <dl className="mt-3 space-y-1 border-t border-border pt-3 text-sm">
                  <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{money(order.subtotal)}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted-foreground">Shipping</dt><dd>{order.shipping === 0 ? "Complimentary" : money(order.shipping)}</dd></div>
                  <div className="flex justify-between font-medium"><dt>Total</dt><dd>{money(order.total)}</dd></div>
                </dl>
              </div>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

function ChatsPanel() {
  const [chats, setChats] = useState<ChatRow[]>([]);
  const [activeId, setActiveId] = useState("");
  const [thread, setThread] = useState<Message[]>([]);
  const [activeChat, setActiveChat] = useState<ChatRow | null>(null);
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const loadChats = useCallback(async () => {
    try {
      const data = await requestJson("/api/admin/chats");
      const list = asArray<ChatRow>(data.chats);
      setChats(list);
      setActiveId((current) => current || list[0]?.id || "");
    } catch (err) {
      setError((err as ApiError).message);
    }
  }, []);

  const loadThread = useCallback(async (id: string) => {
    try {
      const data = await requestJson(`/api/admin/chats/${id}`);
      setThread(asArray<Message>(data.messages));
      setActiveChat((data.chat as ChatRow) || null);
      setChats((current) =>
        current.map((chat) => (chat.id === id ? { ...chat, unread_for_owner: 0 } : chat)),
      );
    } catch (err) {
      setError((err as ApiError).message);
    }
  }, []);

  useEffect(() => {
    void loadChats();
  }, [loadChats]);

  useEffect(() => {
    if (!activeId) return;
    void loadThread(activeId);
    const timer = window.setInterval(() => void loadThread(activeId), 8000);
    return () => window.clearInterval(timer);
  }, [activeId, loadThread]);

  const sendReply = async (event: React.FormEvent) => {
    event.preventDefault();
    const body = reply.trim();
    if (!body || !activeId) return;
    setSending(true);
    setError("");
    try {
      await postJson(`/api/admin/chats/${activeId}/reply`, { body });
      setReply("");
      await loadThread(activeId);
      await loadChats();
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <section>
      <SectionTitle title="Messages" hint="Replies appear in the visitor's chat window" />
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      {chats.length === 0 ? (
        <p className="border border-border px-4 py-8 text-sm text-muted-foreground">
          No conversations yet. Messages from the site chat appear here.
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          <ul className="max-h-[560px] overflow-y-auto border border-border">
            {chats.map((chat) => (
              <li key={chat.id} className="border-b border-border last:border-b-0">
                <button
                  type="button"
                  onClick={() => setActiveId(chat.id)}
                  className={`w-full px-4 py-3 text-left transition-colors ${
                    chat.id === activeId ? "bg-secondary" : "hover:bg-secondary/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-display text-lg leading-tight">{chat.name || "Website visitor"}</p>
                    {chat.unread_for_owner > 0 && (
                      <span className="label-caps bg-foreground px-1.5 py-0.5 text-background">
                        {chat.unread_for_owner}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {chat.email || chat.phone || "No contact details"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{fmtTime(chat.last_message_at)}</p>
                </button>
              </li>
            ))}
          </ul>

          <div className="flex min-h-[420px] flex-col border border-border">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3">
              <div>
                <p className="font-display text-xl leading-tight">{activeChat?.name || "Conversation"}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {activeChat?.email || "No email"} · {activeChat?.phone || "No phone"}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                {activeChat?.email && (
                  <a
                    href={`mailto:${activeChat.email}?subject=${encodeURIComponent("Your message to James Mbise")}`}
                    className="label-caps inline-flex items-center gap-1.5 underline underline-offset-4 text-muted-foreground hover:text-foreground"
                  >
                    <Mail className="size-3.5" /> Email
                  </a>
                )}
                {activeChat?.phone && (
                  <a
                    href={waLink(activeChat.phone, "Hello from James Mbise Studio —")}
                    target="_blank"
                    rel="noreferrer"
                    className="label-caps inline-flex items-center gap-1.5 underline underline-offset-4 text-muted-foreground hover:text-foreground"
                  >
                    <MessageSquare className="size-3.5" /> WhatsApp
                  </a>
                )}
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto bg-background px-4 py-4" style={{ maxHeight: 380 }}>
              {thread.length === 0 && (
                <p className="text-sm text-muted-foreground">No messages in this thread yet.</p>
              )}
              {thread.map((message) => (
                <div
                  key={message.id}
                  className={`max-w-[85%] px-3.5 py-2.5 text-sm leading-relaxed ${
                    message.sender === "owner"
                      ? "ml-auto bg-foreground text-background"
                      : "mr-auto border border-border bg-secondary"
                  }`}
                >
                  <p className="whitespace-pre-line">{message.body}</p>
                  <p className={`mt-1 text-[11px] ${message.sender === "owner" ? "text-background/60" : "text-muted-foreground"}`}>
                    {message.sender === "owner" ? "You" : activeChat?.name || "Visitor"} · {fmtTime(message.created_at)}
                  </p>
                </div>
              ))}
            </div>

            <form onSubmit={sendReply} className="flex items-end gap-2 border-t border-border p-3">
              <textarea
                value={reply}
                onChange={(event) => setReply(event.target.value)}
                rows={2}
                maxLength={2000}
                placeholder="Reply in chat…"
                aria-label="Reply"
                className={`${fieldClass} h-auto resize-none py-2`}
              />
              <button
                type="submit"
                disabled={sending || !reply.trim()}
                className="grid size-11 shrink-0 place-items-center bg-foreground text-background disabled:opacity-40"
                aria-label="Send reply"
              >
                <Send className="size-4" strokeWidth={1.5} />
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

function ContactsPanel() {
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const data = await requestJson("/api/admin/contacts");
        setContacts(asArray<ContactRow>(data.contacts));
      } catch (err) {
        setError((err as ApiError).message);
      }
    };
    void load();
  }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return contacts;
    return contacts.filter((contact) =>
      [contact.name, contact.email, contact.phone, contact.topic]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle)),
    );
  }, [contacts, query]);

  const optedIn = contacts.filter((contact) => contact.marketing_opt_in);

  const copyEmails = async () => {
    const list = optedIn.map((contact) => contact.email).join(", ");
    try {
      await navigator.clipboard.writeText(list);
      setCopied("Copied opted-in emails");
    } catch {
      setCopied("Copy failed — select the list below");
    }
  };

  return (
    <section>
      <SectionTitle
        title="Contacts"
        hint={`${contacts.length} collected · ${optedIn.length} opted in to offers`}
      />
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name, email or phone"
          aria-label="Search contacts"
          className={`${fieldClass} max-w-xs`}
        />
        <button type="button" onClick={() => void copyEmails()} className="label-caps inline-flex items-center gap-2 border border-border px-4 py-3 hover:bg-secondary">
          <Copy className="size-3.5" strokeWidth={1.5} /> Copy opted-in emails
        </button>
        {copied && <span className="text-xs text-muted-foreground">{copied}</span>}
      </div>

      <div className="overflow-x-auto border border-border">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-border bg-secondary/60">
            <tr className="label-caps text-muted-foreground">
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3">Offers</th>
              <th className="px-4 py-3">Added</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-muted-foreground">
                  No contacts yet. Checkout, chat and the contact form collect them here.
                </td>
              </tr>
            )}
            {filtered.map((contact) => (
              <tr key={contact.id} className="border-b border-border last:border-b-0">
                <td className="px-4 py-3">
                  <p className="font-medium">{contact.name || "—"}</p>
                  <p className="text-xs text-muted-foreground">{contact.email}</p>
                  {contact.message && (
                    <p className="mt-1 max-w-xs truncate text-xs text-muted-foreground">
                      {contact.topic ? `${contact.topic}: ` : ""}{contact.message}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3">{contact.phone || "—"}</td>
                <td className="px-4 py-3 label-caps text-muted-foreground">{contact.source}</td>
                <td className="px-4 py-3">
                  {contact.marketing_opt_in ? (
                    <span className="inline-flex items-center gap-1 text-xs"><Check className="size-3.5" /> Yes</span>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">{fmtDate(contact.created_at)}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-3">
                    <a href={`mailto:${contact.email}`} className="label-caps underline underline-offset-4 text-muted-foreground hover:text-foreground">
                      Email
                    </a>
                    {contact.phone && (
                      <a
                        href={waLink(contact.phone, "Hello from James Mbise Studio —")}
                        target="_blank"
                        rel="noreferrer"
                        className="label-caps underline underline-offset-4 text-muted-foreground hover:text-foreground"
                      >
                        WhatsApp
                      </a>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ImageField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="label-caps mb-2 block">Lead image</label>
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={fieldClass}
        placeholder="/photos/james-atlas.jpg or https://…"
      />
      <div className="mt-2 flex flex-wrap gap-2">
        {IMAGE_CHOICES.map((src) => (
          <button
            key={src}
            type="button"
            onClick={() => onChange(src)}
            className={`size-11 overflow-hidden border ${value === src ? "border-foreground" : "border-border"}`}
            aria-label={`Use ${src.split("/").pop()}`}
          >
            <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" />
          </button>
        ))}
      </div>
    </div>
  );
}

function JournalPanel() {
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [category, setCategory] = useState("Field notes");
  const [excerpt, setExcerpt] = useState("");
  const [body, setBody] = useState("");
  const [image, setImage] = useState("");
  const [published, setPublished] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await requestJson("/api/admin/posts");
      setPosts(asArray<PostRow>(data.posts));
      setError("");
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const reset = () => {
    setEditingId("");
    setTitle("");
    setSlug("");
    setCategory("Field notes");
    setExcerpt("");
    setBody("");
    setImage("");
    setPublished(false);
  };

  const edit = (post: PostRow) => {
    setEditingId(post.id);
    setTitle(post.title);
    setSlug(post.slug);
    setCategory(post.category);
    setExcerpt(post.excerpt || "");
    setBody(post.body);
    setImage(post.image || "");
    setPublished(post.published);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    const payload = { title, slug, category, excerpt, body, image, published };
    try {
      if (editingId) {
        await requestJson(`/api/admin/posts/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await postJson("/api/admin/posts", payload);
      }
      reset();
      await load();
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const togglePublished = async (post: PostRow) => {
    try {
      await requestJson(`/api/admin/posts/${post.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ published: !post.published }),
      });
      await load();
    } catch (err) {
      setError((err as ApiError).message);
    }
  };

  return (
    <section>
      <SectionTitle
        title="Journal"
        hint="Field notes written here appear on the public journal"
      />
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr]">
        <form onSubmit={save} className="border border-border p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="label-caps text-muted-foreground">
              {editingId ? "Editing entry" : "New entry"}
            </p>
            {editingId && (
              <button type="button" onClick={reset} className="label-caps underline underline-offset-4 text-muted-foreground">
                Cancel
              </button>
            )}
          </div>
          <label htmlFor="post-title" className="label-caps mb-2 mt-4 block">Title</label>
          <input
            id="post-title"
            required
            maxLength={160}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className={fieldClass}
            placeholder="The long wait at Silale"
          />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="post-category" className="label-caps mb-2 block">Category</label>
              <input
                id="post-category"
                maxLength={60}
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className={fieldClass}
              />
            </div>
            <div>
              <label htmlFor="post-slug" className="label-caps mb-2 block">URL slug</label>
              <input
                id="post-slug"
                maxLength={120}
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
                className={fieldClass}
                placeholder="auto from title"
              />
            </div>
          </div>
          <label htmlFor="post-excerpt" className="label-caps mb-2 mt-4 block">Standfirst</label>
          <textarea
            id="post-excerpt"
            rows={2}
            maxLength={400}
            value={excerpt}
            onChange={(event) => setExcerpt(event.target.value)}
            className={`${fieldClass} h-auto resize-y py-3`}
            placeholder="One or two lines shown on the journal index."
          />
          <label htmlFor="post-body" className="label-caps mb-2 mt-4 block">Story</label>
          <textarea
            id="post-body"
            required
            rows={12}
            maxLength={20000}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            className={`${fieldClass} h-auto resize-y py-3`}
            placeholder={"Write the field note…\n\nUse ## for a section heading and > for a pull quote."}
          />
          <div className="mt-4">
            <ImageField id="post-image" value={image} onChange={setImage} />
          </div>
          <label className="mt-5 flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={published}
              onChange={(event) => setPublished(event.target.checked)}
              className="size-4 accent-foreground"
            />
            Publish on the website immediately
          </label>
          <button type="submit" disabled={saving} className={`${btnPrimary} mt-5 w-full`}>
            {saving ? "Saving…" : editingId ? "Save changes" : published ? "Publish entry" : "Save draft"}
          </button>
        </form>

        <div>
          <p className="label-caps text-muted-foreground">Entries</p>
          {loading && <p className="mt-3 label-caps text-muted-foreground">Loading…</p>}
          <ul className="mt-2 border border-border">
            {!loading && posts.length === 0 && (
              <li className="px-4 py-8 text-sm text-muted-foreground">
                No entries yet. Write the first field note on the left.
              </li>
            )}
            {posts.map((post) => (
              <li key={post.id} className="border-b border-border px-4 py-4 last:border-b-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="max-w-sm">
                    <p className="font-display text-xl leading-tight">{post.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {post.category} · {fmtDate(post.published_at || post.created_at)} ·{" "}
                      {post.published ? "published" : "draft"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {post.published && (
                      <Link
                        to={`/journal/${post.slug}`}
                        className="label-caps inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                      >
                        View <ExternalLink className="size-3" />
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => edit(post)}
                      className="label-caps inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                    >
                      <Pencil className="size-3" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void togglePublished(post)}
                      className="label-caps text-muted-foreground underline underline-offset-4 hover:text-foreground"
                    >
                      {post.published ? "Unpublish" : "Publish"}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function SafarisPanel() {
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [requests, setRequests] = useState<SafariRequestRow[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [destination, setDestination] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [price, setPrice] = useState("0");
  const [deposit, setDeposit] = useState("");
  const [seats, setSeats] = useState("8");
  const [status, setStatus] = useState("open");
  const [description, setDescription] = useState("");
  const [itinerary, setItinerary] = useState("");
  const [image, setImage] = useState("");
  const [busyRequest, setBusyRequest] = useState("");

  const load = useCallback(async () => {
    try {
      const [groupData, requestData] = await Promise.all([
        requestJson("/api/admin/safari-groups"),
        requestJson("/api/admin/safari-requests"),
      ]);
      setGroups(asArray<GroupRow>(groupData.groups));
      setRequests(asArray<SafariRequestRow>(requestData.requests));
      setError("");
    } catch (err) {
      setError((err as ApiError).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const reset = () => {
    setEditingId("");
    setTitle("");
    setSlug("");
    setDestination("");
    setStartDate("");
    setEndDate("");
    setPrice("0");
    setDeposit("");
    setSeats("8");
    setStatus("open");
    setDescription("");
    setItinerary("");
    setImage("");
  };

  const edit = (group: GroupRow) => {
    setEditingId(group.id);
    setTitle(group.title);
    setSlug(group.slug);
    setDestination(group.destination);
    setStartDate(group.start_date);
    setEndDate(group.end_date);
    setPrice(String(group.price));
    setDeposit(group.deposit === null ? "" : String(group.deposit));
    setSeats(String(group.seats));
    setStatus(group.status);
    setDescription(group.description);
    setItinerary(group.itinerary || "");
    setImage(group.image || "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    const payload = {
      title, slug, destination,
      start_date: startDate,
      end_date: endDate,
      price: Number(price),
      deposit: deposit === "" ? null : Number(deposit),
      seats: Number(seats),
      status, description, itinerary, image,
    };
    try {
      if (editingId) {
        await requestJson(`/api/admin/safari-groups/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await postJson("/api/admin/safari-groups", payload);
      }
      reset();
      await load();
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const setRequestStatus = async (id: string, next: string) => {
    setBusyRequest(id);
    try {
      await requestJson(`/api/admin/safari-requests/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      setRequests((current) => current.map((request) => (request.id === id ? { ...request, status: next } : request)));
      await load();
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusyRequest("");
    }
  };

  const groupTitle = (id: string) => groups.find((group) => group.id === id)?.title || "Safari group";

  return (
    <section>
      <SectionTitle
        title="Safari groups"
        hint="Post departures and confirm the people who request a place"
      />
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      <div className="grid gap-8 xl:grid-cols-[1fr_0.9fr]">
        <form onSubmit={save} className="border border-border p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="label-caps text-muted-foreground">{editingId ? "Editing departure" : "New departure"}</p>
            {editingId && (
              <button type="button" onClick={reset} className="label-caps underline underline-offset-4 text-muted-foreground">
                Cancel
              </button>
            )}
          </div>
          <label htmlFor="group-title" className="label-caps mb-2 mt-4 block">Title</label>
          <input
            id="group-title"
            required
            maxLength={160}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className={fieldClass}
            placeholder="Tarangire in the dry season"
          />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="group-destination" className="label-caps mb-2 block">Destination</label>
              <input
                id="group-destination"
                required
                maxLength={120}
                value={destination}
                onChange={(event) => setDestination(event.target.value)}
                className={fieldClass}
                placeholder="Tarangire National Park"
              />
            </div>
            <div>
              <label htmlFor="group-slug" className="label-caps mb-2 block">URL slug</label>
              <input
                id="group-slug"
                maxLength={120}
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
                className={fieldClass}
                placeholder="auto from title"
              />
            </div>
            <div>
              <label htmlFor="group-start" className="label-caps mb-2 block">Starts</label>
              <input id="group-start" type="date" required value={startDate} onChange={(event) => setStartDate(event.target.value)} className={fieldClass} />
            </div>
            <div>
              <label htmlFor="group-end" className="label-caps mb-2 block">Ends</label>
              <input id="group-end" type="date" required value={endDate} onChange={(event) => setEndDate(event.target.value)} className={fieldClass} />
            </div>
            <div>
              <label htmlFor="group-price" className="label-caps mb-2 block">Price per person (USD)</label>
              <input id="group-price" type="number" min={0} required value={price} onChange={(event) => setPrice(event.target.value)} className={fieldClass} />
            </div>
            <div>
              <label htmlFor="group-deposit" className="label-caps mb-2 block">Deposit (USD)</label>
              <input id="group-deposit" type="number" min={0} value={deposit} onChange={(event) => setDeposit(event.target.value)} className={fieldClass} placeholder="optional" />
            </div>
            <div>
              <label htmlFor="group-seats" className="label-caps mb-2 block">Places</label>
              <input id="group-seats" type="number" min={1} max={40} required value={seats} onChange={(event) => setSeats(event.target.value)} className={fieldClass} />
            </div>
            <div>
              <label htmlFor="group-status" className="label-caps mb-2 block">Status</label>
              <select id="group-status" value={status} onChange={(event) => setStatus(event.target.value)} className={fieldClass}>
                <option value="open">Open for requests</option>
                <option value="full">Full</option>
                <option value="closed">Closed / hidden</option>
              </select>
            </div>
          </div>
          <label htmlFor="group-description" className="label-caps mb-2 mt-4 block">Description</label>
          <textarea
            id="group-description"
            required
            rows={5}
            maxLength={4000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className={`${fieldClass} h-auto resize-y py-3`}
            placeholder="What the trip is, who it suits, what is included."
          />
          <label htmlFor="group-itinerary" className="label-caps mb-2 mt-4 block">Itinerary</label>
          <textarea
            id="group-itinerary"
            rows={5}
            maxLength={8000}
            value={itinerary}
            onChange={(event) => setItinerary(event.target.value)}
            className={`${fieldClass} h-auto resize-y py-3`}
            placeholder={"One stop per line, e.g.\nDay 1 | Arusha to Tarangire | Afternoon game drive…"}
          />
          <div className="mt-4">
            <ImageField id="group-image" value={image} onChange={setImage} />
          </div>
          <button type="submit" disabled={saving} className={`${btnPrimary} mt-5 w-full`}>
            {saving ? "Saving…" : editingId ? "Save departure" : "Post departure"}
          </button>
        </form>

        <div className="space-y-8">
          <div>
            <p className="label-caps text-muted-foreground">Departures</p>
            <ul className="mt-2 border border-border">
              {groups.length === 0 && (
                <li className="px-4 py-6 text-sm text-muted-foreground">No departures yet.</li>
              )}
              {groups.map((group) => (
                <li key={group.id} className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3 last:border-b-0">
                  <div>
                    <p className="font-display text-lg leading-tight">{group.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {group.start_date} → {group.end_date} · {group.status} ·{" "}
                      {group.seatsTaken}/{group.seats} taken
                    </p>
                  </div>
                  <div className="flex gap-3">
                    <Link
                      to={`/safaris/${group.slug}`}
                      className="label-caps inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                    >
                      View <ExternalLink className="size-3" />
                    </Link>
                    <button type="button" onClick={() => edit(group)} className="label-caps inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
                      <Pencil className="size-3" /> Edit
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="label-caps text-muted-foreground">Place requests</p>
            <ul className="mt-2 border border-border">
              {requests.length === 0 && (
                <li className="px-4 py-6 text-sm text-muted-foreground">No requests yet.</li>
              )}
              {requests.map((request) => (
                <li key={request.id} className="border-b border-border px-4 py-4 last:border-b-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-display text-lg leading-tight">{request.name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {groupTitle(request.group_id)} · {request.party_size} guest{request.party_size === 1 ? "" : "s"} · {fmtDate(request.created_at)}
                      </p>
                    </div>
                    <select
                      value={request.status}
                      disabled={busyRequest === request.id}
                      onChange={(event) => void setRequestStatus(request.id, event.target.value)}
                      className="border border-border bg-background px-2 py-1.5 text-xs"
                      aria-label={`Status for ${request.name}`}
                    >
                      <option value="new">New</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="declined">Declined</option>
                    </select>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {request.email} · {request.phone}
                  </p>
                  {request.message && (
                    <p className="mt-2 border-l-2 border-border pl-3 text-xs leading-relaxed text-muted-foreground">
                      {request.message}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-3">
                    <a
                      href={`mailto:${request.email}?subject=${encodeURIComponent(`Your safari request — ${groupTitle(request.group_id)}`)}`}
                      className="label-caps underline underline-offset-4 text-muted-foreground hover:text-foreground"
                    >
                      Email
                    </a>
                    <a
                      href={waLink(request.phone, `Hello ${request.name}, about your safari request for ${groupTitle(request.group_id)}…`)}
                      target="_blank"
                      rel="noreferrer"
                      className="label-caps underline underline-offset-4 text-muted-foreground hover:text-foreground"
                    >
                      WhatsApp
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

function InvoicesPanel() {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await requestJson("/api/admin/invoices");
      setInvoices(asArray<InvoiceRow>(data.invoices));
      setError("");
    } catch (err) {
      setError((err as ApiError).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (id: string, status: string) => {
    setBusyId(id);
    try {
      await requestJson(`/api/admin/invoices/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      setInvoices((current) => current.map((invoice) => (invoice.id === id ? { ...invoice, status } : invoice)));
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusyId("");
    }
  };

  return (
    <section>
      <SectionTitle
        title="Invoices"
        hint="Every order receives an invoice automatically"
      />
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      {invoices.length === 0 && (
        <p className="border border-border px-4 py-8 text-sm text-muted-foreground">
          No invoices yet. They are issued automatically when an order is placed.
        </p>
      )}
      <div className="overflow-x-auto border border-border">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="label-caps px-4 py-3 text-muted-foreground">Invoice</th>
              <th className="label-caps px-4 py-3 text-muted-foreground">Customer</th>
              <th className="label-caps px-4 py-3 text-muted-foreground">Issued</th>
              <th className="label-caps px-4 py-3 text-right text-muted-foreground">Total</th>
              <th className="label-caps px-4 py-3 text-muted-foreground">Status</th>
              <th className="label-caps px-4 py-3 text-right text-muted-foreground">Open</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((invoice) => (
              <tr key={invoice.id} className="border-b border-border last:border-b-0">
                <td className="px-4 py-3 font-medium">{invoice.invoice_number}</td>
                <td className="px-4 py-3">
                  <p>{invoice.customer_name}</p>
                  <p className="text-xs text-muted-foreground">{invoice.email}</p>
                </td>
                <td className="px-4 py-3 text-muted-foreground">{fmtDate(invoice.issued_at)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(invoice.total)}</td>
                <td className="px-4 py-3">
                  <select
                    value={invoice.status}
                    disabled={busyId === invoice.id}
                    onChange={(event) => void setStatus(invoice.id, event.target.value)}
                    className="border border-border bg-background px-2 py-1.5 text-xs"
                    aria-label={`Status for ${invoice.invoice_number}`}
                  >
                    {["issued", "sent", "paid", "void"].map((status) => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3 text-right">
                  <Link
                    to={`/invoice/${invoice.invoice_number}`}
                    className="label-caps inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                  >
                    View <ExternalLink className="size-3" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function NewsPanel() {
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [ownerEmail, setOwnerEmail] = useState("");
  const [sent, setSent] = useState<{ recipients: string[]; count: number; subject: string; body: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await requestJson("/api/admin/campaigns");
      setCampaigns(asArray<CampaignRow>(data.campaigns));
      setOwnerEmail(String(data.ownerEmail ?? ""));
    } catch (err) {
      setError((err as ApiError).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSent(null);
    try {
      const data = await postJson("/api/admin/campaigns", { subject, body: message });
      const recipients = asArray<string>(data.recipients);
      const campaign = data.campaign as CampaignRow | null;
      setSent({
        recipients,
        count: campaign?.recipient_count ?? recipients.length,
        subject,
        body: message,
      });
      setSubject("");
      setMessage("");
      await load();
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  const mailto = sent && sent.recipients.length
    ? `mailto:${ownerEmail}?bcc=${encodeURIComponent(sent.recipients.join(","))}&subject=${encodeURIComponent(sent.subject)}&body=${encodeURIComponent(sent.body)}`
    : "";

  return (
    <section>
      <SectionTitle
        title="Offers & news"
        hint="Write once, then send to contacts who opted in"
      />
      <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <form onSubmit={create} className="border border-border p-5">
          <label htmlFor="news-subject" className="label-caps mb-2 block">Subject</label>
          <input
            id="news-subject"
            required
            maxLength={200}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            className={fieldClass}
            placeholder="New prints from Tarangire — and a lens offer"
          />
          <label htmlFor="news-body" className="label-caps mb-2 mt-5 block">Message</label>
          <textarea
            id="news-body"
            required
            rows={8}
            maxLength={5000}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            className={`${fieldClass} h-auto resize-y py-3`}
            placeholder="Write the offer or news for your contacts…"
          />
          {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
          <button type="submit" disabled={busy} className={`${btnPrimary} mt-5 w-full`}>
            {busy ? "Preparing…" : "Prepare mailing"}
          </button>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Only contacts who ticked the offers box are included. Delivery opens
            your email app with the opted-in addresses in BCC, so nothing is sent
            without you pressing send.
          </p>
        </form>

        <div>
          {sent && (
            <div className="mb-6 border border-border bg-secondary/60 p-5">
              <p className="label-caps text-foreground">Mailing ready</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {sent.count === 0
                  ? "No contacts have opted in yet, so there is nothing to send."
                  : `${sent.count} opted-in contact${sent.count === 1 ? "" : "s"} in this mailing.`}
              </p>
              {sent.count > 0 && (
                <>
                  {mailto && (
                    <a href={mailto} className={`${btnPrimary} mt-4 inline-flex`}>
                      Open email draft
                    </a>
                  )}
                  <p className="mt-3 break-words text-xs leading-relaxed text-muted-foreground">
                    BCC: {sent.recipients.join(", ")}
                    {sent.count > sent.recipients.length ? ` +${sent.count - sent.recipients.length} more` : ""}
                  </p>
                </>
              )}
            </div>
          )}

          <p className="label-caps text-muted-foreground">Previously prepared</p>
          <ul className="mt-2 border border-border">
            {campaigns.length === 0 && (
              <li className="px-4 py-6 text-sm text-muted-foreground">No mailings prepared yet.</li>
            )}
            {campaigns.map((campaign) => (
              <li key={campaign.id} className="border-b border-border px-4 py-3 last:border-b-0">
                <p className="text-sm font-medium">{campaign.subject}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {fmtDate(campaign.created_at)} · {campaign.recipient_count} recipients · {campaign.status.replaceAll("_", " ")}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function AccountPanel({
  email,
  recoveryCodesLeft,
}: {
  email: string;
  recoveryCodesLeft: number;
}) {
  const [account, setAccount] = useState<{ email: string; createdAt: string; recoveryCodesLeft: number } | null>(null);
  const [loadError, setLoadError] = useState("");

  const [pwCurrent, setPwCurrent] = useState("");
  const [pwNext, setPwNext] = useState("");
  const [pwConfirm, setPwConfirm] = useState("");
  const [pwError, setPwError] = useState("");
  const [pwDone, setPwDone] = useState("");
  const [pwBusy, setPwBusy] = useState(false);

  const [rcCode, setRcCode] = useState("");
  const [rcError, setRcError] = useState("");
  const [rcCodes, setRcCodes] = useState<string[]>([]);
  const [rcBusy, setRcBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await requestJson("/api/studio/account");
      setAccount({
        email: String(data.email ?? ""),
        createdAt: String(data.createdAt ?? ""),
        recoveryCodesLeft: Number(data.recoveryCodesLeft ?? 0),
      });
      setLoadError("");
    } catch (err) {
      setLoadError((err as ApiError).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setPwError("");
    setPwDone("");
    if (pwNext.length < 12) {
      setPwError("Choose a password with at least 12 characters.");
      return;
    }
    if (pwNext !== pwConfirm) {
      setPwError("The two new passwords do not match.");
      return;
    }
    setPwBusy(true);
    try {
      await firebaseChangePassword(pwCurrent, pwNext);
      await studioPost("/api/studio/password-changed", {});
      setPwDone("Password changed. Other signed-in desk devices were signed out.");
      setPwCurrent("");
      setPwNext("");
      setPwConfirm("");
    } catch (err) {
      setPwError(authErrorMessage(err));
    } finally {
      setPwBusy(false);
    }
  };

  const regenerateCodes = async (event: React.FormEvent) => {
    event.preventDefault();
    setRcError("");
    setRcCodes([]);
    setRcBusy(true);
    try {
      const data = await studioPost("/api/studio/recovery-codes", { code: rcCode });
      setRcCodes(asArray<string>(data.recoveryCodes));
      setRcCode("");
      await load();
    } catch (err) {
      setRcError((err as ApiError).message);
    } finally {
      setRcBusy(false);
    }
  };

  const left = account?.recoveryCodesLeft ?? recoveryCodesLeft;

  return (
    <section className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
      <div>
        <SectionTitle title="Studio account" hint="Used only for this desk" />
        {loadError && <p className="mb-3 text-sm text-destructive">{loadError}</p>}
        <dl className="border border-border text-sm">
          <div className="flex justify-between gap-4 border-b border-border px-4 py-3">
            <dt className="text-muted-foreground">Email</dt>
            <dd className="text-right">{account?.email || email}</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-border px-4 py-3">
            <dt className="text-muted-foreground">Two-step verification</dt>
            <dd className="inline-flex items-center gap-1.5 text-right">
              <Check className="size-3.5" /> Authenticator app
            </dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-border px-4 py-3">
            <dt className="text-muted-foreground">Recovery codes left</dt>
            <dd className="text-right tabular-nums">{left} of 8</dd>
          </div>
          <div className="flex justify-between gap-4 px-4 py-3">
            <dt className="text-muted-foreground">Created</dt>
            <dd className="text-right">{account?.createdAt ? fmtDate(account.createdAt) : "—"}</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          The desk session lasts 12 hours. Signing out ends it on this device;
          changing the password ends it everywhere else.
        </p>

        <SectionTitle title="Recovery codes" hint={`${left} remaining`} />
        <p className="-mt-2 text-sm leading-relaxed text-muted-foreground">
          Replace all codes with a fresh set. Old codes stop working immediately.
          You will see the new codes once.
        </p>
        {rcCodes.length > 0 ? (
          <>
            <RecoveryCodeList codes={rcCodes} />
            <button
              type="button"
              onClick={() => setRcCodes([])}
              className="label-caps mt-4 text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              I have saved them
            </button>
          </>
        ) : (
          <form onSubmit={regenerateCodes} className="mt-4 flex flex-wrap items-end gap-3">
            <div className="min-w-[12rem] flex-1">
              <label htmlFor="rc-code" className="label-caps mb-2 block">Current app code</label>
              <input
                id="rc-code"
                inputMode="numeric"
                maxLength={6}
                value={rcCode}
                onChange={(event) => setRcCode(event.target.value.replace(/\D/g, ""))}
                className={`${fieldClass} font-mono`}
                placeholder="000000"
              />
            </div>
            <button type="submit" disabled={rcBusy || rcCode.length !== 6} className={`${btnPrimary}`}>
              {rcBusy ? "Generating…" : "New codes"}
            </button>
          </form>
        )}
        {rcError && <p className="mt-3 text-sm text-destructive">{rcError}</p>}
      </div>

      <div>
        <SectionTitle title="Change password" hint="Checked by Firebase" />
        <form onSubmit={changePassword} className="border border-border p-5">
          <label htmlFor="pw-current" className="label-caps mb-2 block">Current password</label>
          <input
            id="pw-current"
            type="password"
            required
            autoComplete="current-password"
            value={pwCurrent}
            onChange={(event) => setPwCurrent(event.target.value)}
            className={fieldClass}
          />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pw-next" className="label-caps mb-2 block">New password</label>
              <input
                id="pw-next"
                type="password"
                required
                minLength={12}
                autoComplete="new-password"
                value={pwNext}
                onChange={(event) => setPwNext(event.target.value)}
                className={fieldClass}
                placeholder="At least 12 characters"
              />
            </div>
            <div>
              <label htmlFor="pw-confirm" className="label-caps mb-2 block">Repeat new password</label>
              <input
                id="pw-confirm"
                type="password"
                required
                autoComplete="new-password"
                value={pwConfirm}
                onChange={(event) => setPwConfirm(event.target.value)}
                className={fieldClass}
              />
            </div>
          </div>
          {pwError && <p className="mt-4 text-sm text-destructive">{pwError}</p>}
          {pwDone && <p className="mt-4 text-sm">{pwDone}</p>}
          <button type="submit" disabled={pwBusy} className={`${btnPrimary} mt-5 w-full`}>
            {pwBusy ? "Saving…" : "Change password"}
          </button>
        </form>
        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          The password lives in Firebase Authentication. Changing it ends every
          other desk session; this device stays signed in. Forgot the current
          password? Sign out and use “Forgot password or lost phone?” on the sign-in
          screen to receive a Firebase reset link. A lost phone still needs one of
          your saved recovery codes at sign-in.
        </p>
      </div>
    </section>
  );
}

function AlertsPanel({ me }: { me: Me }) {
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [ownerEmail, setOwnerEmail] = useState(me.email);
  const [whatsapp, setWhatsapp] = useState(me.whatsapp);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const data = await requestJson("/api/admin/alerts");
        setAlerts(asArray<AlertRow>(data.alerts));
        setOwnerEmail(String(data.ownerEmail ?? me.email));
        setWhatsapp(String(data.whatsapp ?? me.whatsapp));
      } catch (err) {
        setError((err as ApiError).message);
      }
    };
    void load();
  }, [me.email, me.whatsapp]);

  return (
    <section>
      <SectionTitle
        title="Alerts"
        hint={`Push each alert to +${whatsapp} or ${ownerEmail}`}
      />
      <p className="mb-5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        Every order, inquiry and chat message creates an alert here. Use the
        WhatsApp button to open the message ready to send to the studio number,
        or email it to the alert address.
      </p>
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      {alerts.length === 0 && (
        <p className="border border-border px-4 py-8 text-sm text-muted-foreground">No alerts yet.</p>
      )}
      <ul className="border border-border">
        {alerts.map((alert) => (
          <li key={alert.id} className="border-b border-border px-4 py-4 last:border-b-0">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <p className="label-caps text-muted-foreground">{alert.kind} · {fmtTime(alert.created_at)}</p>
                <p className="mt-1 text-sm font-medium">{alert.subject}</p>
                <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{alert.body}</p>
              </div>
              <div className="flex flex-col gap-2 text-right">
                <a
                  href={waLink(whatsapp, `${alert.subject}\n\n${alert.body}`)}
                  target="_blank"
                  rel="noreferrer"
                  className="label-caps border border-border px-3 py-2 hover:bg-secondary"
                >
                  WhatsApp
                </a>
                <a
                  href={`mailto:${ownerEmail}?subject=${encodeURIComponent(alert.subject)}&body=${encodeURIComponent(alert.body)}`}
                  className="label-caps border border-border px-3 py-2 hover:bg-secondary"
                >
                  Email
                </a>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
