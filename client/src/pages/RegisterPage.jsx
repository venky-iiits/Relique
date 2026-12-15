import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    email: '',
    password: '',
    role: 'buyer',
    profile: { firstName: '', lastName: '' },
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register(form);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-4 py-12">
      <h1 className="font-serif text-3xl text-center">Create Account</h1>
      <p className="mt-2 text-center text-muted">Join Relique as a buyer or seller</p>
      <form onSubmit={handleSubmit} className="mt-8 space-y-5 rounded-3xl border border-ink/5 bg-white/80 backdrop-blur-xl p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        {error && <p className="rounded-xl bg-red-50 p-4 text-sm font-medium text-red-600 border border-red-100">{error}</p>}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="ml-1 text-xs font-semibold uppercase tracking-widest text-ink/50">First Name</label>
            <input required value={form.profile.firstName} onChange={(e) => setForm({ ...form, profile: { ...form.profile, firstName: e.target.value } })} className="mt-2 w-full rounded-2xl border-2 border-ink/5 bg-white px-4 py-3 text-sm focus:border-gold focus:ring-0 outline-none transition-all" />
          </div>
          <div>
            <label className="ml-1 text-xs font-semibold uppercase tracking-widest text-ink/50">Last Name</label>
            <input required value={form.profile.lastName} onChange={(e) => setForm({ ...form, profile: { ...form.profile, lastName: e.target.value } })} className="mt-2 w-full rounded-2xl border-2 border-ink/5 bg-white px-4 py-3 text-sm focus:border-gold focus:ring-0 outline-none transition-all" />
          </div>
        </div>
        <div>
          <label className="ml-1 text-xs font-semibold uppercase tracking-widest text-ink/50">Email</label>
          <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-2 w-full rounded-2xl border-2 border-ink/5 bg-white px-4 py-3 text-sm focus:border-gold focus:ring-0 outline-none transition-all" />
        </div>
        <div>
          <label className="ml-1 text-xs font-semibold uppercase tracking-widest text-ink/50">Password</label>
          <input type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="mt-2 w-full rounded-2xl border-2 border-ink/5 bg-white px-4 py-3 text-sm focus:border-gold focus:ring-0 outline-none transition-all" />
        </div>
        <div>
          <label className="ml-1 text-xs font-semibold uppercase tracking-widest text-ink/50">I want to</label>
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="mt-2 w-full rounded-2xl border-2 border-ink/5 bg-white px-4 py-3 text-sm focus:border-gold focus:ring-0 outline-none transition-all">
            <option value="buyer">Buy at auctions</option>
            <option value="seller">Sell items</option>
          </select>
        </div>
        <button type="submit" disabled={loading} className="mt-6 w-full rounded-full bg-ink py-4 text-sm font-bold tracking-wide text-white hover:bg-ink/90 disabled:opacity-50 transition-all shadow-md hover:shadow-lg hover:-translate-y-0.5">
          {loading ? 'Creating...' : 'Create Account'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-ink/60">
        Already have an account? <Link to="/login" className="font-semibold text-gold hover:underline">Sign In</Link>
      </p>
    </div>
  );
}
