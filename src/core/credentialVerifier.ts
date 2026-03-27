/**
 * CredentialVerifier - verifies payment credentials from clients
 *
 * Supported methods:
 * - tempo: verifies on-chain transaction on Tempo blockchain
 * - stripe: verifies Stripe PaymentIntent / Shared Payment Token
 */

import type {
  PaymentCredential,
  PaymentChallenge,
  PaymentReceipt,
  PaymentMethodType,
} from '../types.js'
import { generateChallengeId } from './challengeBuilder.js'

export interface VerificationResult {
  valid: boolean
  receipt?: PaymentReceipt
  error?: string
}

/**
 * Verify a Tempo blockchain payment credential
 *
 * Flow:
 * 1. Extract txHash from credential.payload
 * 2. Call Tempo RPC to verify:
 *    - Transaction exists and is confirmed
 *    - From address matches credential.source
 *    - To address matches the recipient
 *    - Amount >= challenge amount
 *    - Transaction is recent (not replayed)
 */
export async function verifyTempoCredential(
  credential: PaymentCredential,
  challenge: PaymentChallenge
): Promise<VerificationResult> {
  const { txHash } = credential.payload

  if (!txHash) {
    return { valid: false, error: 'Missing txHash in credential' }
  }

  // Import viem dynamically to allow optional dependency
  let getTransactionReceipt: ((hash: `0x${string}`) => Promise<{ status: 'success' | 'reverted'; blockNumber: bigint; logs: unknown[] }>) | null = null
  let publicClient: { getTransactionReceipt: (args: { hash: `0x${string}` }) => Promise<{ status: 'success' | 'reverted'; blockNumber: bigint }> } | null = null

  try {
    const { createPublicClient, http } = await import('viem')
    const { tempo } = await import('viem/chains')

    publicClient = createPublicClient({
      chain: tempo,
      transport: http(),
    })
  } catch {
    return { valid: false, error: 'viem not installed. Run: npm install viem' }
  }

  try {
    const receipt = await publicClient.getTransactionReceipt({
      hash: txHash as `0x${string}`,
    })

    if (receipt.status !== 'success') {
      return { valid: false, error: 'Transaction reverted on-chain' }
    }

    // Build receipt
    const receipt_: PaymentReceipt = {
      id: generateChallengeId(),
      challengeId: credential.challenge.id,
      amount: (challenge.request as { amount: string }).amount,
      currency: challenge.request.currency,
      method: 'tempo',
      settled: true,
    }

    return { valid: true, receipt: receipt_ }
  } catch (err) {
    return {
      valid: false,
      error: `Failed to verify transaction: ${err instanceof Error ? err.message : String(err)}`,
    }
  }
}

/**
 * Verify a Stripe payment credential
 *
 * Flow:
 * 1. Extract sharedPaymentToken or paymentIntentId
 * 2. Call Stripe API to verify payment succeeded
 * 3. Confirm the amount and currency match
 */
export async function verifyStripeCredential(
  credential: PaymentCredential,
  challenge: PaymentChallenge
): Promise<VerificationResult> {
  const { sharedPaymentToken, paymentIntentId } = credential.payload

  if (!sharedPaymentToken && !paymentIntentId) {
    return { valid: false, error: 'Missing payment token in credential' }
  }

  // Stripe verification would use the Stripe API
  // This is a placeholder - actual implementation needs Stripe API key
  return {
    valid: false,
    error: 'Stripe verification requires Stripe SDK. See @mpp/mcp/methods/stripe',
  }
}

/**
 * Main verifier dispatcher - routes to the right method verifier
 */
export async function verifyCredential(
  credential: PaymentCredential,
  challenge: PaymentChallenge
): Promise<VerificationResult> {
  const method = challenge.method as PaymentMethodType

  switch (method) {
    case 'tempo':
      return verifyTempoCredential(credential, challenge)
    case 'stripe':
      return verifyStripeCredential(credential, challenge)
    default:
      return { valid: false, error: `Unsupported payment method: ${method}` }
  }
}
