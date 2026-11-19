import { Link } from "@/lib/router";
import { usePageMeta } from "@/lib/meta";
import { shell } from "@/lib/styles";

const permitted = [
  "Viewing the photographs on this website in a browser, and sharing links to these pages.",
  "Printing a purchased edition for personal display — the print licence accompanies the certificate and does not transfer copyright.",
];

const prohibited = [
  "Downloading, copying, reproducing, redistributing or reselling any photograph from this site.",
  "Using any photograph as a dataset, training input or reference set for artificial-intelligence or machine-learning systems, including image generators.",
  "Removing or cropping out watermarks, copyright notices or embedded metadata.",
  "Commercial use of any kind — advertising, merchandise, editorial placement or publication — without a written licence.",
  "Bulk or automated collection of images from this site.",
];

export function Licensing() {
  usePageMeta({
    title: "Image licensing & copyright — James Mbise",
    description:
      "Licensing and permitted use for James Mbise's wildlife photography. All photographs are protected by copyright; no reproduction, redistribution or AI training without written permission.",
    path: "/licensing",
  });

  return (
    <main className={`${shell} py-12 lg:py-20`}>
      <header className="max-w-3xl">
        <p className="label-caps text-muted-foreground">Copyright & licensing</p>
        <h1 className="font-display type-page mt-3">Using these photographs</h1>
        <p className="editorial-body mt-6 text-base leading-relaxed text-foreground/80">
          Every photograph on this website is an original work by James Mbise and is
          protected by copyright. The images published here are watermarked, reduced
          in size and carry copyright metadata; the full-resolution masters are never
          published. Purchasing a print licenses that print — it does not transfer
          copyright or grant reproduction rights.
        </p>
      </header>

      <div className="mt-12 grid gap-10 border-t border-border pt-10 md:grid-cols-2 lg:gap-16">
        <section>
          <h2 className="font-display type-section">Permitted</h2>
          <ul className="mt-5 space-y-3 text-base leading-relaxed text-foreground/80">
            {permitted.map((item) => (
              <li key={item} className="flex gap-3">
                <span aria-hidden className="mt-2.5 size-1 shrink-0 bg-champagne" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="font-display type-section">Not permitted</h2>
          <ul className="mt-5 space-y-3 text-base leading-relaxed text-foreground/80">
            {prohibited.map((item) => (
              <li key={item} className="flex gap-3">
                <span aria-hidden className="mt-2.5 size-1 shrink-0 bg-forest" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mt-12 border-t border-border pt-10">
        <h2 className="font-display type-section">Licensing enquiries</h2>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-foreground/80">
          Editorial, advertising, book, conservation and fine-art licensing is available
          for most of the collection, with rights and fees agreed in writing before use.
          Tell the studio which photograph, where it will appear, the territory, the
          duration and the print or digital run.
        </p>
        <div className="mt-6 flex flex-wrap gap-4">
          <a
            href="mailto:hello@jamesmbise.photo?subject=Image%20licensing%20enquiry"
            className="inline-flex h-12 items-center border border-forest bg-forest px-7 label-caps text-ivory transition-colors hover:bg-forest-hover"
          >
            Request a licence
          </a>
          <Link
            to="/contact"
            className="inline-flex h-12 items-center border border-line px-7 label-caps transition-colors hover:border-ivory/70"
          >
            Contact the studio
          </Link>
        </div>
      </div>

      <div className="mt-12 border-t border-border pt-8 text-sm leading-relaxed text-muted-foreground">
        <p>
          Alleged infringement, unauthorised use or AI-training dataset inclusion can be
          reported to{" "}
          <a
            href="mailto:hello@jamesmbise.photo?subject=Copyright%20notice"
            className="underline underline-offset-4 hover:text-foreground"
          >
            hello@jamesmbise.photo
          </a>
          . The studio keeps limited security logs — request timestamps, route, browser
          description and a one-way hash of the network address — for abuse prevention.
          Raw visitor addresses are not stored.
        </p>
      </div>
    </main>
  );
}
