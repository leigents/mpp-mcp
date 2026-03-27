/**
 * @mpp/mcp - The easiest way to add MPP payments to your MCP server
 *
 * @example
 * ```typescript
 * import { createMcpServer } from '@mpp/mcp'
 * import { z } from 'zod'
 *
 * const server = createMcpServer({
 *   name: 'my-paid-tools',
 *   version: '1.0.0',
 *   methods: [{
 *     type: 'tempo',
 *     currency: 'usd',
 *     recipient: '0x742d35Cc6634c0532925a3b844bC9e7595F8fE00',
 *   }],
 *   tools: {
 *     translate: {
 *       description: 'Translate text between languages',
 *       inputSchema: z.object({
 *         text: z.string(),
 *         targetLang: z.string(),
 *       }),
 *       price: {
 *         intent: 'charge',
 *         amount: '1',    // $0.01
 *         currency: 'usd',
 *         method: 'tempo',
 *       },
 *       async execute({ text, targetLang }) {
 *         return { translated: text.toUpperCase() } // Your logic here
 *       },
 *     },
 *   },
 * })
 *
 * await server.start()
 * ```
 */

// Core
export { createMcpServer } from './core/createServer.js'
export type { McpServerInstance } from './core/createServer.js'
export { extractCredential } from './core/paidTool.js'
export { buildMcpPaymentError, PAYMENT_REQUIRED_CODE } from './core/challengeBuilder.js'
export { SessionManager } from './core/sessionManager.js'

// Types
export type {
  MppMcpServerConfig,
  PaidToolDefinition,
  ToolPriceConfig,
  IntentType,
  PaymentMethodType,
  PaymentChallenge,
  ChargeRequest,
  SessionRequest,
  PaymentCredential,
  PaymentReceipt,
  PaymentMethodInstance,
  TempoConfig,
  StripeConfig,
} from './types.js'

// Adapters
export { startStdioServer } from './adapters/stdio.js'
export { runStdioServer } from './adapters/stdio.js'
export { runStdioServer as run } from './adapters/stdio.js'
