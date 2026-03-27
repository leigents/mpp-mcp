/**
 * @mpp/mcp - Type definitions
 */

// MCP JSON-RPC error code for payment required
export const PAYMENT_REQUIRED_CODE = -32042

// Payment intent types
export type IntentType = 'charge' | 'session'

// Payment method types
export type PaymentMethodType = 'tempo' | 'stripe' | 'lightning' | 'card' | 'custom'

// Currency codes
export type Currency = 'usd' | 'eur' | 'gbp' | string

// Challenge object (what gets sent to client)
export interface PaymentChallenge {
  id: string
  method: PaymentMethodType
  intent: IntentType
  request: ChargeRequest | SessionRequest
  expires?: number // Unix timestamp
}

// Charge (one-time payment) request
export interface ChargeRequest {
  amount: string // String of digits in smallest unit (cents for USD)
  currency: Currency
  recipient: string
  description?: string
}

// Session (streaming payment) request
export interface SessionRequest {
  setupAmount: string   // Amount to open session
  perCallAmount?: string // Amount per tool call (optional, can be dynamic)
  currency: Currency
  recipient: string
  description?: string
  maxTotal?: string // Maximum session spend
}

// Credential (proof of payment from client)
export interface PaymentCredential {
  challenge: { id: string }
  source: string
  payload: {
    signature?: string
    txHash?: string
    // Stripe-specific
    paymentIntentId?: string
    sharedPaymentToken?: string
  }
}

// Receipt (returned with successful response)
export interface PaymentReceipt {
  id: string
  challengeId: string
  amount: string
  currency: Currency
  method: PaymentMethodType
  settled: boolean
}

// Per-tool pricing config
export interface ToolPriceConfig {
  intent: IntentType
  amount: string
  currency: Currency
  method: PaymentMethodType
  description?: string
  perCallAmount?: string // For session intents
  maxTotal?: string     // For session intents
}

// A paid MCP tool definition
export interface PaidToolDefinition {
  description: string
  inputSchema: object // Zod schema or JSON Schema
  price: ToolPriceConfig
  execute: (args: unknown) => Promise<unknown>
}

// Server config
export interface MppMcpServerConfig {
  name: string
  version: string
  methods: PaymentMethodInstance[]
  tools: Record<string, PaidToolDefinition>
  logLevel?: 'debug' | 'info' | 'warn' | 'error' | 'silent'
}

// Payment method instance (configured method ready to use)
export interface PaymentMethodInstance {
  type: PaymentMethodType
  currency?: string // Default currency for this method
  recipient?: string // Default recipient address
  // Method-specific config
  tempoConfig?: TempoConfig
  stripeConfig?: StripeConfig
}

export interface TempoConfig {
  chainId?: number
  rpcUrl?: string
}

export interface StripeConfig {
  stripeAccountId?: string // Connected account for receiving payments
  publishableKey?: string
}

// MCP error response with payment challenge
export interface McpPaymentError {
  code: typeof PAYMENT_REQUIRED_CODE
  message: string
  data: {
    challenges: PaymentChallenge[]
  }
}

// Session state for session intents
export interface Session {
  id: string
  toolName: string
  clientAddress: string
  setupTxHash?: string
  callCount: number
  totalPaid: string
  maxTotal?: string
  expiresAt: number
  challengeId: string
}
