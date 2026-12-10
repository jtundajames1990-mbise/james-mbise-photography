import { ArrowRight } from "lucide-react";
import { Link } from "@/lib/router";
import { shell, btnOutline } from "@/lib/styles";

const process = [
  {
    step: "01",
    title: "In the field",
    text: "Early starts, long lenses, and a lot of waiting. I return to the same waterholes and tracks until the animals allow a picture.",
  },
  {
    step: "02",
    title: "Print",
    text: "Files are colour-managed and proofed, then printed on cotton rag paper on a calibrated wide-format printer.",
  },
  {
    step: "03",
    title: "Sign",
    text: "Each print is checked, signed on the verso, numbered and sent with a certificate of authenticity.",
  },
];

const places = [
  { place: "Serengeti National Park", note: "Migration and big cats" },
  { place: "Ngorongoro Conservation Area", note: "Crater floor and highlands" },
  { place: "Tarangire National Park", note: "Dry-season elephant herds" },
  { place: "Lake Manyara National Park", note: "Escarpment, forest and birdlife" },
  { place: "Lake Natron", note: "Flamingo breeding grounds" },
  { place: "Arusha", note: "Home base and studio" },
];

export function About() {
  return (
    <main className={`${shell} py-12 lg:py-20`}>
      <div className="grid gap-12 lg:grid-cols-[1fr_1.05fr] lg:gap-20">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <div className="img-zoom overflow-hidden bg-secondary">
            <img
              src="/photos/james-portrait.jpg"
              alt="James Mbise with a telephoto lens beside a safari vehicle in Tarangire"
              className="aspect-[3/4] w-full object-cover"
              fetchPriority="high"
            />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            James Mbise in Tarangire National Park, 2025.
          </p>
        </div>

        <div>
          <p className="label-caps text-muted-foreground">About</p>
          <h1 className="font-display type-page mt-3">
            The dream started at fourteen.
          </h1>
          <div className="mt-8 space-y-5 text-base leading-relaxed text-foreground/80">
            <p>
              James Mbise is a wildlife photographer based in Arusha, Tanzania.
              He grew up close to the bush, and from the age of fourteen he knew
              he wanted to photograph it.
            </p>
            <p>
              For a long time, his family&rsquo;s circumstances meant that dream
              had to wait. In 2022 he began photographing seriously, learning in
              the field between seasons. Since then he has worked across the
              northern circuit — Serengeti, Ngorongoro, Tarangire, Lake Manyara
              and Natron — following elephants, big cats, birds and the
              migration.
            </p>
            <p>
              He works slowly and quietly, usually from a vehicle, sometimes on
              foot with a guide, and prints only the frames that carry a story.
              The print room is the studio&rsquo;s shop: every print is made to
              order, signed, editioned and packed by hand. He also rents the
              lenses he trusts to visiting photographers, so more people can
              spend their mornings watching the same animals.
            </p>
          </div>

          <dl className="mt-10 grid gap-4 border-y border-border py-6 sm:grid-cols-3">
            <div>
              <dt className="label-caps text-muted-foreground">Based in</dt>
              <dd className="mt-1 text-sm text-foreground/80">Arusha, Tanzania</dd>
            </div>
            <div>
              <dt className="label-caps text-muted-foreground">Photographing since</dt>
              <dd className="mt-1 text-sm text-foreground/80">2022</dd>
            </div>
            <div>
              <dt className="label-caps text-muted-foreground">Working across</dt>
              <dd className="mt-1 text-sm text-foreground/80">Northern Tanzania</dd>
            </div>
          </dl>

          <div className="mt-12 border-t border-border pt-8">
            <p className="label-caps text-muted-foreground">How a print is made</p>
            <div className="mt-6 space-y-8">
              {process.map((item) => (
                <div key={item.step} className="grid grid-cols-[3rem_1fr] gap-4">
                  <span className="label-caps pt-1 text-muted-foreground">{item.step}</span>
                  <div>
                    <h2 className="font-display text-2xl">{item.title}</h2>
                    <p className="mt-2 max-w-lg text-sm leading-relaxed text-foreground/80">
                      {item.text}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-12 border-t border-border pt-8">
            <p className="label-caps text-muted-foreground">Where I work</p>
            <ul className="mt-4">
              {places.map((place) => (
                <li
                  key={place.place}
                  className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border py-3"
                >
                  <span className="text-sm text-foreground/85">{place.place}</span>
                  <span className="label-caps text-muted-foreground">{place.note}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-12 flex flex-wrap gap-3">
            <Link to="/shop" className={btnOutline}>
              Shop prints <ArrowRight className="size-4" />
            </Link>
            <Link
              to="/contact"
              className="label-caps inline-flex h-12 items-center px-1 underline underline-offset-4 hover:text-muted-foreground"
            >
              Assignments &amp; press
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
