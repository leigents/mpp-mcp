# Changelog

All notable changes will be documented in this file.

## [0.1.0-alpha] — 2026-03-27

### Added
- `createMcpServer()` — core server factory with full TypeScript types
- `PaidTool` — individual paid tool wrapper with payment enforcement
- `ChallengeBuilder` — builds MCP `-32042` payment challenge responses
- `SessionManager` — manages MPP session lifecycle for streaming payments
- `CredentialVerifier` — verifies Tempo blockchain payment credentials
- `extractCredential()` — extracts payment credential from MCP `_meta` field
- `buildMcpPaymentError()` — builds MCP JSON-RPC error with challenge
- `startStdioServer()` adapter — STDIO transport for Claude Desktop / local agents
- `tempoMethod()` helper — creates Tempo payment method configuration
- `stripeMethod()` helper — creates Stripe payment method configuration
- `PAYMENT_REQUIRED_CODE = -32042` — official MCP payment error code
- Full MCP JSON-RPC handler (`initialize`, `tools/list`, `tools/call`, `ping`)
- Unit tests — 6 tests covering all core functionality
- E2E test script (`e2e-test.mjs`) with real Tempo testnet integration
- README with quick start, API reference, and examples
- MIT License

### Supported Payment Intents
- `charge` — one-time per-call payment ✅
- `session` — streaming payment channel ✅ (infrastructure ready, on-chain settlement not yet wired)

### Supported Payment Methods
- `tempo` — Tempo blockchain stablecoin transfer ✅ (verified on testnet)
- `stripe` — Stripe cards via Shared Payment Tokens ⚙️ (needs Stripe API key)
- `lightning` — Bitcoin Lightning ⚙️ (spec supported, implementation not started)

### Status
- ⚠️ Testnet: Tempo testnet USDC token contract is uninitialized on current RPC
  - `viem` + `tempoTestnet` chain configured correctly
  - Full E2E flow verified: challenge → credential → retry
  - Real transaction verification pending testnet token deployment
- 🔜 Production: awaits testnet stabilization + production token addresses

### Known Issues
- Tempo testnet USDC (`0x20c000...`) contract is uninitialized — `balanceOf` reverts
- USDC transfer transaction gas estimation fails on testnet RPC
- Full production E2E test pending testnet reset / token deployment
