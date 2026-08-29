import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { orderApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, formatDate } from '../utils/formatters';

export function OrdersPage() {
  const { user, hasRole } = useAuth();
  const [orders, setOrders] = useState([]);
  const [shippingForm, setShippingForm] = useState({});

  useEffect(() => {
    orderApi.getAll().then((d) => setOrders(d.orders)).catch(console.error);
  }, []);

  const handlePay = async (orderId) => {
    try {
      const { url } = await orderApi.checkout(orderId);
      if (url) window.location.href = url;
    } catch {
      await orderApi.mockPay(orderId);
      const d = await orderApi.getAll();
      setOrders(d.orders);
    }
  };

  const handleShipping = async (orderId) => {
    const form = shippingForm[orderId];
    if (!form?.carrier || !form?.trackingNumber) return;
    await orderApi.updateShipping(orderId, form);
    const d = await orderApi.getAll();
    setOrders(d.orders);
  };

  const handleConfirmDelivery = async (orderId) => {
    await orderApi.confirmDelivery(orderId);
    const d = await orderApi.getAll();
    setOrders(d.orders);
  };

  const statusLabel = (s) => s.replace(/_/g, ' ');

  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <h1 className="font-serif text-3xl">Orders</h1>
      <p className="mt-2 text-muted">{hasRole('seller') ? 'Manage sales and shipping' : 'Your purchases and invoices'}</p>

      <div className="mt-8 space-y-4">
        {orders.map((order) => (
          <div key={order._id} className="rounded-lg border border-ink/10 bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-muted">{order.invoiceNumber}</p>
                <h3 className="mt-1 font-serif text-xl">{order.listingId?.title}</h3>
                <p className="mt-1 text-sm text-muted">{formatDate(order.createdAt)} · <span className="capitalize">{statusLabel(order.status)}</span></p>
              </div>
              <p className="font-serif text-2xl text-gold">{formatCurrency(order.amount)}</p>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {order.status === 'pending_payment' && (order.buyerId?._id || order.buyerId)?.toString() === user?._id?.toString() && (
                <button onClick={() => handlePay(order._id)} className="rounded bg-gold px-4 py-2 text-ink hover:bg-gold-dark">
                  Pay Now
                </button>
              )}
              {order.status === 'paid' && hasRole('seller', 'admin') && (order.sellerId?._id || order.sellerId)?.toString() === user?._id?.toString() && (
                <div className="flex flex-wrap gap-2 items-end">
                  <input placeholder="Carrier" value={shippingForm[order._id]?.carrier || ''} onChange={(e) => setShippingForm({ ...shippingForm, [order._id]: { ...shippingForm[order._id], carrier: e.target.value } })} className="rounded border px-3 py-2 text-sm" />
                  <input placeholder="Tracking #" value={shippingForm[order._id]?.trackingNumber || ''} onChange={(e) => setShippingForm({ ...shippingForm, [order._id]: { ...shippingForm[order._id], trackingNumber: e.target.value } })} className="rounded border px-3 py-2 text-sm" />
                  <button onClick={() => handleShipping(order._id)} className="rounded bg-ink px-4 py-2 text-sm text-white">Mark Shipped</button>
                </div>
              )}
              {order.status === 'shipped' && (order.buyerId?._id || order.buyerId)?.toString() === user?._id?.toString() && (
                <button onClick={() => handleConfirmDelivery(order._id)} className="rounded bg-green-600 px-4 py-2 text-white text-sm">
                  Confirm Delivery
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
