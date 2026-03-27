/**
 * createServer - Main entry point for @mpp/mcp
 *
 * Creates an MCP server where every tool can have its own payment config.
 * Payment enforcement is automatic - no payment = -32042 challenge response.
 */

import type {
  MppMcpServerConfig,
  PaidToolDefinition,
  PaymentChallenge,
  PaymentCredential,
} from '../types.js'
import { PaidTool, extractCredential } from './paidTool.js'
import { buildMcpPaymentError, PAYMENT_REQUIRED_CODE } from './challengeBuilder.js'
import { SessionManager } from './sessionManager.js'

export interface McpServerInstance {
  readonly name: string
  readonly version: string
  readonly tools: Map<string, PaidTool>

  /**
   * Start the MCP server (stdio or HTTP mode)
   */
  start(): Promise<void>

  /**
   * Handle an incoming MCP JSON-RPC request
   * Returns the JSON-RPC response (or array of responses for batch)
   */
  handleRequest(request: unknown): Promise<unknown>

  /**
   * List all tools (for debugging)
   */
  listTools(): Array<{ name: string; description: string; paid: boolean }>

  /**
   * Get the MCP manifest (tools list as MCP resources)
   */
  getManifest(): object

  /**
   * Stop the server
   */
  stop(): void
}

interface JsonRpcRequest {
  jsonrpc: '2.0'
  id: number | string | null
  method: string
  params?: Record<string, unknown>
}

interface JsonRpcResponse {
  jsonrpc: '2.0'
  id: number | string | null
  result?: unknown
  error?: {
    code: number
    message: string
    data?: unknown
  }
}

function log(level: 'debug' | 'info' | 'warn' | 'error' | 'silent', msg: string, ...args: unknown[]) {
  if (level === 'silent') return
  const fn = console[level] ?? console.log
  fn(`[@mpp/mcp] ${msg}`, ...args)
}

