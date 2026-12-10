import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Link } from "@/lib/router";
import { ApiError, requestJson } from "@/lib/api";
import { postBlocks, postDate, type JournalPost } from "@/lib/content";
import { btnPrimary, btnOutline, shell } from "@/lib/styles";
import { usePageMeta } from "@/lib/meta";
import { imageSources } from "@/lib/images";

export function JournalPostPage({ slug }: { slug: string }) {
  const [post, setPost] = useState<JournalPost | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");

  usePageMeta({
    title: post ? `${post.title} — Field notes — James Mbise` : "Field notes — James Mbise",
    description: post?.excerpt || "Field notes and stories from the Tanzanian bush by James Mbise.",
    path: `/journal/${slug}`,
    image: post?.image ?? null,
    type: "article",
    jsonLd: post
      ? {
          "@context": "https://schema.org",
          "@type": "Article",
          headline: post.title,
          description: post.excerpt || post.body?.slice(0, 180) || "Field note by James Mbise.",
          image: post.image ? [post.image] : undefined,
          datePublished: post.published_at || post.created_at,
          author: { "@type": "Person", name: "James Mbise" },
          publisher: { "@type": "Organization", name: "James Mbise Photographer" },
        }
      : null,
  });

  useEffect(() => {
    setLoading(true);
    setPost(null);
    setMissing(false);
    setError("");
    const load = async () => {
      try {
        const data = await requestJson(`/api/posts/${encodeURIComponent(slug)}`);
        setPost((data.post as JournalPost) || null);
      } catch (err) {
        const apiError = err as ApiError;
        if (apiError.status === 404) setMissing(true);
        else setError(apiError.message || "This field note could not be loaded.");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [slug]);

  if (loading) {
    return (
      <main className={`${shell} flex min-h-[50vh] items-center py-24`}>
        <p className="label-caps text-muted-foreground">Opening the field note…</p>
      </main>
    );
  }

  if (missing || (!post && !error)) {
    return (
      <main className={`${shell} flex min-h-[55vh] flex-col items-start justify-center py-24`}>
        <p className="label-caps text-muted-foreground">Field notes</p>
        <h1 className="font-display type-page mt-3">This note has not been published.</h1>
        <p className="mt-4 max-w-md text-base text-muted-foreground">
          It may still be a draft in the studio, or the link may be out of date.
        </p>
        <Link to="/journal" className={`${btnPrimary} mt-8`}>
          Back to the journal
        </Link>
      </main>
    );
  }

  if (error || !post) {
    return (
      <main className={`${shell} max-w-xl py-24`}>
        <p className="label-caps text-muted-foreground">Field notes</p>
        <h1 className="font-display mt-3 text-4xl">The notebook is out of reach.</h1>
        <p className="mt-4 text-sm text-muted-foreground">{error}</p>
        <button type="button" onClick={() => window.location.reload()} className={`${btnOutline} mt-6`}>
          Try again
        </button>
      </main>
    );
  }

  const blocks = postBlocks(post.body || "");

  return (
    <main>
      <div className={`${shell} pt-8`}>
        <Link
          to="/journal"
          className="label-caps inline-flex items-center gap-2 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" /> All field notes
        </Link>
      </div>

      <article className={`${shell} pb-20 pt-10 lg:pb-28`}>
        <header className="mx-auto max-w-4xl">
          <p className="label-caps text-muted-foreground">
            {post.category} · {postDate(post)}
          </p>
          <h1 className="font-display type-page mt-4">{post.title}</h1>
          {post.excerpt && (
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted-foreground">
              {post.excerpt}
            </p>
          )}
        </header>

        {post.image && (
          <div className="mx-auto mt-10 max-w-6xl overflow-hidden bg-secondary">
            <img
              src={post.image}
              {...imageSources(post.image, "(max-width: 1152px) 100vw, 1152px")}
              alt=""
              decoding="async"
              className="max-h-[72vh] w-full object-cover"
              fetchPriority="high"
            />
          </div>
        )}

        <div className="mx-auto mt-12 grid max-w-4xl gap-10 lg:grid-cols-[1fr_220px]">
          <div className="editorial-body max-w-2xl text-foreground/85">
            {blocks.map((block, index) => {
              if (block.kind === "heading") {
                return (
                  <h2 key={index} className="font-display mt-10 text-xl leading-tight text-foreground lg:text-2xl">
                    {block.text}
                  </h2>
                );
              }
              if (block.kind === "quote") {
                return (
                  <blockquote
                    key={index}
                    className="font-display my-8 border-l-2 border-foreground pl-6 text-xl leading-tight text-foreground lg:text-2xl"
                  >
                    {block.text}
                  </blockquote>
                );
              }
              return (
                <p key={index} className="whitespace-pre-line">
                  {block.text}
                </p>
              );
            })}
          </div>

          <aside className="hidden lg:block">
            <div className="sticky top-28 border-t border-border pt-4">
              <p className="label-caps text-muted-foreground">Written from</p>
              <p className="mt-2 text-sm">Arusha · Tanzania</p>
              <p className="label-caps mt-6 text-muted-foreground">In the studio</p>
              <div className="mt-3 flex flex-col gap-2 text-sm">
                <Link to="/work" className="underline underline-offset-4 hover:text-muted-foreground">
                  Browse the work
                </Link>
                <Link to="/shop" className="underline underline-offset-4 hover:text-muted-foreground">
                  Collect a print
                </Link>
                <Link to="/safaris" className="underline underline-offset-4 hover:text-muted-foreground">
                  Join a safari group
                </Link>
              </div>
            </div>
          </aside>
        </div>

        <div className="mx-auto mt-14 flex max-w-4xl flex-wrap gap-3 border-t border-border pt-8">
          <Link to="/journal" className={btnOutline}>
            More field notes
          </Link>
          <Link to="/contact" className={btnPrimary}>
            Write to James <ArrowRight className="size-4" />
          </Link>
        </div>
      </article>
    </main>
  );
}