import { lazy, Suspense, useEffect, useRef } from "react";
import { RouterProvider, useRouter, Link } from "@/lib/router";
import { CartProvider } from "@/lib/cart";
import { StoreCartProvider } from "@/lib/store-cart";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { CartSheet } from "@/components/site/CartSheet";
import { Toaster } from "@/components/ui/sonner";
import { Home } from "@/pages/Home";
import { ChatWidget } from "@/components/site/ChatWidget";

const Work = lazy(() => import("@/pages/Work").then((module) => ({ default: module.Work })));
const Shop = lazy(() => import("@/pages/Shop").then((module) => ({ default: module.Shop })));
const Rentals = lazy(() => import("@/pages/Rentals").then((module) => ({ default: module.Rentals })));
const Product = lazy(() => import("@/pages/Product").then((module) => ({ default: module.Product })));
const About = lazy(() => import("@/pages/About").then((module) => ({ default: module.About })));
const Contact = lazy(() => import("@/pages/Contact").then((module) => ({ default: module.Contact })));
const Checkout = lazy(() => import("@/pages/Checkout").then((module) => ({ default: module.Checkout })));
const OrderConfirmed = lazy(() => import("@/pages/OrderConfirmed").then((module) => ({ default: module.OrderConfirmed })));
const Account = lazy(() => import("@/pages/Account").then((module) => ({ default: module.Account })));
const Admin = lazy(() => import("@/pages/Admin").then((module) => ({ default: module.Admin })));
const Journal = lazy(() => import("@/pages/Journal").then((module) => ({ default: module.Journal })));
const JournalPostPage = lazy(() => import("@/pages/JournalPost").then((module) => ({ default: module.JournalPostPage })));
const Safaris = lazy(() => import("@/pages/Safaris").then((module) => ({ default: module.Safaris })));
const SafariDetail = lazy(() => import("@/pages/SafariDetail").then((module) => ({ default: module.SafariDetail })));
const InvoicePage = lazy(() => import("@/pages/Invoice").then((module) => ({ default: module.InvoicePage })));
const InvoiceVerifyPage = lazy(() => import("@/pages/InvoiceVerify").then((module) => ({ default: module.InvoiceVerifyPage })));
const Licensing = lazy(() => import("@/pages/Licensing").then((module) => ({ default: module.Licensing })));
const StoreHome = lazy(() => import("@/pages/store/StoreHome").then((module) => ({ default: module.StoreHome })));
const StoreCollections = lazy(() => import("@/pages/store/StoreCollections").then((module) => ({ default: module.StoreCollections })));
const StoreListing = lazy(() => import("@/pages/store/StoreListing").then((module) => ({ default: module.StoreListing })));
const StoreProductPage = lazy(() => import("@/pages/store/StoreProduct").then((module) => ({ default: module.StoreProductPage })));
const StoreCartPage = lazy(() => import("@/pages/store/StoreCart").then((module) => ({ default: module.StoreCartPage })));
const StoreCheckoutPage = lazy(() => import("@/pages/store/StoreCheckout").then((module) => ({ default: module.StoreCheckoutPage })));
const StoreOrderConfirmationPage = lazy(() => import("@/pages/store/StoreOrderConfirmation").then((module) => ({ default: module.StoreOrderConfirmationPage })));
const StoreShippingReturns = lazy(() => import("@/pages/store/StoreShippingReturns").then((module) => ({ default: module.StoreShippingReturns })));
const OperatorDesk = lazy(() => import("@/pages/operator/OperatorDesk").then((module) => ({ default: module.OperatorDesk })));
const ProposalPage = lazy(() => import("@/pages/Proposal").then((module) => ({ default: module.ProposalPage })));
import { useImageGuard } from "@/lib/image-guard";
import { trackPageView, initFirebase } from "@/lib/firebase";
import { getWork } from "@/data/works";
import { photoPath } from "@/lib/site-url";
import { applyPageMeta } from "@/lib/meta";
import { btnPrimary, shell } from "@/lib/styles";

function NotFound() {
  return (
    <main className={`${shell} flex min-h-[50vh] flex-col items-start justify-center py-24`}>
      <p className="label-caps text-muted-foreground">404</p>
      <h1 className="font-display type-page mt-3">Nothing here.</h1>
      <p className="mt-4 max-w-md text-base text-muted-foreground">
        This page has wandered out of the frame.
      </p>
      <Link to="/" className={`${btnPrimary} mt-8`}>
        Return home
      </Link>
    </main>
  );
}

