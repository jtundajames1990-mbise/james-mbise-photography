import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { useRouter } from "@/lib/router";
import { ApiError, postJson, requestJson } from "@/lib/api";
import { fieldClass } from "@/lib/styles";

type ChatMessage = {
  id: string;
  sender: "customer" | "owner";
  body: string;
  createdAt: string;
};

type Profile = { name: string; email: string; phone: string };

const VISITOR_KEY = "james-chat-visitor-v1";
const PROFILE_KEY = "james-chat-profile-v1";
const OWNER_WHATSAPP = "255747534320";

function visitorKey() {
  try {
    const existing = window.localStorage.getItem(VISITOR_KEY);
    if (existing) return existing;
    const created = crypto.randomUUID();
    window.localStorage.setItem(VISITOR_KEY, created);
    return created;
  } catch {
    return crypto.randomUUID();
  }
}

function readProfile(): Profile | null {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Profile>;
    if (typeof parsed.name !== "string" || typeof parsed.email !== "string") return null;
    return { name: parsed.name, email: parsed.email, phone: typeof parsed.phone === "string" ? parsed.phone : "" };
  } catch {
    return null;
  }
}

function whatsappLink(profile: Profile, body: string) {
  const text = `[Website message] ${profile.name}${profile.email ? ` (${profile.email})` : ""}: ${body}`;
  return `https://wa.me/${OWNER_WHATSAPP}?text=${encodeURIComponent(text.slice(0, 1500))}`;
}

export function ChatWidget() {
  const { path } = useRouter();
  const hidden = path.startsWith("/admin");
  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(readProfile);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [lastSent, setLastSent] = useState("");
  const scroller = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const data = await requestJson(`/api/chat?visitorKey=${visitorKey()}`);
      if (Array.isArray(data.messages)) setMessages(data.messages as ChatMessage[]);
    } catch {
      // Keep the last known thread; a transient read failure is not a lost message.
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void load();
    const timer = window.setInterval(() => void load(), 6000);
    return () => window.clearInterval(timer);
  }, [open, load]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages, open]);

  if (hidden) return null;

  const send = async () => {
    const body = draft.trim();
    if (!body || !profile) return;
    setBusy(true);
    setError("");
    try {
      await postJson("/api/chat", {
        visitorKey: visitorKey(),
        name: profile.name,
        email: profile.email,
        phone: profile.phone,
        body,
      });
      setLastSent(body);
      setDraft("");
      await load();
    } catch (err) {
      const apiError = err as ApiError;
      setError(apiError.message || "The message could not be sent.");
    } finally {
      setBusy(false);
    }
  };

  const saveProfile = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next: Profile = {
      name: String(data.get("name") ?? "").trim(),
      email: String(data.get("email") ?? "").trim(),
      phone: String(data.get("phone") ?? "").trim(),
    };
    if (!next.name || !next.email) return;
    try {
      window.localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
    } catch {
      // Chat still works for this session without persistence.
    }
    setProfile(next);
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Message James"
          title="Message James"
          className="fixed bottom-5 right-5 z-50 grid size-14 place-items-center rounded-full bg-forest text-ivory shadow-lg transition-colors hover:bg-forest-hover"
        >
          <MessageCircle className="size-5" strokeWidth={1.5} />
        </button>
      )}

      {open && (
        <section
          aria-label="Chat with James"
          className="fixed inset-x-3 bottom-3 z-50 flex max-h-[82dvh] flex-col border border-border bg-background shadow-2xl sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[380px]"
        >
          <header className="flex items-start justify-between gap-3 bg-forest px-5 py-4 text-ivory">
            <div>
              <p className="font-display text-lg leading-tight">Chat with James</p>
              <p className="label-caps mt-1 text-ivory/70">Arusha studio · replies personally</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close chat"
              className="grid size-11 place-items-center text-ivory/80 hover:text-ivory"
            >
              <X className="size-4" />
            </button>
          </header>

          {!profile ? (
            <form onSubmit={saveProfile} className="space-y-4 p-5">
              <p className="text-sm leading-relaxed text-foreground/80">
                Leave your details and a message. It reaches the studio dashboard
                straight away, and you can forward it to WhatsApp in one tap.
              </p>
              <div>
                <label htmlFor="chat-name" className="label-caps mb-1.5 block">Name</label>
                <input id="chat-name" name="name" required className={fieldClass} autoComplete="name" />
              </div>
              <div>
                <label htmlFor="chat-email" className="label-caps mb-1.5 block">Email</label>
                <input id="chat-email" name="email" type="email" required className={fieldClass} autoComplete="email" />
              </div>
              <div>
                <label htmlFor="chat-phone" className="label-caps mb-1.5 block">Phone / WhatsApp</label>
                <input id="chat-phone" name="phone" className={fieldClass} autoComplete="tel" placeholder="+255 …" />
              </div>
              <button type="submit" className="label-caps w-full bg-forest px-4 py-3 text-ivory transition-colors hover:bg-forest-hover">
                Start chatting
              </button>
            </form>
          ) : (
            <>
              <div ref={scroller} className="min-h-56 flex-1 space-y-3 overflow-y-auto px-4 py-4">
                {messages.length === 0 && (
                  <p className="border border-border bg-secondary/60 px-4 py-3 text-sm leading-relaxed text-muted-foreground">
                    Hello {profile.name.split(" ")[0]} — tell me what you are
                    looking for: a print, a shoot, or gear for a safari.
                  </p>
                )}
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={`max-w-[85%] px-3.5 py-2.5 text-sm leading-relaxed ${
                      message.sender === "customer"
                        ? "ml-auto bg-forest text-ivory"
                        : "mr-auto border border-border bg-secondary text-foreground"
                    }`}
                  >
                    {message.body}
                  </div>
                ))}
              </div>

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void send();
                }}
                className="border-t border-border p-3"
              >
                <div className="flex items-end gap-2">
                  <textarea
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        void send();
                      }
                    }}
                    rows={2}
                    maxLength={2000}
                    required
                    placeholder="Write a message…"
                    aria-label="Message"
                    className={`${fieldClass} h-auto resize-none py-2`}
                  />
                  <button
                    type="submit"
                    disabled={busy || !draft.trim()}
                    aria-label="Send message"
                    className="grid size-11 shrink-0 place-items-center bg-forest text-ivory transition-colors hover:bg-forest-hover disabled:opacity-40"
                  >
                    <Send className="size-4" strokeWidth={1.5} />
                  </button>
                </div>
                {error && (
                  <p className="mt-2 text-xs text-destructive">
                    {error}{" "}
                    {error.includes("Sign in") && (
                      <a className="underline" href={`/__qoder_auth/start?return_path=${encodeURIComponent(path)}`}>
                        Sign in
                      </a>
                    )}
                  </p>
                )}
                {lastSent && !error && (
                  <a
                    href={whatsappLink(profile, lastSent)}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-block text-xs underline underline-offset-4 text-muted-foreground hover:text-foreground"
                  >
                    Also send this to +255 747 534 320 on WhatsApp
                  </a>
                )}
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {profile.name} · {profile.email}
                  {profile.phone ? ` · ${profile.phone}` : ""}
                </p>
              </form>
            </>
          )}
        </section>
      )}
    </>
  );
}
