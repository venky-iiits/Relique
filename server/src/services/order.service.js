import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { ShippingRecord } from '../models/ShippingRecord.js';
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

export async function handleStripeWebhook(event) {
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    const orderId = session.metadata?.orderId;
    if (!orderId) return;

    const order = await Order.findById(orderId);
    if (!order) return;

    order.status = 'paid';
    order.paidAt = new Date();
    await order.save();

    await Payment.findOneAndUpdate(
      { stripeSessionId: session.id },
      { status: 'completed', stripePaymentIntentId: session.payment_intent }
    );

    await Auction.findByIdAndUpdate(order.auctionId, { state: 'PAID' });

    await notificationService.createNotification({
      userId: order.sellerId,
      type: 'payment_received',
      title: 'Payment received',
      message: `Payment received for order ${order.invoiceNumber}.`,
      payload: { orderId: order._id },
    });

    await notificationService.createNotification({
      userId: order.buyerId,
      type: 'payment_due',
      title: 'Payment confirmed',
      message: 'Your payment was successful. Awaiting shipment.',
      payload: { orderId: order._id },
    });
  }
}

export async function updateShipping(orderId, sellerId, { carrier, trackingNumber, notes }) {
  const order = await Order.findById(orderId);
  if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
  if (order.sellerId.toString() !== sellerId.toString()) {
    throw new AppError('Not authorized', 403, 'FORBIDDEN');
  }
  if (!['paid', 'fulfillment'].includes(order.status)) {
    throw new AppError('Order must be paid before shipping', 400, 'INVALID_ORDER_STATUS');
  }

  const shipping = await ShippingRecord.findOneAndUpdate(
    { orderId },
    {
      carrier,
      trackingNumber,
      notes,
      status: 'shipped',
      shippedAt: new Date(),
      updatedBy: sellerId,
    },
    { upsert: true, new: true }
  );

  order.status = 'shipped';
  await order.save();
  await Auction.findByIdAndUpdate(order.auctionId, { state: 'FULFILLMENT' });

  await notificationService.createNotification({
    userId: order.buyerId,
    type: 'shipped',
    title: 'Your item has shipped',
    message: `Tracking: ${trackingNumber} via ${carrier}`,
    payload: { orderId, trackingNumber, carrier },
  });

  return shipping;
}

export async function confirmDelivery(orderId, buyerId) {
  const order = await Order.findById(orderId);
  if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
  if (order.buyerId.toString() !== buyerId.toString()) {
    throw new AppError('Not authorized', 403, 'FORBIDDEN');
  }

  order.status = 'completed';
  order.completedAt = new Date();
  await order.save();

  await ShippingRecord.findOneAndUpdate(
    { orderId },
    { status: 'delivered', deliveredAt: new Date() }
  );

  await Auction.findByIdAndUpdate(order.auctionId, { state: 'COMPLETED' });

  await notificationService.createNotification({
    userId: order.sellerId,
    type: 'delivered',
    title: 'Delivery confirmed',
    message: `Buyer confirmed delivery for order ${order.invoiceNumber}.`,
    payload: { orderId },
  });

  return order;
}
