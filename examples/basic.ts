/**
 * Basic example - a paid translation MCP server
 *
 * Run:
 *   npm run build
 *   node dist/examples/basic.js
 *
 * Or directly with ts-node/esm:
 *   npx tsx examples/basic.ts
 */

import { createMcpServer } from '../src/index.js'
import { z } from 'zod'

const server = createMcpServer({
  name: 'paid-translation',
  version: '1.0.0',
  methods: [
    {
      type: 'tempo',
      currency: 'usd',
      // Replace with your Tempo wallet address
      recipient: process.env.MCP_RECIPIENT ?? '0x742d35Cc6634c0532925a3b844bC9e7595F8fE00',
    },
  ],
  tools: {
    translate: {
      description: 'Translate text from one language to another. Returns the translated text.',
      inputSchema: z.object({
        text: z.string().describe('The text to translate'),
        sourceLang: z.string().default('en').describe('Source language code (e.g. en, zh, es)'),
        targetLang: z.string().describe('Target language code (e.g. en, zh, es)'),
      }),
      price: {
        intent: 'charge',
        amount: '1',     // $0.01 per call
        currency: 'usd',
        method: 'tempo',
      },
      async execute({ text, sourceLang, targetLang }) {
        // === YOUR BUSINESS LOGIC HERE ===
        // In a real app, you'd call Google Translate, DeepL, etc.
        const translated = `[${sourceLang}→${targetLang}] ${text}`

        return {
          original: text,
          translated,
          sourceLang,
          targetLang,
          model: 'demo-v1',
        }
      },
    },

    summarize: {
      description: 'Summarize a long text into a concise summary.',
      inputSchema: z.object({
        text: z.string().describe('The text to summarize'),
        maxLength: z.number().default(100).describe('Maximum summary length in words'),
      }),
      price: {
        intent: 'charge',
        amount: '5',     // $0.05 per call
        currency: 'usd',
        method: 'tempo',
      },
      async execute({ text, maxLength }) {
        // Simple demo: just truncate
        const words = text.split(' ')
        const summary = words.slice(0, maxLength).join(' ') + (words.length > maxLength ? '...' : '')
        return { summary, originalLength: words.length, summaryLength: summary.split(' ').length }
      },
    },
  },
  logLevel: 'info',
})

// Start with STDIO transport (standard for MCP)
server.start()

// Keep alive - stdin adapter handles the rest
await new Promise(() => {})
