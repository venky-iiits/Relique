import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { userApi } from '../api/client';

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({
    firstName: user?.profile?.firstName || '',
    lastName: user?.profile?.lastName || '',
    phone: user?.profile?.phone || '',
    bio: user?.profile?.bio || '',
  });
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      setUser((await userApi.updateMe({ profile: form })).user);
      setMessage('Profile updated successfully');
    } catch (err) {
      setMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  const requestVerification = async () => {
    try {
      setUser((await userApi.requestSellerVerification()).user);
      setMessage('Verification request submitted');
    } catch (err) {
      setMessage(err.message);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="font-serif text-3xl">My Profile</h1>
      <div className="mt-4 rounded-lg border border-ink/10 bg-white p-4">
        <p className="text-sm text-muted">Email: {user?.email}</p>
        <p className="text-sm text-muted capitalize">Role: {user?.role}</p>
        {['seller','buyer'].includes(user?.role) && (
          <p className="text-sm capitalize">Seller Status: {user?.sellerVerification?.status}</p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="mt-8 space-y-4">
        {message && <p className="text-sm text-gold">{message}</p>}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm text-muted">First Name</label>
            <input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="mt-1 w-full rounded border border-ink/20 px-3 py-2" />
          </div>
          <div>
            <label className="text-sm text-muted">Last Name</label>
            <input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="mt-1 w-full rounded border border-ink/20 px-3 py-2" />
          </div>
        </div>
        <div>
          <label className="text-sm text-muted">Phone</label>
          <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1 w-full rounded border border-ink/20 px-3 py-2" />
        </div>
        <div>
          <label className="text-sm text-muted">Bio</label>
          <textarea value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} rows={4} className="mt-1 w-full rounded border border-ink/20 px-3 py-2" />
        </div>
        <button type="submit" disabled={loading} className="rounded bg-ink px-6 py-2 text-white hover:bg-ink/90">
          Save Profile
        </button>
      </form>

      {['buyer','seller'].includes(user?.role) && ['none','rejected'].includes(user?.sellerVerification?.status || 'none') && (
        <div className="mt-6 rounded-lg border border-ink/10 bg-white p-5">
        <h2 className="font-serif text-xl">Sell with Relique</h2>
        <p className="text-sm">{user.sellerVerification?.notes || 'Request a profile review to start listing items. You can still bid on other sellers’ auctions.'}</p>
        <button onClick={requestVerification} className="mt-4 text-sm text-gold hover:underline">
          Request seller verification
        </button></div>
      )}
    </div>
  );
}
