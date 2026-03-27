/**
 * ChallengeBuilder - builds MCP -32042 payment challenge responses
 */

import { randomBytes } from 'crypto'
import type {
  PaymentChallenge,
  ToolPriceConfig,
  McpPaymentError,
} from '../types.js'

// MCP JSON-RPC error code for payment required
export const PAYMENT_REQUIRED_CODE = -32042

/**
 * Generate a unique challenge ID
 */
export function generateChallengeId(): string {
  return `ch_${randomBytes(16).toString('hex')}`
}

/**
 * Build a PaymentChallenge from a tool's price config
 */
export function buildChallenge(
  toolName: string,
  priceConfig: ToolPriceConfig,
  challengeId?: string
): PaymentChallenge {
  const id = challengeId ?? generateChallengeId()

  if (priceConfig.intent === 'session') {
    return {
      id,
      method: priceConfig.method,
      intent: 'session',
      request: {
        setupAmount: priceConfig.amount,
        perCallAmount: priceConfig.perCallAmount,
        currency: priceConfig.currency,
        recipient: '', // Filled in by method
        description: priceConfig.description,
        maxTotal: priceConfig.maxTotal,
      },
    }
  }

  // charge intent
  return {
    id,
    method: priceConfig.method,
    intent: 'charge',
    request: {
      amount: priceConfig.amount,
      currency: priceConfig.currency,
      recipient: '', // Filled in by method
      description: priceConfig.description,
    },
  }
}

/**
 * Build an MCP JSON-RPC error response for a payment challenge
 */
export function buildMcpPaymentError(
  requestId: number | string | null,
  challenges: PaymentChallenge[]
): { jsonrpc: '2.0'; id: number | string | null; error: McpPaymentError } {
  return {
    jsonrpc: '2.0',
    id: requestId ?? null,
    error: {
      code: PAYMENT_REQUIRED_CODE as typeof PAYMENT_REQUIRED_CODE,
      message: 'Payment Required',
      data: { challenges },
    },
  }
}
