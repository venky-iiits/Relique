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
      <form onSubmit={handleSubmit} className="mt-8 space-y-4 rounded-lg border border-ink/10 bg-white p-6">
        {error && <p className="rounded bg-red-50 p-3 text-sm text-red-600">{error}</p>}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm text-muted">First Name</label>
            <input required value={form.profile.firstName} onChange={(e) => setForm({ ...form, profile: { ...form.profile, firstName: e.target.value } })} className="mt-1 w-full rounded border border-ink/20 px-3 py-2" />
          </div>
          <div>
            <label className="text-sm text-muted">Last Name</label>
            <input required value={form.profile.lastName} onChange={(e) => setForm({ ...form, profile: { ...form.profile, lastName: e.target.value } })} className="mt-1 w-full rounded border border-ink/20 px-3 py-2" />
          </div>
        </div>
        <div>
          <label className="text-sm text-muted">Email</label>
          <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1 w-full rounded border border-ink/20 px-3 py-2" />
        </div>
        <div>
          <label className="text-sm text-muted">Password</label>
          <input type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="mt-1 w-full rounded border border-ink/20 px-3 py-2" />
        </div>
        <div>
          <label className="text-sm text-muted">I want to</label>
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="mt-1 w-full rounded border border-ink/20 px-3 py-2">
            <option value="buyer">Buy at auctions</option>
            <option value="seller">Sell items</option>
          </select>
        </div>
        <button type="submit" disabled={loading} className="w-full rounded bg-ink py-3 text-white hover:bg-ink/90 disabled:opacity-50">
          {loading ? 'Creating...' : 'Create Account'}
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-muted">
        Already have an account? <Link to="/login" className="text-gold hover:underline">Sign In</Link>
      </p>
    </div>
  );
}
