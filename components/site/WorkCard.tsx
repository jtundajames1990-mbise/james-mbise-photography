import { ArrowUpRight } from "lucide-react";
import { Link } from "@/lib/router";
import { money, type Work } from "@/data/works";
import { imageSources } from "@/lib/images";

type Props = {
  work: Work;
  variant?: "link" | "lightbox";
  onOpen?: () => void;
  showPrice?: boolean;
  priority?: boolean;
  uniform?: boolean;
  tone?: "dark" | "light";
  className?: string;
};

export function WorkCard({
  work,
  variant = "link",
  onOpen,
  showPrice = false,
  priority = false,
  uniform = false,
  tone = "dark",
  className = "",
}: Props) {
  const aspect = uniform
    ? "aspect-[3/2]"
    : work.orientation === "portrait"
      ? "aspect-[3/4]"
      : "aspect-[3/2]";

  const sources = imageSources(work.image, "(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw");

  const body = (
    <>
      <div className={`img-zoom relative overflow-hidden ${tone === "light" ? "bg-charcoal/5" : "bg-secondary"} ${aspect}`}>
        <img
          src={work.image}
          {...sources}
          alt={`${work.title} — ${work.location}, ${work.year}`}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={priority ? "high" : "auto"}
          className="h-full w-full object-cover"
        />
        <div className={`pointer-events-none absolute inset-0 ${tone === "light" ? "bg-charcoal/0 group-hover:bg-charcoal/10" : "bg-deep/0 group-hover:bg-deep/15"}`} />
        {variant === "link" && (
          <span className={`pointer-events-none absolute right-4 top-4 grid size-9 place-items-center opacity-0 transition-opacity duration-300 group-hover:opacity-100 ${tone === "light" ? "bg-ivory/95 text-charcoal" : "bg-background/90"}`}>
            <ArrowUpRight className="size-4" strokeWidth={1.5} />
          </span>
        )}
      </div>
      <div className="mt-4 flex items-start justify-between gap-4">
        <div>
          <h3 className="font-display type-card">
            {work.title}
          </h3>
          <p className={`label-caps mt-1.5 ${tone === "light" ? "text-charcoal/60" : "text-muted-foreground"}`}>
            {work.location} — {work.year}
          </p>
        </div>
        {showPrice && (
          <p className={`label-caps whitespace-nowrap pt-1 ${tone === "light" ? "text-charcoal/60" : "text-muted-foreground"}`}>
            From {money(120)}
          </p>
        )}
      </div>
    </>
  );

  if (variant === "lightbox") {
    return (
      <button
        type="button"
        onClick={onOpen}
        className={`group block w-full text-left ${className}`}
        aria-label={`View ${work.title}`}
      >
        {body}
      </button>
    );
  }

  return (
    <Link to={`/shop/${work.slug}`} className={`group block ${className}`}>
      {body}
    </Link>
  );
}
