import {
  Backpack,
  Coffee,
  Gift,
  GlassWater,
  Printer,
  Shirt,
  SwatchBook,
  type LucideIcon,
} from "lucide-react";

const icons: Record<string, LucideIcon> = {
  clothing: Shirt,
  gear: Backpack,
  prints: Printer,
  tshirts: Shirt,
  mugs: Coffee,
  bottles: GlassWater,
  gifts: Gift,
  batiki: SwatchBook,
};

export function CategoryIcon({ category, className = "" }: { category: string; className?: string }) {
  const Icon = icons[category] ?? Gift;
  return <Icon aria-hidden="true" className={className} strokeWidth={1.5} />;
}
