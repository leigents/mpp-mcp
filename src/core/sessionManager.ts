/**
 * SessionManager - manages MPP session lifecycles
 *
 * Sessions allow a client to open a payment channel once and make
 * many tool calls against it, with only one on-chain settlement.
 */

import { randomBytes } from 'crypto'
import type { Session, ToolPriceConfig } from '../types.js'

const SESSION_TTL_MS = 60 * 60 * 1000 // 1 hour default

export class SessionManager {
  private sessions = new Map<string, Session>()
  private clientSessions = new Map<string, Map<string, Session>>() // clientAddr -> toolName -> Session

  /**
   * Create a new session after verifying setup payment
   */
  createSession(params: {
    clientAddress: string
    toolName: string
    challengeId: string
    setupTxHash?: string
    priceConfig: ToolPriceConfig
  }): Session {
    const id = `sess_${randomBytes(16).toString('hex')}`

    const session: Session = {
      id,
      toolName: params.toolName,
      clientAddress: params.clientAddress,
      setupTxHash: params.setupTxHash,
      callCount: 0,
      totalPaid: params.priceConfig.amount,
      maxTotal: params.priceConfig.maxTotal,
      expiresAt: Date.now() + SESSION_TTL_MS,
      challengeId: params.challengeId,
    }

    // Index by session ID
    this.sessions.set(id, session)

    // Index by client + tool
    if (!this.clientSessions.has(params.clientAddress)) {
      this.clientSessions.set(params.clientAddress, new Map())
    }
    this.clientSessions.get(params.clientAddress)!.set(params.toolName, session)

    return session
  }

  /**
   * Get an active session for a client + tool
   */
  getSession(clientAddress: string, toolName: string): Session | null {
    const clientMap = this.clientSessions.get(clientAddress)
    if (!clientMap) return null

    const session = clientMap.get(toolName)
    if (!session) return null

    // Check expiry
    if (Date.now() > session.expiresAt) {
      this.closeSession(session.id)
      return null
    }

    // Check spending cap
    if (session.maxTotal) {
      const total = BigInt(session.totalPaid)
      const max = BigInt(session.maxTotal)
      if (total >= max) {
        this.closeSession(session.id)
        return null
      }
    }

    return session
  }

  /**
   * Increment call count and track payment for a session
   */
  recordCall(sessionId: string, amount: string): void {
    const session = this.sessions.get(sessionId)
    if (!session) return

    session.callCount++
    session.totalPaid = (
      BigInt(session.totalPaid) + BigInt(amount)
    ).toString()
  }

  /**
   * Close and settle a session (called when TTL expires or cap reached)
   * Returns the final settlement info
   */
  closeSession(sessionId: string): {
    toolName: string
    clientAddress: string
    callCount: number
    totalPaid: string
    setupTxHash?: string
  } | null {
    const session = this.sessions.get(sessionId)
    if (!session) return null

    const result = {
      toolName: session.toolName,
      clientAddress: session.clientAddress,
      callCount: session.callCount,
      totalPaid: session.totalPaid,
      setupTxHash: session.setupTxHash,
    }

    this.sessions.delete(sessionId)

    const clientMap = this.clientSessions.get(session.clientAddress)
    if (clientMap) {
      clientMap.delete(session.toolName)
    }

    return result
  }

  /**
   * List all active sessions (for debugging/admin)
   */
  listSessions(): Session[] {
    return Array.from(this.sessions.values()).filter(
      (s) => Date.now() <= s.expiresAt
    )
  }

  /**
   * Cleanup expired sessions
   */
  cleanup(): number {
    let cleaned = 0
    for (const [id, session] of this.sessions) {
      if (Date.now() > session.expiresAt) {
        this.closeSession(id)
        cleaned++
      }
    }
    return cleaned
  }
}
