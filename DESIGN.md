# @mpp/mcp — Design Document

## 1. Concept

`@mpp/mcp` is an npm package that makes it trivial to turn any MCP server tool into a paid tool, using the Machine Payments Protocol (MPP) for trustless, wallet-to-wallet settlement.

**Target users:** MCP server authors who want to monetize their tools, or anyone who wants to expose existing APIs/tools as paid MCP endpoints.

**Not for:** People who want to pay for existing MCP services (use mppx directly).

---

## 2. Philosophy

- **Zero blockchain knowledge required** — the user writes TypeScript, the package handles everything else
- **MPP-native** — not an adapter or wrapper hack; built on mppx primitives and MCP SDK
- **Type-safe throughout** — full TypeScript types, Zod schemas for inputs
- **Drop-in compatible** — if you know the MCP SDK, you already know this

---

## 3. API Design

### 3.1 Simplest Usage

```typescript
import { createMcpServer } from '@mpp/mcp'
import { translateTool } from './tools/translate'

const server = createMcpServer({
  name: 'my-translation-server',
  version: '1.0.0',
  tools: {
    translate: translateTool({
      description: 'Translate text between languages',
      inputSchema: z.object({
        text: z.string(),
        targetLang: z.string(),
      }),
      // 💰 $0.01 per call
      price: {
        intent: 'charge',
        amount: '1',       // in cents / smallest unit
        currency: 'usd',
        method: 'tempo',   // or 'stripe'
      },
    }),
  },
})

server.start()
```

### 3.2 With Tempo (stablecoin) recipient config

```typescript
import { createMcpServer } from '@mpp/mcp'
import { tempoMethod } from '@mpp/mcp/methods/tempo'

const server = createMcpServer({
  name: 'paid-tools',
  version: '1.0.0',
  methods: [
    tempoMethod({
      currency: '0x20c0000000000000000000000000000000000000', // pathUSD on Tempo testnet
      recipient: '0x742d35Cc6634c0532925a3b844bC9e7595F8fE00',
    }),
  ],
  tools: {
    // ...
  },
})
```

### 3.3 With Stripe

```typescript
import { stripeMethod } from '@mpp/mcp/methods/stripe'

const server = createMcpServer({
  name: 'paid-tools',
  version: '1.0.0',
  methods: [
    stripeMethod({
      stripeAccountId: 'acct_xxx', // Stripe connected account
    }),
  ],
  tools: {
    // ...
  },
})
```

### 3.4 Session intent (for streaming / per-token)

```typescript
price: {
  intent: 'session',      // pay-as-you-go
  setupAmount: '100',     // open session costs $1.00
  perCallAmount: '1',      // each call costs $0.01
  currency: 'usd',
  method: 'tempo',
}
```

---

## 4. Architecture

```
@mpp/mcp
├── core/          # Core paid-MCP server logic
│   ├── createServer.ts         # Main entry point
│   ├── PaidTool.ts              # Tool wrapper class
│   ├── SessionManager.ts        # Session lifecycle
│   ├── ChallengeBuilder.ts      # Build -32042 errors
│   └── CredentialVerifier.ts    # Verify @paymentauth/credential
│
├── methods/       # Payment method implementations
│   ├── tempo.ts    # Tempo blockchain (stablecoin)
│   ├── stripe.ts   # Stripe cards/SPTs
│   └── lightning.ts # Bitcoin Lightning
│
├── adapters/      # Framework adapters
│   ├── stdio.ts    # STDIO transport (local MCP clients)
│   └── http.ts     # HTTP/SSE transport (Claude Desktop, etc.)
│
├── index.ts       # Public exports
└── types.ts       # Shared TypeScript types
```

---

## 5. MCP Protocol Integration

### 5.1 How the payment flow maps to MCP

When a client calls a paid tool:

```
1. Client sends MCP JSON-RPC: tools/call
2. Server checks: does this tool require payment?
   - NO  → execute tool, return result
   - YES → do they have a valid credential in _meta?
        - NO  → return error code -32042 with challenge
        - YES → verify credential
              - INVALID → return -32042 with challenge
              - VALID  → execute tool, return result
```

### 5.2 MCP error code for payment challenge

```typescript
// -32042 is the assigned "Payment Required" code in MCP
const PAYMENT_REQUIRED_CODE = -32042

// Error response format
{
  jsonrpc: '2.0',
  id: requestId,
  error: {
    code: -32042,
    message: 'Payment Required',
    data: {
      challenges: [
        {
          id: 'ch_xxx',           // challenge ID
          method: 'tempo',        // payment method
          intent: 'charge',       // or 'session'
          request: {
            amount: '10',
            currency: 'usd',
            recipient: '0x...',
          }
        }
      ]
    }
  }
}
```

### 5.3 Session lifecycle (MCP transport)

For session intents, the server:
1. Issues a challenge for the session setup amount
2. On valid credential, opens a payment channel
3. Returns subsequent tool calls without challenge until channel exhausted
4. On channel close, settles all payments in one on-chain transaction

---

## 6. Security Considerations

- **Challenge binding** — each challenge has a unique ID bound to the specific request
- **Request digest** — challenge includes a hash of the request body to prevent request tampering
- **Replay protection** — credentials can only be used once (per challenge ID)
- **Spending limits** — optional per-session or per-tool spending caps

---

## 7. Out of Scope (v1)

- Multiple payment methods per tool (v1: one method per server)
- Subscription intents
- Escrow
- Non-Tempo/Stripe payment methods (Lightning is defined in spec but not v1)

---

## 8. Dependencies

```json
{
  "peerDependencies": {
    "@modelcontextprotocol/sdk": ">=1.0.0",
    "mppx": ">=1.0.0",
    "zod": ">=3.0.0"
  },
  "dependencies": {
    "viem": ">=2.0.0"
  }
}
```

---

## 9. Package Name

`@mpp/mcp` — fits with the mppx naming convention and clearly communicates purpose.

GitHub: `github.com/leigents/mpp-mcp` (using clei identity per MEMORY.md)
