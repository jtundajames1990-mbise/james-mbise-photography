import { useEffect, useRef } from "react";
import { RouterProvider, useRouter, Link } from "@/lib/router";
import { CartProvider } from "@/lib/cart";
import { StoreCartProvider } from "@/lib/store-cart";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { CartSheet } from "@/components/site/CartSheet";
import { Toaster } from "@/components/ui/sonner";
import { Home } from "@/pages/Home";
import { Work } from "@/pages/Work";
import { Shop } from "@/pages/Shop";
import { Rentals } from "@/pages/Rentals";
import { Product } from "@/pages/Product";
import { About } from "@/pages/About";
import { Contact } from "@/pages/Contact";
import { Checkout } from "@/pages/Checkout";
import { OrderConfirmed } from "@/pages/OrderConfirmed";
import { Account } from "@/pages/Account";
import { Admin } from "@/pages/Admin";
import { Journal } from "@/pages/Journal";
import { JournalPostPage } from "@/pages/JournalPost";
import { Safaris } from "@/pages/Safaris";
import { SafariDetail } from "@/pages/SafariDetail";
import { InvoicePage } from "@/pages/Invoice";
import { StoreHome } from "@/pages/store/StoreHome";
import { StoreCollections } from "@/pages/store/StoreCollections";
import { StoreListing } from "@/pages/store/StoreListing";
import { StoreProductPage } from "@/pages/store/StoreProduct";
import { StoreCartPage } from "@/pages/store/StoreCart";
import { StoreCheckoutPage } from "@/pages/store/StoreCheckout";
import { StoreOrderConfirmationPage } from "@/pages/store/StoreOrderConfirmation";
import { StoreShippingReturns } from "@/pages/store/StoreShippingReturns";
import { ChatWidget } from "@/components/site/ChatWidget";
import { Licensing } from "@/pages/Licensing";
import { useImageGuard } from "@/lib/image-guard";
import { trackPageView, initFirebase } from "@/lib/firebase";
import { getWork } from "@/data/works";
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

function Routes() {
  const { path } = useRouter();
  const clean = path !== "/" ? path.replace(/\/+$/, "") : "/";
  const previousPath = useRef(clean);

  let page = <NotFound />;
  let title: string | null = "James Mbise — Wildlife Photography, Tanzania";

  if (clean === "/") {
    page = <Home />;
  } else if (clean === "/work") {
    page = <Work />;
    title = "Work — James Mbise";
  } else if (clean === "/shop") {
    page = <Shop />;
    title = "Prints — James Mbise";
  } else if (clean.startsWith("/shop/")) {
    const slug = clean.slice("/shop/".length);
    const work = getWork(slug);
    page = <Product slug={slug} />;
    title = work ? `${work.title} — Prints — James Mbise` : "Print not found — James Mbise";
  } else if (clean === "/journal") {
    page = <Journal />;
    title = "Field notes — James Mbise";
  } else if (clean.startsWith("/journal/")) {
    const slug = clean.slice("/journal/".length);
    page = <JournalPostPage slug={slug} />;
    title = "Field notes — James Mbise";
  } else if (clean === "/safaris") {
    page = <Safaris />;
    title = "Safari groups — James Mbise";
  } else if (clean.startsWith("/safaris/")) {
    const slug = clean.slice("/safaris/".length);
    page = <SafariDetail slug={slug} />;
    title = "Safari group — James Mbise";
  } else if (clean.startsWith("/invoice/")) {
    const number = decodeURIComponent(clean.slice("/invoice/".length));
    page = <InvoicePage number={number} />;
    title = `Invoice ${number} — James Mbise`;
  } else if (clean === "/rentals") {
    page = <Rentals />;
    title = "Rentals — James Mbise";
  } else if (clean === "/about") {
    page = <About />;
    title = "About — James Mbise";
  } else if (clean === "/contact") {
    page = <Contact />;
    title = "Contact — James Mbise";
  } else if (clean === "/licensing") {
    page = <Licensing />;
    title = "Image licensing — James Mbise";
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
    title = null;
  } else if (clean === "/safari-store/collections") {
    page = <StoreCollections />;
    title = null;
  } else if (clean.startsWith("/safari-store/category/")) {
    const category = clean.slice("/safari-store/category/".length);
    page = <StoreListing mode="category" category={category} />;
    title = null;
  } else if (clean.startsWith("/safari-store/product/")) {
    const slug = clean.slice("/safari-store/product/".length);
    page = <StoreProductPage slug={slug} />;
    title = null;
  } else if (clean === "/safari-store/search") {
    page = <StoreListing mode="search" />;
    title = null;
  } else if (clean === "/safari-store/cart") {
    page = <StoreCartPage />;
    title = null;
  } else if (clean === "/safari-store/checkout") {
    page = <StoreCheckoutPage />;
    title = null;
  } else if (clean === "/safari-store/order-confirmation") {
    page = <StoreOrderConfirmationPage />;
    title = null;
  } else if (clean === "/safari-store/shipping-returns") {
    page = <StoreShippingReturns />;
    title = null;
  }

  useEffect(() => {
    if (title) document.title = title;
  }, [title]);

  useEffect(() => {
    const timer = window.setTimeout(() => void initFirebase(), 600);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (previousPath.current === clean) return;
    previousPath.current = clean;
    if (clean === "/admin" || clean.startsWith("/invoice/")) return;
    const timer = window.setTimeout(() => void trackPageView(clean), 900);
    return () => window.clearTimeout(timer);
  }, [clean]);

  // Private or transactional routes should never be indexed.
  useEffect(() => {
    const noindex =
      clean === "/admin" ||
      clean === "/account" ||
      clean.startsWith("/invoice/") ||
      clean === "/checkout" ||
      clean === "/order/confirmation" ||
      clean === "/safari-store/cart" ||
      clean === "/safari-store/checkout" ||
      clean === "/safari-store/order-confirmation";
    let tag = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!tag) {
      tag = document.createElement("meta");
      tag.name = "robots";
      document.head.appendChild(tag);
    }
    tag.content = noindex
      ? "noindex, nofollow, noarchive, noimageindex"
      : "index, follow, max-image-preview:large, noai, noimageai";
  }, [clean]);

  return page;
}

export default function App() {
  useImageGuard();
  return (
    <RouterProvider>
      <CartProvider>
        <StoreCartProvider>
          <div className="flex min-h-dvh flex-col">
            <a
              href="#main-content"
              className="fixed left-4 top-4 z-[60] -translate-y-40 border border-forest bg-forest px-5 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-ivory transition-transform focus:translate-y-0"
            >
              Skip to content
            </a>
            <SiteHeader />
            <div id="main-content" tabIndex={-1} className="flex flex-1 flex-col outline-none">
              <Routes />
            </div>
            <SiteFooter />
            <CartSheet />
            <ChatWidget />
            <Toaster position="bottom-right" />
          </div>
        </StoreCartProvider>
      </CartProvider>
    </RouterProvider>
  );
}
