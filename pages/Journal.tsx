import { useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Link } from "@/lib/router";
import { ApiError, requestJson } from "@/lib/api";
import { postDate, type JournalPost } from "@/lib/content";
import { btnPrimary, shell } from "@/lib/styles";

export function Journal() {
  const [posts, setPosts] = useState<JournalPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const data = await requestJson("/api/posts");
        setPosts(Array.isArray(data.posts) ? (data.posts as JournalPost[]) : []);
        setError("");
      } catch (err) {
        setError((err as ApiError).message || "The journal could not be loaded.");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const [lead, ...rest] = posts;

  return (
    <main>
      <section className={`${shell} pb-12 pt-16 lg:pb-16 lg:pt-24`}>
        <div className="grid gap-8 border-b border-border pb-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
          <div>
            <p className="label-caps text-muted-foreground">Field notes</p>
            <h1 className="font-display type-page mt-4 max-w-3xl">
              Notes from the field.
            </h1>
          </div>
          <p className="max-w-md text-base leading-relaxed text-foreground/75 lg:justify-self-end">
            Observations from the northern circuit — long waits, changing
            light, and the stories behind the prints. Written in Arusha between
            trips.
          </p>
        </div>
      </section>

      <section className={`${shell} pb-20 lg:pb-28`}>
        {loading && <p className="label-caps text-muted-foreground">Opening the notebook…</p>}
        {error && (
          <div className="border border-border px-5 py-6">
            <p className="text-sm text-muted-foreground">{error}</p>
          </div>
        )}
        {!loading && !error && posts.length === 0 && (
          <div className="border border-border bg-secondary/40 px-6 py-12 lg:px-10">
            <p className="label-caps text-muted-foreground">First entries</p>
            <h2 className="font-display type-section mt-3">The notebook is open.</h2>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">
              Field notes from recent trips will appear here. In the meantime,
              write to the studio if you would like the story behind a
              particular photograph.
            </p>
            <Link to="/contact" className={`${btnPrimary} mt-6`}>
              Ask James <ArrowRight className="size-4" />
            </Link>
          </div>
        )}

        {lead && (
          <Link to={`/journal/${lead.slug}`} className="group grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-end">
            <div className="img-zoom overflow-hidden bg-secondary">
              {lead.image ? (
                <img
                  src={lead.image}
                  alt=""
                  className="aspect-[4/3] w-full object-cover"
                  loading="eager"
                />
              ) : (
                <div className="flex aspect-[4/3] items-end bg-[#14452c] p-8">
                  <span className="font-display text-4xl leading-none text-[#f6f1e4]/90">
                    {lead.title}
                  </span>
                </div>
              )}
            </div>
            <div className="lg:pb-4">
              <p className="label-caps text-muted-foreground">
                {lead.category} · {postDate(lead)}
              </p>
              <h2 className="font-display type-section mt-4 transition-colors group-hover:text-foreground/70">
                {lead.title}
              </h2>
              {lead.excerpt && (
                <p className="mt-5 max-w-md text-base leading-relaxed text-muted-foreground">
                  {lead.excerpt}
                </p>
              )}
              <span className="label-caps mt-7 inline-flex items-center gap-2 border-b border-foreground pb-1">
                Read the note <ArrowUpRight className="size-3.5" />
              </span>
            </div>
          </Link>
        )}

        {rest.length > 0 && (
          <div className="mt-16 grid gap-x-8 gap-y-12 border-t border-border pt-12 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((post) => (
              <Link key={post.id} to={`/journal/${post.slug}`} className="group">
                {post.image ? (
                  <div className="img-zoom overflow-hidden bg-secondary">
                    <img
                      src={post.image}
                      alt=""
                      className="aspect-[4/3] w-full object-cover"
                      loading="lazy"
                    />
                  </div>
                ) : (
                  <div className="flex aspect-[4/3] items-end bg-secondary p-5">
                    <span className="label-caps text-muted-foreground">{post.category}</span>
                  </div>
                )}
                <p className="label-caps mt-5 text-muted-foreground">{postDate(post)}</p>
                <h3 className="font-display type-card mt-2 transition-colors group-hover:text-foreground/70">
                  {post.title}
                </h3>
                {post.excerpt && (
                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                    {post.excerpt}
                  </p>
                )}
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}