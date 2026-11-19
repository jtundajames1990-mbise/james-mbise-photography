import { works, money } from "@/data/works";
import { WorkCard } from "@/components/site/WorkCard";
import { Link } from "@/lib/router";
import { shell } from "@/lib/styles";

export function Shop() {
  return (
    <main className={`${shell} py-12 lg:py-20`}>
      <header className="max-w-3xl">
        <p className="label-caps text-muted-foreground">The print room</p>
        <h1 className="font-display type-page mt-3">Prints</h1>
        <p className="mt-6 max-w-xl text-base leading-relaxed text-foreground/80">
          Colour wildlife photographs from Tanzania, printed to order on
          Hahnemühle Photo Rag 308 gsm with archival pigment inks. Editions of
          25 plus 2 artist proofs, signed and numbered, and delivered with a
          certificate of authenticity.
        </p>
        <p className="label-caps mt-5 text-muted-foreground">
          © James Mbise — previews watermarked;{" "}
          <Link to="/licensing" className="underline underline-offset-4 hover:text-foreground">
            licensing
          </Link>
        </p>
      </header>

      <dl className="mt-10 grid gap-6 border-y border-border py-6 sm:grid-cols-3">
        <div>
          <dt className="label-caps text-muted-foreground">Editions</dt>
          <dd className="mt-2 text-sm text-foreground/80">25 + 2 AP, signed</dd>
        </div>
        <div>
          <dt className="label-caps text-muted-foreground">Printing</dt>
          <dd className="mt-2 text-sm text-foreground/80">Archival pigment, made to order</dd>
        </div>
        <div>
          <dt className="label-caps text-muted-foreground">Delivery</dt>
          <dd className="mt-2 text-sm text-foreground/80">
            Ships in 5–7 days — free over {money(300)}
          </dd>
        </div>
      </dl>

      <div className="mt-12 grid gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-8">
        {works.map((work) => (
          <WorkCard key={work.slug} work={work} showPrice uniform />
        ))}
      </div>

      <section className="mt-20 border border-border p-8 lg:p-12">
        <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div>
            <h2 className="font-display type-section">
              Not sure which size fits your wall?
            </h2>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-foreground/80">
              Small prints (30 × 40 cm) suit shelves and small rooms; medium (50
              × 70 cm) is the classic gallery format; large (70 × 100 cm) is for
              a wall that can hold a room on its own. Write to the studio and
              I&rsquo;ll help you choose.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 lg:justify-end">
            <Link to="/contact" className="label-caps inline-flex h-12 items-center border border-foreground px-6 hover:bg-foreground hover:text-background">
              Ask the studio
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
