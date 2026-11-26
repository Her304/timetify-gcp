import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { COURSE_COLORS } from "@/components/shared/tokens";
import { CourseTile } from "@/components/class/class-ui";

const formatDate = (iso) => {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
};

// No cover image: one of the course-colour compositions, in turn.
const CoverPlaceholder = ({ seed = 0 }) => (
  <CourseTile color={COURSE_COLORS[seed % COURSE_COLORS.length].bg} size="100%" radius={0} className="!w-full !h-full" />
);

const Blog = () => {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch(`${import.meta.env.VITE_API_URL}/api/blog/`);
        if (!res.ok) throw new Error("Failed to load posts");
        setPosts(await res.json());
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  return (
    <div className="flex flex-col gap-10 py-6 md:py-8">
      <section className="text-center flex flex-col gap-3 items-center">
        <span className="font-mono text-xs tracking-[0.08em] uppercase text-ink-60">Blog</span>
        <h1 className="t-display m-0 text-[44px] md:text-[64px] leading-none">From the <span className="text-cobalt">Timetify</span> team</h1>
        <p className="m-0 text-base text-ink-60 max-w-2xl leading-relaxed">
          Notes, tips and updates on staying in sync with your people.
        </p>
      </section>

      {loading && <p className="m-0 text-center text-[15px] text-ink-60">Loading posts…</p>}

      {!loading && error && (
        <p className="m-0 text-center text-[15px] text-ink-60">Couldn&apos;t load posts right now. Try again in a bit.</p>
      )}

      {!loading && !error && posts.length === 0 && (
        <p className="m-0 text-center text-[15px] text-ink-60">No posts yet. Check back soon.</p>
      )}

      {!loading && !error && posts.length > 0 && (
        <section className="grid md:grid-cols-2 gap-6 max-w-5xl mx-auto">
          {posts.map((post, i) => (
            <Link
              key={post.slug}
              to={`/blog/${post.slug}`}
              className="group bg-white rounded-3xl shadow-float hover:ring-2 hover:ring-cobalt transition-shadow overflow-hidden flex flex-col"
            >
              <div className="aspect-[16/9] w-full overflow-hidden">
                {post.cover_image
                  ? <img src={post.cover_image} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                  : <CoverPlaceholder seed={i} />}
              </div>
              <div className="p-7 flex-1 flex flex-col gap-2.5">
                <span className="font-mono text-xs tracking-[0.06em] uppercase text-ink-60">{formatDate(post.published_at)}</span>
                <h2 className="t-display m-0 text-2xl leading-tight">{post.title}</h2>
                {post.excerpt && <p className="m-0 text-[15px] text-ink-60 leading-relaxed flex-1">{post.excerpt}</p>}
              </div>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
};

export default Blog;
