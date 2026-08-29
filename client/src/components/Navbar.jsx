import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useEffect, useState } from 'react';
import { notificationApi } from '../api/client';

export function Navbar() {
  const { user, logout, isAuthenticated, hasRole } = useAuth();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!isAuthenticated) return;
    notificationApi.getAll().then((d) => setUnreadCount(d.unreadCount)).catch(() => {});
  }, [isAuthenticated]);

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const linkClass = ({ isActive }) =>
    `text-sm tracking-wide transition-colors ${isActive ? 'text-gold' : 'text-ink/70 hover:text-gold'}`;

  return (
    <header className="border-b border-ink/10 bg-white/80 backdrop-blur sticky top-0 z-50">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4">
        <Link to="/" className="font-serif text-2xl tracking-widest text-ink">
          RELIQUE
        </Link>

        <nav className="hidden items-center gap-6 md:flex">
          <NavLink to="/browse" className={linkClass}>Browse</NavLink>
          <NavLink to="/auctions" className={linkClass}>Auctions</NavLink>
          {isAuthenticated && hasRole('buyer', 'admin') && (
            <NavLink to="/watchlist" className={linkClass}>Watchlist</NavLink>
          )}
          {isAuthenticated && hasRole('seller', 'admin') && (
            <NavLink to="/seller/dashboard" className={linkClass}>Sell</NavLink>
          )}
          {isAuthenticated && hasRole('expert', 'admin') && (
            <NavLink to="/expert/assignments" className={linkClass}>Expert</NavLink>
          )}
          {isAuthenticated && hasRole('admin') && (
            <NavLink to="/admin" className={linkClass}>Admin</NavLink>
          )}
        </nav>

        <div className="flex items-center gap-4">
          {isAuthenticated ? (
            <>
              <Link to="/notifications" className="relative text-ink/70 hover:text-gold">
                <span className="text-lg">🔔</span>
                {unreadCount > 0 && (
                  <span className="absolute -right-2 -top-2 flex h-4 w-4 items-center justify-center rounded-full bg-gold text-[10px] text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
              <Link to="/orders" className="text-sm text-ink/70 hover:text-gold">Orders</Link>
              <Link to="/profile" className="text-sm text-ink/70 hover:text-gold">
                {user.profile?.firstName || user.email.split('@')[0]}
              </Link>
              <button onClick={handleLogout} className="text-sm text-muted hover:text-ink">Logout</button>
            </>
          ) : (
            <>
              <Link to="/login" className="text-sm text-ink/70 hover:text-gold">Sign In</Link>
              <Link to="/register" className="rounded bg-ink px-4 py-2 text-sm text-white hover:bg-ink/90">
                Register
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
