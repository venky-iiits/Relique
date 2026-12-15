import { useState, useEffect } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';

export function Navbar() {
  const { user, logout, isAuthenticated, hasRole } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location]);
  const navigate = useNavigate();
  const { unreadCount } = useNotifications();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const linkClass = ({ isActive }) =>
    `text-sm font-medium tracking-wide transition-all duration-300 ${isActive ? 'text-gold' : 'text-ink/60 hover:text-gold'}`;

  return (
    <header onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }} className="border-b border-ink/5 bg-white/90 backdrop-blur-lg sticky top-0 z-50 shadow-sm transition-all">
      <div className="mx-auto flex flex-wrap max-w-7xl items-center justify-between px-4 py-4">
        <Link to="/" className="font-serif text-xl sm:text-2xl tracking-widest text-ink">
          RELIQUE
        </Link>

        <button type="button" aria-controls="primary" aria-expanded={open} onClick={() => setOpen(!open)}
          className="order-last rounded-full border border-ink/20 px-3 py-2 text-sm lg:hidden">
          {open ? 'Close' : 'Menu'}
        </button>
        <nav id="primary" aria-label="Main" className={`${open ? 'flex' : 'hidden'} order-last mt-4 w-full flex-col gap-4 border-t border-ink/10 py-4 lg:order-none lg:mt-0 lg:flex lg:w-auto lg:flex-row lg:items-center lg:gap-5 lg:border-0 lg:py-0`}>
          <NavLink to="/browse" className={linkClass}>Browse</NavLink>
          <NavLink to="/auctions" className={linkClass}>Auctions</NavLink>
          {isAuthenticated && hasRole('buyer', 'seller', 'admin') && (
            <NavLink to="/watchlist" className={linkClass}>Watchlist</NavLink>
          )}
          {isAuthenticated && hasRole('buyer') && (
            <NavLink to="/profile" className={linkClass}>{user.sellerVerification?.status === 'pending' ? 'Seller application' : 'Start selling'}</NavLink>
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
          {isAuthenticated ? (
            <div className="flex flex-col items-start gap-4 lg:hidden">
              <Link to="/orders">Orders</Link>
              <Link to="/profile">My profile</Link>
              <button onClick={handleLogout}>Logout</button>
            </div>
          ) : <Link className="lg:hidden" to="/register">Register</Link>}
        </nav>

        <div className="ml-auto mr-3 flex items-center gap-4 lg:mx-0">
          {isAuthenticated ? (
            <>
              <Link aria-label={`Notifications, ${unreadCount} unread`} to="/notifications" className="relative text-ink/70 hover:text-gold">
                <span className="text-lg">🔔</span>
                {unreadCount > 0 && (
                  <span className="absolute -right-2 -top-2 flex h-4 w-4 items-center justify-center rounded-full bg-gold text-[10px] text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
              <Link to="/orders" className="hidden lg:block text-sm text-ink/70 hover:text-gold">Orders</Link>
              <Link to="/profile" className="hidden lg:block truncate max-w-28 text-sm text-ink/70 hover:text-gold">
                {user.profile?.firstName || user.email.split('@')[0]}
              </Link>
              <button onClick={handleLogout} className="hidden lg:block text-sm text-muted hover:text-ink">Logout</button>
            </>
          ) : (
            <>
              <Link to="/login" className="text-sm text-ink/70 hover:text-gold">Sign In</Link>
              <Link to="/register" className="hidden lg:block rounded-full bg-ink px-5 py-2 text-sm font-medium text-white hover:bg-ink/90 transition-all shadow-sm hover:shadow-md">
                Register
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
