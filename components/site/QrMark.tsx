import { cn } from "@/lib/utils";
import type { QrSymbol } from "@/lib/qr";

// ISO/IEC 18004 requires a quiet zone of four light modules; the viewBox is
// outset instead of the path offset so the plate keeps a square aspect.
const QUIET_ZONE = 4;
// Kept near-black on pure white: decorative ink on a dark panel scans poorly.
const DARK = "#171A18";
const LIGHT = "#FFFFFF";

export function QrMark({
  symbol,
  label,
  className,
}: {
  symbol: QrSymbol;
  label: string;
  className?: string;
}) {
  const { size, path } = symbol;
  return (
    <svg
      viewBox={`${-QUIET_ZONE} ${-QUIET_ZONE} ${size + QUIET_ZONE * 2} ${size + QUIET_ZONE * 2}`}
      role="img"
      aria-label={label}
      // Module edges must stay hard or a phone camera reads grey as data.
      shapeRendering="crispEdges"
      className={cn("block h-full w-full", className)}
      xmlns="http://www.w3.org/2000/svg"
    >
      <title>{label}</title>
      <rect x={-QUIET_ZONE} y={-QUIET_ZONE} width={size + QUIET_ZONE * 2} height={size + QUIET_ZONE * 2} fill={LIGHT} />
      <path d={path} fill={DARK} stroke="none" />
    </svg>
  );
}
