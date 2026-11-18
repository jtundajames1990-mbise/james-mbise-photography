import { useState, type FormEvent } from "react";
import { Link } from "@/lib/router";
import { subscribeToStore } from "@/lib/store-client";
import { fieldClass } from "@/lib/styles";

type Status = "idle" | "saving" | "done" | "error";

export function NewsletterForm({ tone = "light" }: { tone?: "light" | "dark" }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");

  const dark = tone === "dark";
  const inputClass = dark
    ? "h-12 w-full border border-store-paper/25 bg-transparent px-4 text-base text-store-paper placeholder:text-store-paper/50 focus:border-store-gold focus:outline-none"
    : fieldClass;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!email.trim() || !consent) return;
    setStatus("saving");
    setError("");
    try {
      await subscribeToStore(email.trim(), name.trim(), consent);
      setStatus("done");
      setEmail("");
      setName("");
      setConsent(false);
    } catch (cause) {
      setStatus("error");
      setError(cause instanceof Error ? cause.message : "Please try again.");
    }
  }

  if (status === "done") {
    return (
      <p className={`text-sm leading-relaxed ${dark ? "text-store-paper/85" : "text-foreground/80"}`}>
        Thank you — you are on the list. We will write only when there is something new in the
        store, and you can unsubscribe from any email.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={`label-caps ${dark ? "text-store-paper/70" : "text-muted-foreground"}`}>Email</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            className={`${inputClass} mt-2`}
          />
        </label>
        <label className="block">
          <span className={`label-caps ${dark ? "text-store-paper/70" : "text-muted-foreground"}`}>
            First name (optional)
          </span>
          <input
            type="text"
            autoComplete="given-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={`${inputClass} mt-2`}
          />
        </label>
      </div>
      <label className={`flex items-start gap-3 text-xs leading-relaxed ${dark ? "text-store-paper/75" : "text-muted-foreground"}`}>
        <input
          type="checkbox"
          required
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-store-gold"
        />
        <span>
          I agree to receive occasional store news by email. See the{" "}
          <Link to="/safari-store/shipping-returns#privacy" className="underline underline-offset-2">
            privacy note
          </Link>
          . No more than once a month, and easy to leave.
        </span>
      </label>
      <button
        type="submit"
        disabled={status === "saving" || !consent}
        className={
          dark
            ? "inline-flex h-12 items-center justify-center border border-store-gold px-7 label-caps text-store-gold transition-colors hover:bg-store-gold hover:text-store-forest disabled:pointer-events-none disabled:opacity-40"
            : "inline-flex h-12 items-center justify-center border border-foreground bg-foreground px-7 label-caps text-background transition-colors hover:bg-foreground/85 disabled:pointer-events-none disabled:opacity-40"
        }
      >
        {status === "saving" ? "Saving…" : "Join the list"}
      </button>
      {status === "error" && (
        <p role="alert" className={`text-xs ${dark ? "text-store-sand" : "text-destructive"}`}>
          {error}
        </p>
      )}
    </form>
  );
}