export function createMcpServer(config: MppMcpServerConfig): McpServerInstance {
  const { name, version, methods, tools: toolDefs, logLevel = 'info' } = config

  // Build the paid tools map
  const paidTools = new Map<string, PaidTool>()
  for (const [toolName, def] of Object.entries(toolDefs)) {
    paidTools.set(toolName, new PaidTool(toolName, def))
  }

  // Apply server-level method defaults to tools
  const defaultMethod = methods[0]
  if (defaultMethod) {
    for (const tool of paidTools.values()) {
      tool.applyDefaults({
        currency: defaultMethod.currency,
        recipient: defaultMethod.recipient,
      })
    }
  }

  // Session manager for session intents
  const sessionManager = new SessionManager()

  // Track open sessions: clientAddress -> toolName -> sessionId
  const openSessions = new Map<string, Map<string, string>>()

  /**
   * Get the recipient address for a payment method
   */
  function getRecipient(methodType: string): string {
    const method = methods.find((m) => m.type === methodType)
    return method?.recipient ?? ''
  }

  /**
   * Build a payment challenge with the server's configured recipient
   */
  function buildChallengeWithRecipient(
    toolName: string,
    priceConfig: { intent: string; amount: string; currency: string; method: string; description?: string; perCallAmount?: string; maxTotal?: string }
  ): PaymentChallenge {
    const method = methods.find((m) => m.type === priceConfig.method)
    const recipient = method?.recipient ?? ''

    const challenge = toolPaid(toolName).issueChallenge()

    // Inject recipient into challenge request
    if (challenge.request && 'recipient' in challenge.request) {
      (challenge.request as { recipient: string }).recipient = recipient
    }

    return challenge
  }

  /**
   * Get a paid tool by name
   */
  function toolPaid(name: string): PaidTool {
    const tool = paidTools.get(name)
    if (!tool) {
      throw new Error(`Tool not found: ${name}`)
    }
    return tool
  }

  /**
   * Handle MCP tools/call request
   */
  async function handleToolsCall(
    id: number | string | null,
    params: Record<string, unknown>
  ): Promise<JsonRpcResponse> {
    const toolName = params.name as string
    const args = params.arguments as Record<string, unknown> | undefined
    const meta = params._meta as Record<string, unknown> | undefined

    if (!toolPaid) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: `Unknown tool: ${toolName}` },
      }
    }

    let tool: PaidTool
    try {
      tool = toolPaid(toolName)
    } catch {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: `Unknown tool: ${toolName}` },
      }
    }

    const priceConfig = tool.getPrice()

    // For SESSION intent: check if client has an open session
    if (priceConfig.intent === 'session') {
      const credential = extractCredential(meta)
      const clientAddress = credential?.source ?? ''

      if (clientAddress) {
        const existingSession = sessionManager.getSession(clientAddress, toolName)
        if (existingSession) {
          // Session active, execute tool and record payment
          try {
            const result = await tool.definition.execute(args ?? {})
            sessionManager.recordCall(existingSession.id, priceConfig.perCallAmount ?? '0')
            return {
              jsonrpc: '2.0',
              id,
              result: {
                content: [
                  {
                    type: 'text' as const,
                    text: JSON.stringify(result),
                  },
                ],
              },
            }
          } catch (err) {
            return {
              jsonrpc: '2.0',
              id,
              error: { code: -32603, message: err instanceof Error ? err.message : String(err) },
            }
          }
        }
      }

      // No session - issue session setup challenge
      const challenge = buildChallengeWithRecipient(toolName, priceConfig)
      const resp = buildMcpPaymentError(id, [challenge])

      // After client sets up session, we'd create the session
      // For now, return the challenge
      return {
        jsonrpc: '2.0',
        id,
        error: {
          code: PAYMENT_REQUIRED_CODE,
          message: 'Payment Required - session setup required',
          data: { challenges: [challenge] },
        },
      }
    }

    // CHARGE intent: standard per-call payment
    const credential = extractCredential(meta)
    const result = await tool.handleCall(args ?? {}, credential ?? undefined)

    if (!result.success) {
      if (result.paymentRequired) {
        // Inject recipient into each challenge
        for (const ch of result.paymentRequired.challenges) {
          if ('recipient' in ch.request) {
            ;(ch.request as { recipient: string }).recipient = getRecipient(ch.method)
          }
        }
        return {
          jsonrpc: '2.0',
          id,
          error: {
            code: PAYMENT_REQUIRED_CODE,
            message: 'Payment Required',
            data: { challenges: result.paymentRequired.challenges },
          },
        }
      }
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: result.error ?? 'Tool execution failed' },
      }
    }

    return {
      jsonrpc: '2.0',
      id,
      result: {
        content: [
          {
            type: 'text' as const,
            text: typeof result.result === 'string'
              ? result.result
              : JSON.stringify(result.result),
          },
        ],
      },
    }
  }

  /**
   * Handle MCP tools/list request
   */
  function handleToolsList(
    id: number | string | null
  ): JsonRpcResponse {
    const toolList = Array.from(paidTools.entries()).map(([toolName, tool]) => ({
      name: toolName,
      description: tool.definition.description,
      inputSchema: tool.definition.inputSchema,
    }))

    return {
      jsonrpc: '2.0',
      id,
      result: { tools: toolList },
    }
  }

  /**
   * Main request handler - dispatch by method
   */
  async function handleJsonRpcRequest(
    request: JsonRpcRequest
  ): Promise<JsonRpcResponse> {
    const { method, id, params } = request

    log(logLevel, `<-- ${method}`, id)

    try {
      switch (method) {
        case 'tools/list':
          return handleToolsList(id)

        case 'tools/call':
          return await handleToolsCall(id, (params as Record<string, unknown>) ?? {})

        case 'initialize':
          return {
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion: '2024-11-05',
              capabilities: {
                tools: {},
              },
              serverInfo: { name, version },
            },
          }

        case 'ping':
          return { jsonrpc: '2.0', id, result: {} }

        default:
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32601, message: `Method not found: ${method}` },
          }
      }
    } catch (err) {
      log('error', `Error handling ${method}:`, err)
      return {
        jsonrpc: '2.0',
        id,
        error: {
          code: -32603,
          message: err instanceof Error ? err.message : String(err),
        },
      }
    }
  }

  // Public instance
  const instance: McpServerInstance = {
    get name() { return name },
    get version() { return version },
    get tools() { return paidTools },

    start: async () => {
      log(logLevel, `Starting @mpp/mcp server: ${name} v${version}`)
      log(logLevel, `Tools: ${Array.from(paidTools.keys()).join(', ')}`)
      log(logLevel, `Methods: ${methods.map((m) => m.type).join(', ')}`)
    },

    handleRequest: async (request) => {
      const req = request as JsonRpcRequest | JsonRpcRequest[]

      if (Array.isArray(req)) {
        // Batch request
        const responses = await Promise.all(req.map(handleJsonRpcRequest))
        return responses
      }

      return handleJsonRpcRequest(req)
    },

    listTools() {
      return Array.from(paidTools.entries()).map(([name, tool]) => ({
        name,
        description: tool.definition.description,
        paid: true,
      }))
    },

    getManifest() {
      return {
        name,
        version,
        tools: instance.listTools(),
        methods: methods.map((m) => ({
          type: m.type,
          currency: m.currency,
        })),
      }
    },

    stop() {
      log(logLevel, `Stopping @mpp/mcp server: ${name}`)
      paidTools.clear()
    },
  }

  return instance
}

export { extractCredential } from './paidTool.js'
export { buildMcpPaymentError, PAYMENT_REQUIRED_CODE } from './challengeBuilder.js'
export { SessionManager } from './sessionManager.js'
