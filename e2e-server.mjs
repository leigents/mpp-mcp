import { createMcpServer } from './dist/index.js'
import { z } from 'zod'

const server = createMcpServer({
  name: 'e2e-test-server',
  version: '1.0.0',
  methods: [{
    type: 'tempo',
    currency: '0x20c0000000000000000000000000000000000000',
    recipient: '0x742d35Cc6634c0532925a3b844bC9e7595F8fE00',
  }],
  tools: {
    multiply: {
      description: 'Multiply two numbers (paid)',
      inputSchema: z.object({ a: z.number(), b: z.number() }),
      price: { intent: 'charge', amount: '1', currency: 'usd', method: 'tempo' },
      async execute(args) {
        return { result: args.a * args.b }
      },
    },
    freeAdd: {
      description: 'Add two numbers (free)',
      inputSchema: z.object({ a: z.number(), b: z.number() }),
      price: { intent: 'charge', amount: '0', currency: 'usd', method: 'tempo' },
      async execute(args) {
        return { result: args.a + args.b }
      },
    },
  },
  logLevel: 'silent',
})

// STDIO message loop
process.stdin.setEncoding('utf8')
let buf = ''

process.stdin.on('data', (chunk) => {
  buf += chunk
  let newlineIdx
  while ((newlineIdx = buf.indexOf('\n')) !== -1) {
    const line = buf.slice(0, newlineIdx).trim()
    buf = buf.slice(newlineIdx + 1)
    if (!line) continue
    try {
      const req = JSON.parse(line)
      server.handleRequest(req).then((resp) => {
        process.stdout.write(JSON.stringify(resp) + '\n')
      }).catch((err) => {
        process.stdout.write(JSON.stringify({
          jsonrpc: '2.0',
          id: req.id ?? null,
          error: { code: -32603, message: err.message },
        }) + '\n')
      })
    } catch (e) {
      process.stderr.write('Parse error: ' + e.message + '\n')
    }
  }
})

process.stdin.on('end', () => process.exit(0))
