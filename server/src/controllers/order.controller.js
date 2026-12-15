import { asyncHandler } from '../utils/asyncHandler.js';
import * as orderService from '../services/order.service.js';
import { stripe, isStripeConfigured } from '../config/stripe.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

export const getOrders = asyncHandler(async (req, res) => {
  const orders = await orderService.getOrdersForUser(req.user._id, req.user.role);
  res.json({ success: true, orders, demoPayment: env.nodeEnv !== 'production' && !isStripeConfigured() });
});

export const getOrder = asyncHandler(async (req, res) => {
  const order = await orderService.getOrderById(req.params.id, req.user._id, req.user.role);
  res.json({ success: true, order });
});

export const createCheckout = asyncHandler(async (req, res) => {
  const session = await orderService.createCheckoutSession(req.params.id, req.user._id);
  res.json({ success: true, ...session });
});

export const stripeWebhook = async (req, res) => {
  if (!isStripeConfigured()) {
    return res.status(503).json({ error: 'Stripe not configured' });
  }

  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, env.stripe.webhookSecret);
  } catch (err) {
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  await orderService.handleStripeWebhook(event);
  res.json({ received: true });
};

export const mockPay = asyncHandler(async (req, res) => {
  if (env.nodeEnv === 'production' || isStripeConfigured()) {
    throw new AppError('Demo payments unavailable', 403, 'FORBIDDEN');
  }
  const order = await orderService.completePayment(req.params.id, req.user._id);
  res.json({ success: true, order });
});
