import { useEffect, useState, type FormEvent } from "react";
import { Link } from "@/lib/router";
import { getShipping, sendStoreInquiry } from "@/lib/store-client";
import { usePageMeta } from "@/lib/meta";
import { fieldClass, shell } from "@/lib/styles";
import { tzs, type StoreZone } from "@/data/store";
import { StoreLayout } from "@/components/store/StoreLayout";

export function StoreShippingReturns() {
  const [zones, setZones] = useState<StoreZone[]>([]);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [topic, setTopic] = useState("shipping");
  const [message, setMessage] = useState("");
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "done" | "error">("idle");
  const [formError, setFormError] = useState("");

  usePageMeta({
    title: "Shipping & returns — Safari Store — James Mbise",
    description:
      "How Safari Store orders ship in Tanzania and internationally, how payments work while in test mode, and the returns policy.",
    path: "/safari-store/shipping-returns",
  });

  useEffect(() => {
    let alive = true;
    getShipping()
      .then((data) => alive && setZones(data.zones))
      .catch((cause: Error) => alive && setError(cause.message));
    return () => {
      alive = false;
    };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setStatus("saving");
    setFormError("");
    try {
      await sendStoreInquiry({ name, email, phone, topic, message, consent });
      setStatus("done");
    } catch (cause) {
      setStatus("error");
      setFormError(cause instanceof Error ? cause.message : "Please try again.");
    }
  }

  return (
    <StoreLayout>
      <div className={`${shell} grid gap-12 py-12 lg:grid-cols-[1.4fr_1fr] lg:gap-20 lg:py-16`}>
        <div>
          <p className="label-caps text-muted-foreground">Safari Store</p>
          <h1 className="font-display type-page mt-3">Shipping, payment &amp; returns</h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-foreground/80">
            Clear terms, kept short. Fees are shown at checkout before an order is placed;
            estimates are estimates, and the studio confirms timing with you.
          </p>

          <nav aria-label="On this page" className="mt-8 flex flex-wrap gap-2">
            {[
              ["#shipping", "Shipping"],
              ["#payments", "Payment"],
              ["#returns", "Returns"],
              ["#privacy", "Privacy"],
              ["#help", "Help"],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="label-caps border border-border px-3 py-1.5 hover:border-foreground"
              >
                {label}
              </a>
            ))}
          </nav>

          <section id="shipping" className="mt-12 scroll-mt-32">
            <h2 className="font-display type-section">Shipping</h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-foreground/80">
              Orders are dispatched from Arusha. Kenyan, Ugandan and international
              destinations appear at checkout only when a zone has been configured for them.
              If your country is missing, write to the studio and we will look into it.
            </p>
            {error && <p className="mt-4 text-sm text-muted-foreground">Zones could not load: {error}</p>}
            <div className="mt-6 overflow-hidden border border-border">
              <table className="w-full text-left text-sm">
                <thead className="bg-secondary/60">
                  <tr>
                    <th className="label-caps px-4 py-3 font-normal">Zone</th>
                    <th className="label-caps px-4 py-3 font-normal">Covers</th>
                    <th className="label-caps px-4 py-3 text-right font-normal">Fee</th>
                    <th className="label-caps px-4 py-3 font-normal">Estimate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {zones.map((zone) => (
                    <tr key={zone.id} className="align-top">
                      <td className="px-4 py-4">{zone.name}</td>
                      <td className="px-4 py-4 text-muted-foreground">{zone.countries.join(", ")}</td>
                      <td className="px-4 py-4 text-right tabular-nums">
                        {tzs(zone.fee)}
                        {zone.freeOver !== null && (
                          <span className="block text-xs text-muted-foreground">
                            free over {tzs(zone.freeOver)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-4 text-muted-foreground">{zone.estimate}</td>
                    </tr>
                  ))}
                  {zones.length === 0 && !error && (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-muted-foreground">Loading zones…</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Delivery windows are estimates, not guarantees. Customs duties on international
              orders are the customer&rsquo;s responsibility where they apply.
            </p>
          </section>

          <section id="payments" className="mt-14 scroll-mt-32">
            <h2 className="font-display type-section">Payment</h2>
            <div className="mt-4 max-w-xl space-y-3 text-sm leading-relaxed text-foreground/80">
              <p className="border border-store-gold/40 bg-store-sand/20 px-4 py-3">
                <strong className="font-medium">Currently in test mode.</strong> No mobile-money or
                card provider is connected yet, so no payment is collected online. Orders are saved
                as <em>awaiting payment</em> and James confirms the payment channel with you
                (M-Pesa, Mixx by Yas, Airtel Money, card or bank transfer) before dispatch.
              </p>
              <p>
                When a provider is connected, payment status will be verified on the store server
                with the provider&rsquo;s own confirmation — never from a browser message. Stock is
                only allocated once payment is confirmed, and released again if an order is
                cancelled or refunded.
              </p>
              <p>
                All prices are in Tanzanian shillings (TZS). USD pricing via live conversion is not
                enabled; we will not quote a manufactured exchange rate.
              </p>
            </div>
          </section>

          <section id="returns" className="mt-14 scroll-mt-32">
            <h2 className="font-display type-section">Returns</h2>
            <div className="mt-4 max-w-xl space-y-3 text-sm leading-relaxed text-foreground/80">
              <p>
                Unworn clothing and unused goods can be returned within 14 days of delivery. Items
                must be in original condition with tags attached. Write to the studio first at{" "}
                <a href="mailto:hello@jamesmbise.photo" className="underline underline-offset-2">
                  hello@jamesmbise.photo
                </a>{" "}
                so we can arrange the return.
              </p>
              <p>
                If a piece arrives damaged or is not what you ordered, the studio covers return
                shipping. For change-of-mind returns within Tanzania, return shipping is paid by
                the customer. Refunds are issued to the original payment channel once the return is
                received and checked.
              </p>
              <p>
                Because every photography piece is made to order, personalised or printed-on-demand
                goods can only be returned if faulty. This is stated on the product page where it
                applies.
              </p>
            </div>
          </section>

          <section id="privacy" className="mt-14 scroll-mt-32">
            <h2 className="font-display type-section">Privacy</h2>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-foreground/80">
              The store keeps the name, email, phone and delivery address you provide in order to
              fulfil your order and answer your questions. Newsletter signup is optional and
              explicit; you can ask to be removed at any time by writing to the studio. Order and
              inquiry records are visible only to James and authorised studio staff.
            </p>
          </section>

          <section id="help" className="mt-14 scroll-mt-32">
            <h2 className="font-display type-section">Still need help?</h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-foreground/80">
              Use the form here, write to{" "}
              <a href="mailto:hello@jamesmbise.photo" className="underline underline-offset-2">
                hello@jamesmbise.photo
              </a>
              , or see the{" "}
              <Link to="/contact" className="underline underline-offset-2">studio contact page</Link>.
            </p>
          </section>
        </div>

        <aside className="lg:sticky lg:top-32 lg:self-start">
          <div className="border border-border p-6">
            <p className="label-caps border-b border-border pb-3">Ask the studio</p>
            {status === "done" ? (
              <div className="pt-4">
                <p className="font-display text-xl">Message received.</p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Thank you — the studio will reply to {email} as soon as possible.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setStatus("idle");
                    setMessage("");
                    setConsent(false);
                  }}
                  className="label-caps mt-5 border-b border-foreground pb-1"
                >
                  Send another
                </button>
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-4 pt-4">
                <label className="block">
                  <span className="label-caps text-muted-foreground">Name</span>
                  <input
                    required
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    className={`${fieldClass} mt-2`}
                  />
                </label>
                <label className="block">
                  <span className="label-caps text-muted-foreground">Email</span>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={`${fieldClass} mt-2`}
                  />
                </label>
                <label className="block">
                  <span className="label-caps text-muted-foreground">Phone (optional)</span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    className={`${fieldClass} mt-2`}
                  />
                </label>
                <label className="block">
                  <span className="label-caps text-muted-foreground">Topic</span>
                  <select
                    value={topic}
                    onChange={(event) => setTopic(event.target.value)}
                    className={`${fieldClass} mt-2`}
                  >
                    <option value="shipping">Shipping</option>
                    <option value="returns">Returns</option>
                    <option value="payment">Payment</option>
                    <option value="sizing">Sizing or product question</option>
                    <option value="other">Something else</option>
                  </select>
                </label>
                <label className="block">
                  <span className="label-caps text-muted-foreground">Message</span>
                  <textarea
                    required
                    rows={5}
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    className="mt-2 w-full border border-border bg-transparent px-4 py-3 text-base focus:border-foreground focus:outline-none"
                  />
                </label>
                <label className="flex items-start gap-3 text-xs leading-relaxed text-muted-foreground">
                  <input
                    type="checkbox"
                    required
                    checked={consent}
                    onChange={(event) => setConsent(event.target.checked)}
                    className="mt-0.5 size-4 accent-store-gold"
                  />
                  <span>I agree that the studio may reply to this email address about my question.</span>
                </label>
                <button
                  type="submit"
                  disabled={status === "saving"}
                  className="inline-flex h-12 w-full items-center justify-center border border-forest bg-forest label-caps text-ivory transition-colors hover:border-forest-hover hover:bg-forest-hover disabled:opacity-40"
                >
                  {status === "saving" ? "Sending…" : "Send message"}
                </button>
                {formError && <p role="alert" className="text-xs text-destructive">{formError}</p>}
              </form>
            )}
          </div>
        </aside>
      </div>
    </StoreLayout>
  );
}
