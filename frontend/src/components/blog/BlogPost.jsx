import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Icon, LogoMark } from "@/components/shared/brand";
import { btnClass } from "@/components/shared/ui";
import Seo from "@/components/shared/Seo";
import { blogPostPageSchema, DEFAULT_DESCRIPTION } from "@/seo/config";

const formatDate = (iso) => {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
};

const BlogPost = () => {
  const { slug } = useParams();
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    setLoading(true);
    setNotFound(false);
    const load = async () => {
      try {
        const res = await fetch(`${import.meta.env.VITE_API_URL}/api/blog/${slug}/`);
        if (res.status === 404) { setNotFound(true); return; }
        if (!res.ok) throw new Error("Failed to load post");
        setPost(await res.json());
      } catch {
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [slug]);

  // Built before the early returns so the hook order stays stable, and memoised
  // so <Seo> is not tearing down and re-inserting the JSON-LD on every render.
  const postSchema = useMemo(() => (post ? blogPostPageSchema(post) : null), [post]);

  if (loading) {
    return <p className="text-center text-[15px] text-ink-60 py-16">Loading…</p>;
  }

  if (notFound || !post) {
    return (
      <div className="text-center py-16 flex flex-col items-center gap-4">
        <Seo
          path={`/blog/${slug}`}
          title="Post not found — Timetify"
          description="This blog post does not exist."
          noindex
        />
        <span className="font-mono text-xs tracking-[0.08em] uppercase text-ink-60">Not found</span>
        <h1 className="t-display m-0 text-[40px]">This post doesn&apos;t exist.</h1>
        <Link to="/blog" className={btnClass("primary")}>Back to the blog</Link>
      </div>
    );
  }

  const paragraphs = (post.content || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

  return (
    <article className="max-w-3xl mx-auto py-6 md:py-8 flex flex-col gap-7">
      <Seo
        path={`/blog/${post.slug}`}
        title={`${post.title} — Timetify Blog`}
        description={post.excerpt || DEFAULT_DESCRIPTION}
        image={post.cover_image || undefined}
        type="article"
        schema={postSchema}
      />
      <Link to="/blog" className="self-start min-h-[44px] inline-flex items-center gap-1.5 text-[15px] font-semibold text-ink hover:text-cobalt">
        <Icon name="chevL" size={20} stroke={2} /> Blog
      </Link>

      {post.cover_image && (
        <div className="rounded-3xl overflow-hidden aspect-[16/7]">
          <img src={post.cover_image} alt="" className="w-full h-full object-cover" />
        </div>
      )}

      {!post.cover_image && (
        <div className="rounded-3xl overflow-hidden aspect-[16/7] grid place-items-center bg-cobalt" aria-hidden="true">
          <LogoMark size={96} reversed />
        </div>
      )}

      <header className="flex flex-col gap-3">
        <span className="font-mono text-xs tracking-[0.06em] uppercase text-ink-60">
          {formatDate(post.published_at)}{post.author_username ? ` · ${post.author_username}` : ''}
        </span>
        <h1 className="t-display m-0 text-[40px] md:text-[52px] leading-[1.05]">{post.title}</h1>
      </header>

      <div className="flex flex-col gap-5 text-[17px] text-ink leading-relaxed">
        {paragraphs.map((p, i) => <p key={i} className="m-0">{p}</p>)}
      </div>
    </article>
  );
};

export default BlogPost;
