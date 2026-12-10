type Tone = "light" | "dark";

type BrandMarkProps = {
  className?: string;
  tone?: Tone;
};

type BrandWordmarkProps = BrandMarkProps & {
  compact?: boolean;
  stacked?: boolean;
  tagline?: boolean;
  align?: "start" | "center";
  className?: string;
};

const MARK_VIEWBOX = "3.4 15.4 57.2 42.8";

const aperture = (() => {
  const cx = 31.5;
  const cy = 40;
  const r = 12.2;
  const inner = 7.1;
  const rot = 15;
  const vertices: string[] = [];
  let blades = "";
  for (let i = 0; i < 6; i += 1) {
    const a = ((rot + i * 60) * Math.PI) / 180;
    const b = ((rot + i * 60 + 42) * Math.PI) / 180;
    vertices.push(
      `${(cx + inner * Math.cos(a)).toFixed(2)} ${(cy + inner * Math.sin(a)).toFixed(2)}`,
    );
    blades += `M${(cx + inner * Math.cos(a)).toFixed(2)} ${(cy + inner * Math.sin(a)).toFixed(
      2,
    )}L${(cx + r * Math.cos(b)).toFixed(2)} ${(cy + r * Math.sin(b)).toFixed(2)}`;
  }
  return { hex: `M${vertices.join("L")}Z`, blades };
})();

export function BrandMark({ className = "h-9 w-auto", tone = "light" }: BrandMarkProps) {
  return (
    <svg
      viewBox={MARK_VIEWBOX}
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={`${tone === "dark" ? "text-charcoal" : "text-white"} ${className}`}
      style={{ color: "currentColor" }}
    >
      <rect
        x="4.5"
        y="23"
        width="55"
        height="34"
        rx="6.5"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <path
        d="M22.8 23l3.5-6.6h10.4l3.5 6.6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx="51" cy="28.2" r="1.45" fill="var(--brand-champagne)" />
      <circle
        cx="31.5"
        cy="40"
        r="12.2"
        stroke="var(--brand-champagne)"
        strokeWidth="1.75"
      />
      <path
        d={aperture.hex}
        stroke="var(--brand-champagne)"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path d={aperture.blades} stroke="var(--brand-champagne)" strokeWidth="1.25" strokeLinecap="round" />
    </svg>
  );
}

export function BrandWordmark({
  className = "",
  tone = "light",
  compact = false,
  stacked = false,
  tagline = false,
  align = "start",
}: BrandWordmarkProps) {
  const ink = tone === "dark" ? "text-charcoal" : "text-white";
  const alignClass = align === "center" ? "items-center text-center" : "items-start";
  const caps = (
    <span
      aria-hidden
      className={`block whitespace-nowrap font-sans font-medium uppercase leading-none opacity-80 ${
        compact ? "text-[6px] sm:text-[6.5px] lg:text-[7.5px]" : "text-[8px]"
      }`}
      style={{
        letterSpacing: "0.42em",
        marginRight: align === "center" ? "-0.42em" : undefined,
      }}
    >
      PHOTOGRAPHER
    </span>
  );
  const name = (
    <span
      aria-hidden
      className={`font-signature block whitespace-nowrap leading-[0.8] ${
        compact
          ? "text-[22px] sm:text-[24px] lg:text-[28px]"
          : stacked
            ? "text-[32px] sm:text-[36px]"
            : "text-[32px]"
      }`}
    >
      James Mbise
    </span>
  );

  if (stacked) {
    return (
      <span
        role="img"
        aria-label="James Mbise Photographer"
        className={`inline-flex flex-col ${alignClass} gap-3 ${ink} ${className}`}
      >
        <BrandMark tone={tone} className="h-11 w-auto" />
        <span className={`flex flex-col ${align === "center" ? "items-center" : "items-start"} gap-1.5`}>
          {name}
          {caps}
        </span>
        {tagline && (
          <span
            aria-hidden
            className="whitespace-nowrap font-sans text-[7px] font-medium uppercase leading-none text-champagne"
            style={{ letterSpacing: "0.3em" }}
          >
            CAPTURE
            <span className="mx-[0.55em] font-normal">•</span>
            EXPLORE
            <span className="mx-[0.55em] font-normal">•</span>
            INSPIRE
          </span>
        )}
      </span>
    );
  }

  return (
    <span
      role="img"
      aria-label="James Mbise Photographer"
      className={`inline-flex min-w-0 items-center gap-2 sm:gap-2.5 lg:gap-3 ${ink} ${className}`}
    >
      <BrandMark
        tone={tone}
        className={`shrink-0 ${compact ? "h-7 sm:h-8 lg:h-9" : "h-10"}`}
      />
      <span className="flex min-w-0 flex-col items-start gap-1">
        {name}
        {caps}
      </span>
    </span>
  );
}
