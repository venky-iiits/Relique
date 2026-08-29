import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="mt-auto border-t border-ink/10 bg-ink text-cream">
      <div className="mx-auto max-w-7xl px-4 py-12">
        <div className="flex flex-col items-center justify-between gap-4 md:flex-row">
          <div>
            <p className="font-serif text-xl tracking-widest">RELIQUE</p>
            <p className="mt-1 text-sm text-cream/60">Online Auction House for Art & Antiques</p>
          </div>
          <div className="flex gap-6 text-sm text-cream/60">
            <Link to="/browse" className="hover:text-gold">Browse</Link>
            <Link to="/auctions" className="hover:text-gold">Auctions</Link>
          </div>
        </div>
        <p className="mt-8 text-center text-xs text-cream/40">
          © {new Date().getFullYear()} Relique. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
