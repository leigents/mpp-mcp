/**
 * Tempo payment method for @mpp/mcp
 */

import type { PaymentMethodInstance, TempoConfig } from '../types.js'

export interface TempoMethodOptions {
  currency?: string
  recipient?: string
  chain?: TempoConfig
}

export function tempoMethod(options: TempoMethodOptions = {}): PaymentMethodInstance {
  const {
    currency = '0x20c0000000000000000000000000000000000000',
    recipient,
    chain,
  } = options

  return {
    type: 'tempo',
    currency,
    recipient,
    tempoConfig: chain,
  }
}

export function getDefaultTempoRpc(): string {
  return 'https://testnet.tempo.xyz/rpc'
}
