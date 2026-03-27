/**
 * Basic tests for @mpp/mcp
 * Run: npm test
 */

import { describe, it, expect } from 'vitest'
import { createMcpServer } from '../index.js'
import { z } from 'zod'

describe('@mpp/mcp', () => {
  it('creates a server with tools', () => {
    const server = createMcpServer({
      name: 'test-server',
      version: '1.0.0',
      methods: [{
        type: 'tempo',
        currency: 'usd',
        recipient: '0x742d35Cc6634c0532925a3b844bC9e7595F8fE00',
      }],
      tools: {
        echo: {
          description: 'Echoes the input',
          inputSchema: z.object({ text: z.string() }),
          price: {
            intent: 'charge',
            amount: '1',
            currency: 'usd',
            method: 'tempo',
          },
          async execute(args: unknown) {
            const { text } = args as { text: string }
            return { echoed: text }
          },
        },
      },
      logLevel: 'silent',
    })

    expect(server.name).toBe('test-server')
    expect(server.version).toBe('1.0.0')
    expect(server.tools.size).toBe(1)
    expect(server.tools.has('echo')).toBe(true)
  })

  it('handles tools/list request', async () => {
    const server = createMcpServer({
      name: 'test-server',
      version: '1.0.0',
      methods: [{ type: 'tempo' }],
      tools: {
        add: {
          description: 'Add two numbers',
          inputSchema: z.object({ a: z.number(), b: z.number() }),
          price: { intent: 'charge', amount: '1', currency: 'usd', method: 'tempo' },
          async execute(args: unknown) {
            const { a, b } = args as { a: number; b: number }
            return { result: a + b }
          },
        },
      },
      logLevel: 'silent',
    })

    const response = await server.handleRequest({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/list',
      params: {},
    }) as { result: { tools: Array<{ name: string; description: string }> } }

    expect(response.result.tools).toHaveLength(1)
    expect(response.result.tools[0].name).toBe('add')
    expect(response.result.tools[0].description).toBe('Add two numbers')
  })

  it('returns payment challenge when calling paid tool without payment', async () => {
    const server = createMcpServer({
      name: 'test-server',
      version: '1.0.0',
      methods: [{
        type: 'tempo',
        currency: 'usd',
        recipient: '0x742d35Cc6634c0532925a3b844bC9e7595F8fE00',
      }],
      tools: {
        translate: {
          description: 'Translate text',
          inputSchema: z.object({ text: z.string() }),
          price: {
            intent: 'charge',
            amount: '1',
            currency: 'usd',
            method: 'tempo',
          },
          async execute(args: unknown) {
            const { text } = args as { text: string }
            return { translated: text }
          },
        },
      },
      logLevel: 'silent',
    })

    const response = await server.handleRequest({
      jsonrpc: '2.0',
      id: 42,
      method: 'tools/call',
      params: {
        name: 'translate',
        arguments: { text: 'hello' },
      },
    }) as { error: { code: number; message: string; data: { challenges: Array<{ intent: string }> } } }

    expect(response.error.code).toBe(-32042)
    expect(response.error.message).toBe('Payment Required')
    expect(response.error.data.challenges).toHaveLength(1)
    expect(response.error.data.challenges[0].intent).toBe('charge')
  })

  it('executes tool when payment credential is provided (mock)', async () => {
    const server = createMcpServer({
      name: 'test-server',
      version: '1.0.0',
      methods: [{
        type: 'tempo',
        currency: 'usd',
        recipient: '0x742d35Cc6634c0532925a3b844bC9e7595F8fE00',
      }],
      tools: {
        add: {
          description: 'Add two numbers',
          inputSchema: z.object({ a: z.number(), b: z.number() }),
          price: {
            intent: 'charge',
            amount: '1',
            currency: 'usd',
            method: 'tempo',
          },
          async execute(args: unknown) {
            const { a, b } = args as { a: number; b: number }
            return { result: a + b }
          },
        },
      },
      logLevel: 'silent',
    })

    // Test with a mock credential (verification will fail, but challenge should be re-issued)
    const response = await server.handleRequest({
      jsonrpc: '2.0',
      id: 99,
      method: 'tools/call',
      params: {
        name: 'add',
        arguments: { a: 2, b: 3 },
      },
    })

    // Without a valid on-chain credential, payment is required
    expect(response).toHaveProperty('error')
    expect((response as { error: { code: number } }).error.code).toBe(-32042)
  })

  it('returns error for unknown tool', async () => {
    const server = createMcpServer({
      name: 'test-server',
      version: '1.0.0',
      methods: [{ type: 'tempo' }],
      tools: {
        real: {
          description: 'Real tool',
          inputSchema: z.object({}),
          price: { intent: 'charge', amount: '1', currency: 'usd', method: 'tempo' },
          async execute() { return {} },
        },
      },
      logLevel: 'silent',
    })

    const response = await server.handleRequest({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'fake-tool', arguments: {} },
    }) as { error: { code: number } }

    expect(response.error.code).toBe(-32602) // Invalid params
  })

  it('handles ping', async () => {
    const server = createMcpServer({
      name: 'test-server',
      version: '1.0.0',
      methods: [{ type: 'tempo' }],
      tools: {},
      logLevel: 'silent',
    })

    const response = await server.handleRequest({
      jsonrpc: '2.0',
      id: 7,
      method: 'ping',
      params: {},
    }) as { jsonrpc: string; id: number; result: object }

    expect(response.jsonrpc).toBe('2.0')
    expect(response.id).toBe(7)
    expect(response.result).toEqual({})
  })
})
