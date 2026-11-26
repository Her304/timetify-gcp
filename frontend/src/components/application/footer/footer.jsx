import { Link } from 'react-router-dom';
import { T, FF, Wordmark } from "@/components/shared/brand";

export const Footer = ({ currentUser }) => {
  return (
    <footer style={{ background: T.ink, color: T.cream }} className="py-12 px-8 mt-12">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row justify-between items-start gap-8 mb-10">
          <div className="space-y-5">
            <Wordmark withMark size={24} color={T.sand} />
            <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2 text-[15px]">
              {!currentUser && (
                <>
                  <Link to="/login" className="hover:text-marigold transition-colors">Sign in</Link>
                  <Link to="/register" className="hover:text-marigold transition-colors">Sign up</Link>
                </>
              )}
              <Link to="/about" className="hover:text-marigold transition-colors">About</Link>
              <Link to="/blog" className="hover:text-marigold transition-colors">Blog</Link>
              <Link to="/help" className="hover:text-marigold transition-colors">Help</Link>
              <a href="https://github.com/Her304/timetify-gcp" className="hover:text-marigold transition-colors">GitHub</a>
            </nav>
          </div>
        </div>

        <div className="pt-6 flex flex-col md:flex-row justify-between items-center gap-4 text-xs" style={{ borderTop: '1px solid rgba(244,239,228,.15)', fontFamily: FF.mono, color: 'rgba(244,239,228,.7)' }}>
          <p>© {new Date().getFullYear()} Timetify. All rights reserved.</p>
          <div className="flex gap-5">
            <Link to="/terms" className="hover:text-marigold transition-colors">Terms</Link>
            <Link to="/privacy" className="hover:text-marigold transition-colors">Privacy</Link>
            <Link to="/community" className="hover:text-marigold transition-colors">Community guidelines</Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
