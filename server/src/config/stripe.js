import Stripe from 'stripe';
import { env } from './env.js';

export const stripe = env.stripe.secretKey && env.stripe.secretKey !== 'sk_test_your_stripe_secret'
  ? new Stripe(env.stripe.secretKey)
  : null;

export function isStripeConfigured() {
  return Boolean(stripe);
}