function PageLoader() {
  return (
    <main className={`${shell} flex min-h-[45vh] flex-col items-start justify-center py-20`} aria-busy="true">
      <p className="label-caps text-muted-foreground" role="status">Loading the field…</p>
      <div className="mt-5 h-px w-40 animate-pulse bg-champagne/60" />
    </main>
  );
}

function Routes() {
  const { path } = useRouter();
  const clean = path !== "/" ? path.replace(/\/+$/, "") : "/";
  const previousPath = useRef(clean);

  let page = <NotFound />;
  let title: string | null = "Page not found — James Mbise";
  let description: string | undefined;
  let image: string | null | undefined;
  let jsonLd: Record<string, unknown> | null = null;
  let indexable = false;
  let managesMeta = false;
  let canonical = clean;

  if (clean === "/") {
    page = <Home />;
    title = "James Mbise Photographer — Wildlife Photography, Tanzania";
    description =
      "Original wildlife photography from Tanzania, fine art prints made to order in Arusha, and photography experiences for those who want to explore Africa through the lens.";
    indexable = true;
  } else if (clean === "/work") {
    page = <Work />;
    title = "Work — James Mbise";
    description = "Explore original wildlife photography from Tanzania: elephants, big cats, birds and African landscapes by James Mbise.";
    indexable = true;
  } else if (clean === "/shop") {
    page = <Shop />;
    title = "Prints — James Mbise";
    description = "Collect signed, numbered fine-art wildlife prints by James Mbise, made to order in Arusha and shipped worldwide.";
    indexable = true;
  } else if (clean.startsWith("/shop/")) {
    const slug = clean.slice("/shop/".length);
    const work = getWork(slug);
    if (work) canonical = photoPath(work.slug);
    page = <Product slug={slug} />;
    title = work ? `${work.title} — Prints — James Mbise` : "Print not found — James Mbise";
    description = work ? `${work.blurb} Fine-art pigment print by James Mbise.` : undefined;
    image = work?.image ?? null;
    jsonLd = work
      ? {
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Product",
              name: `${work.title} — archival print`,
              description: work.blurb,
              image: [`${window.location.origin}${work.image}`],
              brand: { "@type": "Brand", name: "James Mbise" },
              category: "Fine art print",
              offers: {
                "@type": "AggregateOffer",
                priceCurrency: "USD",
                lowPrice: 120,
                highPrice: 460,
                availability: "https://schema.org/InStock",
                url: `${window.location.origin}/shop/${work.slug}`,
              },
            },
            {
              "@type": "ImageObject",
              name: work.title,
              description: work.blurb,
              contentUrl: `${window.location.origin}${work.image}`,
              creator: { "@type": "Person", name: "James Mbise" },
              creditText: "James Mbise",
              copyrightHolder: { "@type": "Person", name: "James Mbise" },
              copyrightNotice: `© ${work.year} James Mbise`,
              license: `${window.location.origin}/licensing`,
              acquireLicensePage: `${window.location.origin}/licensing`,
              contentLocation: { "@type": "Place", name: work.location },
              datePublished: String(work.year),
            },
          ],
        }
      : null;
    indexable = !!work;
  } else if (clean === "/journal") {
    page = <Journal />;
    title = "Field notes — James Mbise";
    description = "Field notes and stories from the Tanzanian bush, written and photographed by James Mbise.";
    indexable = true;
  } else if (clean.startsWith("/journal/")) {
    const slug = clean.slice("/journal/".length);
    page = <JournalPostPage slug={slug} />;
    managesMeta = true;
    indexable = true;
  } else if (clean === "/safaris") {
    page = <Safaris />;
    title = "Safari groups — James Mbise";
    description = "Small-group photographic safaris in Tanzania with James Mbise. View listed departures and request a place.";
    indexable = true;
  } else if (clean.startsWith("/safaris/")) {
    const slug = clean.slice("/safaris/".length);
    page = <SafariDetail slug={slug} />;
    managesMeta = true;
    indexable = true;
  } else if (clean.startsWith("/invoice/verify/")) {
    const token = decodeURIComponent(clean.slice("/invoice/verify/".length));
    page = <InvoiceVerifyPage token={token} />;
    title = "Verify invoice — James Mbise";
  } else if (clean.startsWith("/invoice/")) {
    const number = decodeURIComponent(clean.slice("/invoice/".length));
    page = <InvoicePage number={number} />;
    title = `Invoice ${number} — James Mbise`;
  } else if (clean === "/rentals") {
    page = <Rentals />;
    title = "Rentals — James Mbise";
    description = "Rent field-tested safari cameras, telephoto lenses and camera accessories from James Mbise in Arusha, Tanzania.";
    indexable = true;
  } else if (clean === "/about") {
    page = <About />;
    title = "About — James Mbise";
    description = "Meet Tanzanian wildlife photographer James Mbise and his patient, field-led approach to photography from Arusha.";
    indexable = true;
  } else if (clean === "/contact") {
    page = <Contact />;
    title = "Contact — James Mbise";
    description = "Contact James Mbise in Arusha about prints, assignments, image licensing, camera rental or a photographic safari.";
    indexable = true;
  } else if (clean === "/licensing") {
    page = <Licensing />;
    managesMeta = true;
    indexable = true;
  } else if (clean === "/checkout") {
    page = <Checkout />;
    title = "Checkout — James Mbise";
  } else if (clean === "/order/confirmation") {
    page = <OrderConfirmed />;
    title = "Order confirmed — James Mbise";
  } else if (clean === "/account") {
    page = <Account />;
    title = "Your account — James Mbise";
  } else if (clean === "/admin") {
    page = <Admin />;
    title = "Studio desk — James Mbise";
  } else if (clean === "/safari-store") {
    page = <StoreHome />;
    managesMeta = true;
    indexable = true;
  } else if (clean === "/safari-store/collections") {
    page = <StoreCollections />;
    managesMeta = true;
    indexable = true;
  } else if (clean.startsWith("/safari-store/category/")) {
    const category = clean.slice("/safari-store/category/".length);
    page = <StoreListing mode="category" category={category} />;
    managesMeta = true;
    indexable = true;
  } else if (clean.startsWith("/safari-store/product/")) {
    const slug = clean.slice("/safari-store/product/".length);
    page = <StoreProductPage slug={slug} />;
    managesMeta = true;
    indexable = true;
  } else if (clean === "/safari-store/search") {
    page = <StoreListing mode="search" />;
    managesMeta = true;
  } else if (clean === "/safari-store/cart") {
    page = <StoreCartPage />;
    managesMeta = true;
  } else if (clean === "/safari-store/checkout") {
    page = <StoreCheckoutPage />;
    managesMeta = true;
  } else if (clean === "/safari-store/order-confirmation") {
    page = <StoreOrderConfirmationPage />;
    managesMeta = true;
  } else if (clean === "/safari-store/shipping-returns") {
    page = <StoreShippingReturns />;
    managesMeta = true;
    indexable = true;
  } else if (clean === "/operator" || clean.startsWith("/operator/")) {
    page = <OperatorDesk />;
    title = "Operator desk — Things to do and safaris";
    description = "Build, price and issue private tour proposals from your own workspace.";
  } else if (clean.startsWith("/proposal/")) {
    const token = decodeURIComponent(clean.slice("/proposal/".length));
    page = <ProposalPage token={token} />;
    title = "Your travel proposal";
  }

  useEffect(() => {
    if (!managesMeta && title) applyPageMeta({ title, description, path: canonical, image, jsonLd });
  }, [title, description, canonical, image, managesMeta]);

  useEffect(() => {
    const timer = window.setTimeout(() => void initFirebase(), 600);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (previousPath.current === clean) return;
    previousPath.current = clean;
    if (clean === "/admin" || clean.startsWith("/invoice/") || clean.startsWith("/operator") || clean.startsWith("/proposal/")) return;
    const timer = window.setTimeout(() => void trackPageView(clean), 900);
    return () => window.clearTimeout(timer);
  }, [clean]);

  useEffect(() => {
    let tag = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!tag) {
      tag = document.createElement("meta");
      tag.name = "robots";
      document.head.appendChild(tag);
    }
    tag.content = indexable
      ? "index, follow, max-image-preview:large, noai, noimageai"
      : "noindex, nofollow, noarchive, noimageindex";
  }, [clean, indexable]);

  return <Suspense fallback={<PageLoader />}>{page}</Suspense>;
}

function AppFrame() {
  const { path } = useRouter();
  const standalone =
    path === "/operator" ||
    path.startsWith("/operator/") ||
    path.startsWith("/proposal/");

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main-content"
        className="fixed left-4 top-4 z-[60] inline-flex min-h-11 -translate-y-40 items-center border border-forest bg-forest px-5 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-ivory transition-transform focus:translate-y-0"
      >
        Skip to content
      </a>
      {standalone ? null : <SiteHeader />}
      <div id="main-content" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        <Routes />
      </div>
      {standalone ? null : <SiteFooter />}
      {standalone ? null : <CartSheet />}
      {standalone ? null : <ChatWidget />}
      <Toaster position="bottom-right" />
    </div>
  );
}

export default function App() {
  useImageGuard();
  return (
    <RouterProvider>
      <CartProvider>
        <StoreCartProvider>
          <AppFrame />
        </StoreCartProvider>
      </CartProvider>
    </RouterProvider>
  );
}
