import { useEffect, useRef, useSyncExternalStore } from 'react'
import { Client, type IMessage, type StompSubscription } from '@stomp/stompjs'
import { API_BASE_URL, session } from './api'

/**
 * One websocket (STOMP) connection per browser tab, shared by every page that wants
 * live updates. The server pushes a small message when something changes (e.g. a
 * table becomes busy), and the page reloads only then, instead of asking the server
 * every few seconds. Reconnects by itself; pages fall back to an occasional reload
 * only while it is disconnected.
 */

/** ws://host:port/ws, from VITE_WS_URL or derived from the API address. */
function wsUrl(): string {
  const explicit = import.meta.env.VITE_WS_URL as string | undefined
  if (explicit) return explicit
  const api = new URL(API_BASE_URL, window.location.href)
  const proto = api.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${proto}//${api.host}/ws`
}

let client: Client | null = null
let connected = false
const listeners = new Set<() => void>()
const topics = new Map<string, { handlers: Set<(m: IMessage) => void>; sub: StompSubscription | null }>()

function setConnected(v: boolean) {
  connected = v
  listeners.forEach((l) => l())
}

function subscribeOnServer(topic: string) {
  const entry = topics.get(topic)
  if (!entry || !client?.connected) return
  entry.sub = client.subscribe(topic, (m) => entry.handlers.forEach((h) => h(m)))
}

function ensureClient() {
  if (client) return
  client = new Client({
    brokerURL: wsUrl(),
    // The token is read on every (re)connect, so a new login is picked up
    beforeConnect: (c) => {
      c.connectHeaders = { Authorization: `Bearer ${session.token ?? ''}` }
    },
    reconnectDelay: 5000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    onConnect: () => {
      setConnected(true)
      topics.forEach((_, topic) => subscribeOnServer(topic))
    },
    onWebSocketClose: () => {
      topics.forEach((e) => (e.sub = null))
      setConnected(false)
    },
    onStompError: () => setConnected(false),
  })
  client.activate()
}

function addHandler(topic: string, handler: (m: IMessage) => void) {
  ensureClient()
  let entry = topics.get(topic)
  if (!entry) {
    entry = { handlers: new Set(), sub: null }
    topics.set(topic, entry)
    subscribeOnServer(topic)
  }
  entry.handlers.add(handler)
  return () => {
    const e = topics.get(topic)
    if (!e) return
    e.handlers.delete(handler)
    if (e.handlers.size === 0) {
      try {
        e.sub?.unsubscribe()
      } catch {
        /* connection already closed */
      }
      topics.delete(topic)
    }
  }
}

/** Closes the connection (on logout). */
export function closeLive() {
  const c = client
  client = null
  topics.clear()
  setConnected(false)
  void c?.deactivate()
}

/** True while the live connection is up. */
export function useLiveConnected(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => connected,
  )
}

/**
 * Calls [onMessage] whenever the server publishes on [topic] (null = not yet known).
 * Also calls [onReconnect] after the connection comes back, so the page can catch up
 * on anything it missed while offline.
 */
export function useLiveTopic(topic: string | null, onMessage: (body?: string) => void, onReconnect?: () => void) {
  const latest = useRef({ onMessage, onReconnect })
  latest.current = { onMessage, onReconnect }
  const isConnected = useLiveConnected()
  const wasConnected = useRef(isConnected)
  // The first connection is not a "reconnect": the page loads its data anyway
  const everConnected = useRef(isConnected)

  useEffect(() => {
    if (!topic) return
    return addHandler(topic, (m) => latest.current.onMessage(m.body))
  }, [topic])

  useEffect(() => {
    if (isConnected && !wasConnected.current) {
      if (everConnected.current) latest.current.onReconnect?.()
      everConnected.current = true
    }
    wasConnected.current = isConnected
  }, [isConnected])
}
