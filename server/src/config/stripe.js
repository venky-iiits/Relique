import Stripe from 'stripe';
import { env } from './env.js';

export const stripe = env.stripe.secretKey
  ? new Stripe(env.stripe.secretKey)
  : null;

export function isStripeConfigured() {
  return Boolean(stripe);
}
