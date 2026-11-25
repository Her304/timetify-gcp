import { Link } from 'react-router-dom';
import { T, FF, Wordmark } from "@/components/shared/brand";

export const Footer = ({ currentUser }) => {
  return (
    <footer style={{ background: T.ink, color: T.cream }} className="py-12 px-8 mt-12">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row justify-between items-start gap-8 mb-10">
          <div className="space-y-5">
            <Wordmark withMark size={24} color={T.sand} />
            <nav className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {!currentUser && (
                <>
                  <Link to="/login" className="hover:text-marigold transition-colors lowercase">login</Link>
                  <Link to="/register" className="hover:text-marigold transition-colors lowercase">register</Link>
                </>
              )}
              <Link to="/about" className="hover:text-marigold transition-colors lowercase">about</Link>
              <Link to="/blog" className="hover:text-marigold transition-colors lowercase">blog</Link>
              <Link to="/help" className="hover:text-marigold transition-colors lowercase">help</Link>
              <a href="https://github.com/Her304/timetify-gcp" className="hover:text-marigold transition-colors lowercase">github</a>
            </nav>
          </div>
        </div>

        <div className="pt-6 flex flex-col md:flex-row justify-between items-center gap-4 text-xs" style={{ borderTop: '1px solid rgba(244,239,228,.15)', fontFamily: FF.mono, color: 'rgba(244,239,228,.7)' }}>
          <p>© {new Date().getFullYear()} timetify · all rights reserved</p>
          <div className="flex gap-5">
            <Link to="/terms" className="hover:text-marigold transition-colors">terms</Link>
            <Link to="/privacy" className="hover:text-marigold transition-colors">privacy</Link>
            <Link to="/community" className="hover:text-marigold transition-colors">community</Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
