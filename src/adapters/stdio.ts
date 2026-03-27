/**
 * STDIO adapter - runs the MCP server over STDIO
 *
 * This is the standard transport for local MCP clients (Claude Desktop, etc.)
 * Messages are delimited by newlines (JSON-RPC messages).
 */

import { McpServerInstance } from '../core/createServer.js'

export interface StdioAdapterOptions {
  server: McpServerInstance
}

/**
 * Start an MCP server using STDIO transport
 *
 * This runs a read/write loop:
 * - Reads JSON-RPC messages from stdin (one JSON object per line)
 * - Passes them to the server's handleRequest
 * - Writes responses to stdout
 */
export async function startStdioServer(server: McpServerInstance): Promise<void> {
  const { Readable, Writable } = await import('stream')

  const stdin = process.stdin
  const stdout = process.stdout

  // Ensure we're in raw binary mode (no newline translation)
  stdin.setEncoding('utf8')

  let buffer = ''

  function send(message: unknown) {
    const line = JSON.stringify(message) + '\n'
    stdout.write(line)
  }

  async function handleMessage(raw: string) {
    try {
      const request = JSON.parse(raw)

      // Handle batch requests
      const response = await server.handleRequest(request)
      send(response)
    } catch (err) {
      // Parse error
      send({
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32700,
          message: 'Parse error',
          data: err instanceof Error ? err.message : String(err),
        },
      })
    }
  }

  // Start the server
  await server.start()

  // Read from stdin
  stdin.on('data', (chunk: string) => {
    buffer += chunk

    // Split on newlines (JSON-RPC messages are newline-delimited)
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? '' // Keep incomplete line in buffer

    for (const line of lines) {
      const trimmed = line.trim()
      if (trimmed) {
        handleMessage(trimmed)
      }
    }
  })

  stdin.on('end', () => {
    // Handle any remaining buffered data
    if (buffer.trim()) {
      handleMessage(buffer.trim())
    }
    server.stop()
  })

  stdin.on('error', (err) => {
    console.error('[@mpp/mcp] STDIN error:', err)
    server.stop()
    process.exit(1)
  })

  // Keep process alive
  await new Promise(() => {})
}

/**
 * Convenience: run a server config directly from STDIO
 */
export async function runStdioServer(config: Parameters<typeof import('../core/createServer.js').createMcpServer>[0]): Promise<void> {
  const { createMcpServer } = await import('../core/createServer.js')
  const server = createMcpServer(config)
  await startStdioServer(server)
}
