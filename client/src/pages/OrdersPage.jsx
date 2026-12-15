import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { orderApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, formatDate } from '../utils/formatters';

export function OrdersPage() {
  const { user, hasRole } = useAuth();
  const [orders, setOrders] = useState([]);
  const [demo, setDemo] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadOrders() {
    const data = await orderApi.getAll();
    setOrders(data.orders);
    setDemo(data.demoPayment);
  }

  useEffect(() => { loadOrders().catch(err => setError(err.message)); }, []);

  const handlePay = async (orderId) => {
    setBusy(true);
    setError('');
    try {
      if (demo) {
        await orderApi.mockPay(orderId);
        await loadOrders();
      } else {
        const { url } = await orderApi.checkout(orderId);
        if (!url) throw new Error('Checkout unavailable. Please try again.');
        window.location.assign(url);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const statusLabel = (s) => s.replace(/_/g, ' ');

  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <h1 className="font-serif text-3xl">Orders</h1>
      <p className="mt-2 text-muted">{hasRole('seller') ? 'Your purchases and sales' : 'Your purchases and invoices'}</p>

      {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}
      <div className="mt-8 space-y-4">
        {orders.map((order) => (
          <div key={order._id} className="rounded-lg border border-ink/10 bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-muted">{order.buyerId === user?._id ? 'Purchase' : 'Sale'} · {order.invoiceNumber}</p>
                <h3 className="mt-1 font-serif text-xl">{order.listingId?.title}</h3>
                <p className="mt-1 text-sm text-muted">{formatDate(order.createdAt)} · <span className="capitalize">{statusLabel(order.status)}</span></p>
              </div>
              <p className="font-serif text-2xl text-gold">{formatCurrency(order.amount)}</p>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {order.status === 'pending_payment' && (order.buyerId?._id || order.buyerId)?.toString() === user?._id?.toString() && (
                <button disabled={busy} onClick={() => handlePay(order._id)} className="rounded bg-gold px-4 py-2 text-ink hover:bg-gold-dark">
                  {demo ? 'Simulate payment' : 'Pay now'}
                </button>
              )}
              {order.listingId?._id && (
                <Link to={`/listings/${order.listingId._id}`} className="rounded border border-ink/20 px-4 py-2 text-sm hover:bg-ink/5">View Item</Link>
              )}
            </div>
          </div>
        ))}
        {!orders.length && <p className="text-center text-muted py-12">No orders yet.</p>}
      </div>
    </div>
  );
}
