/**
 * Stripe payment method for @mpp/mcp
 */

import type { PaymentMethodInstance, StripeConfig } from '../types.js'

export interface StripeMethodOptions {
  currency?: string
  stripeAccountId?: string
  publishableKey?: string
  webhookSecret?: string
}

export function stripeMethod(options: StripeMethodOptions = {}): PaymentMethodInstance {
  const {
    currency = 'usd',
    stripeAccountId,
    publishableKey,
    webhookSecret,
  } = options

  return {
    type: 'stripe',
    currency,
    stripeConfig: {
      stripeAccountId,
      publishableKey,
    },
  }
}
