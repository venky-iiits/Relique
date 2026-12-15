import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate(location.state?.from?.pathname || '/');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-4 py-12">
      <h1 className="font-serif text-3xl text-center">Sign In</h1>
      <p className="mt-2 text-center text-muted">Access your Relique account</p>
      <form onSubmit={handleSubmit} className="mt-8 space-y-5 rounded-3xl border border-ink/5 bg-white/80 backdrop-blur-xl p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        {error && <p className="rounded-xl bg-red-50 p-4 text-sm font-medium text-red-600 border border-red-100">{error}</p>}
        <div>
          <label className="ml-1 text-xs font-semibold uppercase tracking-widest text-ink/50">Role</label>
          <select className="mt-2 w-full rounded-2xl border-2 border-ink/5 bg-white px-4 py-3 text-sm focus:border-gold focus:ring-0 outline-none transition-all">
            <option value="buyer">Buyer</option>
            <option value="seller">Seller</option>
            <option value="expert">Expert</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        <div>
          <label className="ml-1 text-xs font-semibold uppercase tracking-widest text-ink/50">Email</label>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 w-full rounded-2xl border-2 border-ink/5 bg-white px-4 py-3 text-sm focus:border-gold focus:ring-0 outline-none transition-all" />
        </div>
        <div>
          <label className="ml-1 text-xs font-semibold uppercase tracking-widest text-ink/50">Password</label>
          <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-2 w-full rounded-2xl border-2 border-ink/5 bg-white px-4 py-3 text-sm focus:border-gold focus:ring-0 outline-none transition-all" />
        </div>
        <button type="submit" disabled={loading} className="mt-6 w-full rounded-full bg-ink py-4 text-sm font-bold tracking-wide text-white hover:bg-ink/90 disabled:opacity-50 transition-all shadow-md hover:shadow-lg hover:-translate-y-0.5">
          {loading ? 'Authenticating...' : 'Sign In'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-ink/60">
        Don't have an account? <Link to="/register" className="font-semibold text-gold hover:underline">Register</Link>
      </p>
    </div>
  );
}
