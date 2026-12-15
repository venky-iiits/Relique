import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { Auction } from '../models/Auction.js';
import { AppError } from '../utils/AppError.js';
import { stripe, isStripeConfigured } from '../config/stripe.js';
import { env } from '../config/env.js';
import * as notificationService from './notification.service.js';

function generateInvoiceNumber() {
  return `INV-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export async function createOrderFromAuction(auction) {
  const existing = await Order.findOne({ auctionId: auction._id });
  if (existing) return existing;

  const order = await Order.create({
    auctionId: auction._id,
    listingId: auction.listingId,
    buyerId: auction.winnerId,
    sellerId: auction.sellerId,
    amount: auction.winningBid,
    status: 'pending_payment',
    invoiceNumber: generateInvoiceNumber(),
  });

  return order;
}

export async function getOrdersForUser(userId, role) {
  const filter = role === 'seller' ? { $or: [{ sellerId: userId }, { buyerId: userId }] } : { buyerId: userId };
  return Order.find(filter)
    .populate('listingId', 'title images')
    .populate('auctionId', 'state endTime')
    .sort({ createdAt: -1 });
}

export async function getOrderById(orderId, userId, role) {
  const order = await Order.findById(orderId)
    .populate('listingId', 'title images description')
    .populate('buyerId', 'email profile')
    .populate('sellerId', 'email profile')
    .populate('auctionId');

  if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');

  const isParty =
    order.buyerId._id.toString() === userId.toString() ||
    order.sellerId._id.toString() === userId.toString() ||
    role === 'admin';

  if (!isParty) throw new AppError('Not authorized', 403, 'FORBIDDEN');
  return order;
}

export async function createCheckoutSession(orderId, userId) {
  if (!isStripeConfigured()) {
    throw new AppError('Stripe is not configured', 503, 'STRIPE_NOT_CONFIGURED');
  }

  const order = await Order.findById(orderId).populate('listingId', 'title');
  if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
  if (order.buyerId.toString() !== userId.toString()) {
    throw new AppError('Not authorized', 403, 'FORBIDDEN');
  }
  if (order.status !== 'pending_payment') {
    throw new AppError('Order is not pending payment', 400, 'INVALID_ORDER_STATUS');
  }

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    payment_method_types: ['card'],
    line_items: [
      {
        price_data: {
          currency: order.currency.toLowerCase(),
          product_data: {
            name: order.listingId?.title || 'Auction Item',
            description: `Invoice ${order.invoiceNumber}`,
          },
          unit_amount: Math.round(order.amount * 100),
        },
        quantity: 1,
      },
    ],
    metadata: { orderId: order._id.toString() },
    success_url: `${env.stripe.successUrl}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: env.stripe.cancelUrl,
  });

  await Payment.create({
    orderId: order._id,
    stripeSessionId: session.id,
    amount: order.amount,
    currency: order.currency,
    status: 'pending',
  });

  return { sessionId: session.id, url: session.url };
}

export async function completePayment(orderId, buyerId) {
  const now = new Date();
  const key = { _id: orderId, buyerId };
  const updated = await Order.findOneAndUpdate(
    { ...key, status: 'pending_payment' },
    { status: 'completed', paidAt: now, completedAt: now },
    { new: true }
  );
  const order = updated || await Order.findOne({ ...key, status: 'completed' });
  if (!order) throw new AppError('Order unavailable for payment', 404, 'NOT_FOUND');

  // A retry can finish the auction update after an interrupted request.
  await Auction.updateOne({ _id: order.auctionId, state: 'PAYMENT_PENDING' }, { state: 'COMPLETED' });
  if (updated) {
    await Promise.all([order.sellerId, order.buyerId].map(userId =>
      notificationService.createNotification({
        userId, type: 'payment_received', title: 'Order completed',
        message: `Payment confirmed for invoice ${order.invoiceNumber}.`,
        payload: { orderId: order._id },
      })
    ));
  }
  return order;
}

export async function handleStripeWebhook(event) {
  if (event.type !== 'checkout.session.completed') return;
  const session = event.data.object;
  if (session.payment_status !== 'paid' || !session.metadata?.orderId || !session.id) return;
  const payment = await Payment.findOne({ stripeSessionId: session.id, orderId: session.metadata.orderId });
  if (!payment) return;
  const order = await Order.findById(payment.orderId);
  if (!order || session.amount_total !== Math.round(order.amount * 100) ||
      session.currency !== order.currency.toLowerCase()) return;
  await completePayment(order.id, order.buyerId);
  await Payment.updateOne({ _id: payment.id }, {
    status: 'completed', stripePaymentIntentId: session.payment_intent,
  });
}
