import { useMemo, useState } from "react";
import { ArrowLeft, Check, Minus, Plus, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Link } from "@/lib/router";
import { useCart } from "@/lib/cart";
import {
  frames,
  getFrame,
  getWork,
  money,
  sizes,
  unitPrice,
  works,
  type FrameKey,
  type SizeKey,
} from "@/data/works";
import { WorkCard } from "@/components/site/WorkCard";
import { QrPanel } from "@/components/site/QrPanel";
import { photoUrl } from "@/lib/site-url";
import { imageSources } from "@/lib/images";
import { btnPrimary, shell } from "@/lib/styles";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export function Product({ slug }: { slug: string }) {
  const work = getWork(slug);
  const { add } = useCart();
  const [size, setSize] = useState<SizeKey>("M");
  const [frame, setFrame] = useState<FrameKey>("none");
  const [qty, setQty] = useState(1);

  const related = useMemo(
    () => works.filter((item) => item.slug !== slug).slice(0, 3),
    [slug],
  );

  if (!work) {
    return (
      <main className={`${shell} py-24`}>
        <h1 className="font-display type-page">Print not found</h1>
        <p className="mt-4 text-muted-foreground">
          That photograph may have left the collection.
        </p>
        <Link to="/shop" className={`${btnPrimary} mt-8`}>
          Back to the print room
        </Link>
      </main>
    );
  }

  const price = unitPrice(size, frame);

  const handleAdd = () => {
    add(work.slug, size, frame, qty);
    toast("Added to your bag", {
      description: `${work.title} — ${getSizeLabel()} · ${getFrame(frame).label}`,
    });
  };

  const share = async () => {
    const url = `${window.location.origin}/shop/${work.slug}`;
    const payload = {
      title: `${work.title} — James Mbise`,
      text: `${work.title}, ${work.year} — ${work.location}. Archival print from the collection.`,
      url,
    };
    try {
      if (navigator.share) {
        await navigator.share(payload);
        return;
      }
      await navigator.clipboard.writeText(url);
      toast("Link copied", { description: "Paste it wherever you like." });
    } catch {
      toast("Could not share", { description: url });
    }
  };

  const getSizeLabel = () => sizes.find((item) => item.key === size)!.dimensions;

  return (
    <main className={`${shell} py-8 lg:py-14`}>
      <nav className="flex items-center gap-2 label-caps text-muted-foreground" aria-label="Breadcrumb">
        <Link to="/shop" className="inline-flex items-center gap-1.5 hover:text-foreground">
          <ArrowLeft className="size-3.5" /> Prints
        </Link>
        <span aria-hidden>/</span>
        <span className="text-foreground">{work.title}</span>
      </nav>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <div className="img-zoom overflow-hidden bg-secondary">
            <img
              src={work.image}
              {...imageSources(work.image, "(max-width: 1023px) 100vw, 55vw")}
              alt={`${work.title} — ${work.location}, ${work.year}`}
              decoding="async"
              className={`w-full object-cover ${
                work.orientation === "portrait" ? "aspect-[3/4]" : "aspect-[3/2]"
              }`}
              fetchPriority="high"
            />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {work.title}, {work.year} — {work.location}. Archival pigment print.{" "}
            {frame === "none" ? "Frame not included." : `${getFrame(frame).label} frame included.`}{" "}
            © James Mbise — this preview may not be reproduced,
            redistributed or used for AI training.{" "}
            <Link to="/licensing" className="underline underline-offset-4 hover:text-foreground">
              Licensing
            </Link>
          </p>
        </div>

        <div>
          <p className="label-caps text-muted-foreground">
            {work.category} — {work.year}
          </p>
          <h1 className="font-display type-page mt-3">{work.title}</h1>
          <p className="label-caps mt-2 text-muted-foreground">{work.location}</p>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-foreground/80">
            {work.blurb}
          </p>

          <div className="mt-8 border-t border-border pt-6">
            <div className="flex items-baseline justify-between">
              <p className="label-caps">Size</p>
              <p className="text-lg tabular-nums">{money(price)}</p>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Print size">
              {sizes.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  role="radio"
                  aria-checked={size === option.key}
                  onClick={() => setSize(option.key)}
                  className={`border px-3 py-3 text-left transition-colors ${
                    size === option.key
                      ? "border-forest bg-forest text-ivory"
                      : "border-border hover:border-ivory/50"
                  }`}
                >
                  <span className="label-caps block">{option.label}</span>
                  <span className="mt-1 block text-xs opacity-75">{option.dimensions}</span>
                  <span className="mt-1 block text-sm tabular-nums">{money(option.price)}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 border-t border-border pt-6">
            <p className="label-caps">Framing</p>
            <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Framing">
              {frames.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  role="radio"
                  aria-checked={frame === option.key}
                  onClick={() => setFrame(option.key)}
                  className={`border px-3 py-3 text-left transition-colors ${
                    frame === option.key
                      ? "border-forest bg-forest text-ivory"
                      : "border-border hover:border-ivory/50"
                  }`}
                >
                  <span className="text-sm">{option.label}</span>
                  <span className="mt-1 block text-xs opacity-75">
                    {option.price === 0 ? "Included" : `+ ${money(option.price)}`}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 flex items-stretch gap-3">
            <div className="flex items-center border border-border">
              <button
                type="button"
                className="grid h-12 w-11 place-items-center hover:bg-ivory/5"
                aria-label="Decrease quantity"
                onClick={() => setQty((value) => Math.max(1, value - 1))}
              >
                <Minus className="size-4" />
              </button>
              <span className="w-10 text-center text-base tabular-nums">{qty}</span>
              <button
                type="button"
                className="grid h-12 w-11 place-items-center hover:bg-ivory/5"
                aria-label="Increase quantity"
                onClick={() => setQty((value) => Math.min(9, value + 1))}
              >
                <Plus className="size-4" />
              </button>
            </div>
            <button type="button" onClick={handleAdd} className={`${btnPrimary} flex-1`}>
              Add to bag — {money(price * qty)}
            </button>
          </div>

          <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <Check className="size-3.5" /> Edition of 25 + 2 AP · Signed and numbered
          </p>
          <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
            <Check className="size-3.5" /> Ships worldwide in 5–7 days
          </p>
          <button
            type="button"
            onClick={() => void share()}
            className="label-caps mt-4 inline-flex items-center gap-2 text-muted-foreground hover:text-foreground"
          >
            <Share2 className="size-3.5" /> Share this photograph
          </button>

          <QrPanel
            url={photoUrl(work.slug)}
            title={work.title}
            heading="Scan to explore"
            instruction="Scan to explore this photograph — the full story, edition details and every print option."
            className="mt-8"
          />

          <Accordion type="single" collapsible className="mt-8 border-t border-border">
            <AccordionItem value="details" className="border-b border-border">
              <AccordionTrigger className="label-caps py-4 hover:no-underline">
                Print details
              </AccordionTrigger>
              <AccordionContent className="pb-4 text-sm leading-relaxed text-foreground/80">
                Archival pigment print on Hahnemühle Photo Rag 308 gsm, a
                matte cotton paper with a subtle texture. Printed with a warm
                neutral tone on a calibrated Epson SureColor P9000. Each print
                carries a 2 cm white border for handling and framing.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="edition" className="border-b border-border">
              <AccordionTrigger className="label-caps py-4 hover:no-underline">
                Edition &amp; certificate
              </AccordionTrigger>
              <AccordionContent className="pb-4 text-sm leading-relaxed text-foreground/80">
                Every size is limited to an edition of 25 prints plus 2 artist
                proofs. Your print is signed on the verso and numbered, and
                arrives with a certificate of authenticity naming the work,
                edition number, and year of printing.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="shipping" className="border-b border-border">
              <AccordionTrigger className="label-caps py-4 hover:no-underline">
                Shipping &amp; returns
              </AccordionTrigger>
              <AccordionContent className="pb-4 text-sm leading-relaxed text-foreground/80">
                Prints are made to order and ship within 5–7 working days in
                rigid archival packaging. Shipping is complimentary on orders
                over {money(300)}; otherwise a flat {money(18)} worldwide.
                Because each print is made for you, returns are accepted within
                14 days of delivery if the print arrives damaged — send a
                photograph and a replacement is on its way.
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      </div>

      <section className="mt-20 border-t border-border pt-10">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display type-section">More from the collection</h2>
          <Link to="/shop" className="label-caps hidden border-b border-foreground pb-1 sm:inline">
            All prints
          </Link>
        </div>
        <div className="mt-8 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {related.map((item) => (
            <WorkCard key={item.slug} work={item} showPrice uniform />
          ))}
        </div>
      </section>
    </main>
  );
}
