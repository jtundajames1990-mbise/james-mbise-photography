type Tone = "light" | "dark";

type BrandMarkProps = {
  className?: string;
  tone?: Tone;
};

type BrandWordmarkProps = BrandMarkProps & {
  compact?: boolean;
};

export function BrandMark({ className = "", tone = "light" }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
      style={{ color: tone === "dark" ? "var(--brand-charcoal)" : "var(--brand-ivory)" }}
    >
      <path
        d="M32 4a28 28 0 1 1-24.25 42"
        stroke="var(--brand-champagne)"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M25 45V15l9 12 9-12v30M25 15v30c0 7-8 8-10 2"
        stroke="currentColor"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function BrandWordmark({
  className = "",
  compact = false,
  tone = "light",
}: BrandWordmarkProps) {
  return (
    <span
      role="img"
      aria-label="James Mbise Photographer"
      className={`inline-flex min-w-0 items-center gap-2.5 ${
        tone === "dark" ? "text-charcoal" : "text-ivory"
      } ${className}`}
    >
      <BrandMark
        tone={tone}
        className={compact ? "size-7 shrink-0 sm:size-8" : "size-9 shrink-0"}
      />
      <span className="flex min-w-0 flex-col">
        <span
          className={`font-display whitespace-nowrap font-semibold leading-none ${
            compact
              ? "text-[15px] sm:text-[17px] lg:text-[20px]"
              : "text-xl sm:text-2xl"
          }`}
          style={{ letterSpacing: "0.14em" }}
        >
          JAMES MBISE
        </span>
        <span
          className={`mt-1 whitespace-nowrap font-sans font-medium leading-none tracking-[0.38em] ${
            tone === "dark" ? "text-charcoal/70" : "text-ivory/65"
          } ${compact ? "text-[6.5px] sm:text-[7px] lg:text-[8px]" : "text-[8px]"}`}
        >
          PHOTOGRAPHER
        </span>
      </span>
    </span>
  );
}
