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
    <p className={`border-y border-store-gold/40 bg-store-sand/25 px-4 py-2.5 text-center text-xs leading-relaxed text-store-charcoal dark:text-store-sand ${className}`}>
      <span className="label-caps mr-2 text-store-gold">Preview catalogue</span>
      Demo products are marked as such while real inventory is prepared. Checkout runs in test
      mode — no payment is taken.{" "}
      <Link to="/safari-store/shipping-returns#payments" className="underline underline-offset-2">
        How it works
      </Link>
    </p>
  );
}
