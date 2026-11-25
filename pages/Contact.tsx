import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { shell, btnPrimary, fieldClass } from "@/lib/styles";
import { ApiError, postJson } from "@/lib/api";
import { useRouter } from "@/lib/router";
import { getWork } from "@/data/works";

const topics = [
  "Print inquiry",
  "Assignment or commission",
  "Image licensing",
  "Camera rental",
  "Something else",
];

export function Contact() {
  const { search } = useRouter();
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [topic, setTopic] = useState(topics[0]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(search);
    const requestedTopic = params.get("topic");
    if (requestedTopic && topics.includes(requestedTopic)) setTopic(requestedTopic);
    const image = params.get("image");
    if (!image) return;
    const work = getWork(image);
    const title = work?.title ?? image;
    setTopic("Image licensing");
    setMessage(
      `I’d like to discuss licensing “${title}”${work ? ` (${work.slug})` : ""}.\n\nIntended use:\nMedia or platform:\nTerritory:\nDuration:`,
    );
  }, [search]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError("");
    try {
      await postJson("/api/contact", {
        name: String(data.get("name") ?? "").trim(),
        email: String(data.get("email") ?? "").trim(),
        phone: String(data.get("phone") ?? "").trim(),
        topic: String(data.get("topic") ?? topics[0]),
        message: String(data.get("message") ?? "").trim(),
        newsletter: data.get("newsletter") === "on",
      });
      form.reset();
      setSent(true);
    } catch (err) {
      setError((err as ApiError).message || "The message could not be sent.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className={`${shell} py-12 lg:py-20`}>
      <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
        <div>
          <p className="label-caps text-muted-foreground">Contact</p>
          <h1 className="font-display type-page mt-3">
            Say hello.
          </h1>
          <p className="mt-6 max-w-md text-base leading-relaxed text-foreground/80">
            For print orders, assignments, image licensing, or camera rental —
            write directly. Based in Arusha, Tanzania; the studio answers every
            message within two working days.
          </p>

          <dl className="mt-10 space-y-6 border-t border-border pt-8">
            <div>
              <dt className="label-caps text-muted-foreground">Email</dt>
              <dd className="mt-2">
                <a
                  href="mailto:hello@jamesmbise.photo"
                  className="font-display text-2xl underline-offset-4 hover:underline"
                >
                  hello@jamesmbise.photo
                </a>
              </dd>
            </div>
            <div>
              <dt className="label-caps text-muted-foreground">WhatsApp</dt>
              <dd className="mt-2">
                <a
                  href="https://wa.me/255747534320"
                  target="_blank"
                  rel="noreferrer"
                  className="font-display text-2xl underline-offset-4 hover:underline"
                >
                  +255 747 534 320
                </a>
              </dd>
            </div>
            <div>
              <dt className="label-caps text-muted-foreground">Studio</dt>
              <dd className="mt-2 text-sm leading-relaxed text-foreground/85">
                Arusha, Tanzania
                <br />
                Visits and gear pickup by appointment
              </dd>
            </div>
            <div>
              <dt className="label-caps text-muted-foreground">Elsewhere</dt>
              <dd className="mt-2 text-sm text-foreground/85">
                Instagram — @james.mbise
              </dd>
            </div>
          </dl>

          <p className="mt-10 max-w-md text-sm leading-relaxed text-muted-foreground">
            Looking for an order update? Include your order number (JM-…) and
            the print title, and the studio will trace it.
          </p>
        </div>

        <div className="border border-border p-6 sm:p-10">
          <p className="label-caps text-muted-foreground">Send a message</p>

          {sent ? (
            <div className="mt-6 border border-border bg-secondary/60 p-6">
              <p className="inline-flex items-center gap-2 label-caps text-foreground">
                <span className="grid size-6 place-items-center bg-foreground text-background">
                  <Check className="size-3.5" strokeWidth={2.5} />
                </span>
                Message received
              </p>
              <p className="mt-4 text-sm leading-relaxed text-foreground/80">
                Your message is saved in the studio dashboard. Replies come to
                the email address you left — usually within two working days. For
                anything urgent, call or message{" "}
                <a
                  href="https://wa.me/255747534320"
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-4"
                >
                  +255 747 534 320
                </a>
                .
              </p>
              <button
                type="button"
                onClick={() => setSent(false)}
                className={`${btnPrimary} mt-6`}
              >
                Send another message
              </button>
            </div>
          ) : (
            <form className="mt-6 space-y-5" onSubmit={handleSubmit}>
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="name" className="label-caps mb-2 block">
                    Name
                  </label>
                  <input
                    id="name"
                    name="name"
                    required
                    autoComplete="name"
                    className={fieldClass}
                    placeholder="Your name"
                  />
                </div>
                <div>
                  <label htmlFor="email" className="label-caps mb-2 block">
                    Email
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    className={fieldClass}
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="phone" className="label-caps mb-2 block">
                  Phone / WhatsApp
                </label>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  className={fieldClass}
                  placeholder="+255 747 534 320"
                />
              </div>

              <div>
                <label htmlFor="topic" className="label-caps mb-2 block">
                  Topic
                </label>
                <select
                  id="topic"
                  name="topic"
                  className={fieldClass}
                  value={topic}
                  onChange={(event) => setTopic(event.target.value)}
                >
                  {topics.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="message" className="label-caps mb-2 block">
                  Message
                </label>
                <textarea
                  id="message"
                  name="message"
                  required
                  rows={7}
                  maxLength={4000}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  className={`${fieldClass} h-auto resize-y py-3`}
                  placeholder="Tell me what you have in mind"
                />
              </div>

              <label className="flex items-start gap-3 text-xs leading-relaxed text-muted-foreground">
                <input type="checkbox" name="newsletter" className="mt-0.5 size-4 accent-foreground" />
                Send me occasional offers and new print releases.
              </label>

              {error && <p className="text-sm text-destructive">{error}</p>}

              <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
                {busy ? "Sending…" : "Send message"}
              </button>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Your message goes straight to the studio dashboard and its alert
                feed. Details are kept so James can reply.
              </p>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
