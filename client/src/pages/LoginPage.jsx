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
      <form onSubmit={handleSubmit} className="mt-8 space-y-4 rounded-lg border border-ink/10 bg-white p-6">
        {error && <p className="rounded bg-red-50 p-3 text-sm text-red-600">{error}</p>}
        <div>
          <label className="text-sm text-muted">Email</label>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded border border-ink/20 px-3 py-2" />
        </div>
        <div>
          <label className="text-sm text-muted">Password</label>
          <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded border border-ink/20 px-3 py-2" />
        </div>
        <button type="submit" disabled={loading} className="w-full rounded bg-ink py-3 text-white hover:bg-ink/90 disabled:opacity-50">
          {loading ? 'Signing in...' : 'Sign In'}
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-muted">
        Don't have an account? <Link to="/register" className="text-gold hover:underline">Register</Link>
      </p>
    </div>
  );
}
