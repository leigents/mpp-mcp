/**
 * PaidTool - wraps a tool with MPP payment enforcement
 */

import type {
  PaidToolDefinition,
  ToolPriceConfig,
  PaymentCredential,
  PaymentChallenge,
} from '../types.js'
import {
  buildChallenge,
  generateChallengeId,
} from './challengeBuilder.js'
import { verifyCredential } from './credentialVerifier.js'

export interface ToolCallResult {
  success: boolean
  result?: unknown
  error?: string
  paymentRequired?: {
    challenges: PaymentChallenge[]
  }
}

export class PaidTool {
  public readonly name: string
  public readonly definition: PaidToolDefinition
  private priceConfig: ToolPriceConfig
  private challengeStore = new Map<string, PaymentChallenge>() // challengeId -> challenge

  constructor(name: string, definition: PaidToolDefinition) {
    this.name = name
    this.definition = definition
    this.priceConfig = definition.price
  }

  /**
   * Get the price config for this tool
   */
  getPrice(): ToolPriceConfig {
    return this.priceConfig
  }

  /**
   * Update price config (e.g. from server-level method defaults)
   */
  applyDefaults(defaults: { currency?: string; recipient?: string }) {
    if (defaults.currency && !this.priceConfig.currency.includes(defaults.currency)) {
      this.priceConfig = {
        ...this.priceConfig,
        currency: defaults.currency,
      }
    }
    // recipient is per-call, not set from defaults here
  }

  /**
   * Issue a new payment challenge for this tool
   */
  issueChallenge(): PaymentChallenge {
    const challenge = buildChallenge(this.name, this.priceConfig)
    this.challengeStore.set(challenge.id, challenge)
    return challenge
  }

  /**
   * Get a stored challenge by ID
   */
  getChallenge(challengeId: string): PaymentChallenge | undefined {
    return this.challengeStore.get(challengeId)
  }

  /**
   * Consume a challenge (remove from store after use)
   */
  consumeChallenge(challengeId: string): PaymentChallenge | undefined {
    const challenge = this.challengeStore.get(challengeId)
    this.challengeStore.delete(challengeId)
    return challenge
  }

  /**
   * Verify a payment credential against the challenge
   */
  async verifyPayment(credential: PaymentCredential): Promise<boolean> {
    const challenge = this.getChallenge(credential.challenge.id)
    if (!challenge) {
      return false
    }

    const result = await verifyCredential(credential, challenge)
    if (result.valid) {
      this.consumeChallenge(credential.challenge.id)
    }
    return result.valid
  }

  /**
   * Handle a tool call, enforcing payment
   *
   * Returns:
   * - { success: true, result: ... } if payment verified
   * - { success: false, paymentRequired: { challenges: [...] } } if no/ invalid payment
   * - { success: false, error: '...' } on execution error
   */
  async handleCall(
    args: unknown,
    credential?: PaymentCredential
  ): Promise<ToolCallResult> {
    const challenge = this.issueChallenge()

    // If no credential provided, return payment challenge
    if (!credential) {
      return {
        success: false,
        paymentRequired: { challenges: [challenge] },
      }
    }

    // Verify the credential
    const isValid = await this.verifyPayment(credential)
    if (!isValid) {
      // Challenge again with a new challenge ID
      const newChallenge = this.issueChallenge()
      return {
        success: false,
        paymentRequired: { challenges: [newChallenge] },
      }
    }

    // Execute the tool
    try {
      const result = await this.definition.execute(args)
      return { success: true, result }
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : String(err),
      }
    }
  }
}

/**
 * Extract credential from MCP _meta field
 */
export function extractCredential(meta: Record<string, unknown> | undefined): PaymentCredential | null {
  if (!meta) return null

  const credential = meta['org.paymentauth/credential']
  if (!credential || typeof credential !== 'object') return null

  const c = credential as Record<string, unknown>

  return {
    challenge: c.challenge as { id: string },
    source: c.source as string,
    payload: c.payload as {
      signature?: string
      txHash?: string
      paymentIntentId?: string
      sharedPaymentToken?: string
    },
  }
}
