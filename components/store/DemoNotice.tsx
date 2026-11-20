import { Link } from "@/lib/router";

export function DemoNotice({
  catalogue,
  className = "",
}: {
  catalogue: "live" | "demo";
  className?: string;
}) {
  if (catalogue === "live") return null;
  return (
    <p className={`border-y border-border bg-champagne/15 px-4 py-2.5 text-center text-xs leading-relaxed text-muted-foreground ${className}`}>
      <span className="label-caps mr-2 text-forest">Preview catalogue</span>
      Demo products are marked as such while real inventory is prepared. Checkout runs in test
      mode — no payment is taken.{" "}
      <Link to="/safari-store/shipping-returns#payments" className="underline underline-offset-2">
        How it works
      </Link>
    </p>
  );
}
