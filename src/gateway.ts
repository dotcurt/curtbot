/**
 * GatewayPresence — a Durable Object that holds one outbound Discord gateway
 * WebSocket with intents 0. Its only job: keep .curtBot showing Online in
 * the member list. Intents 0 means zero events — no messages, no presence
 * reads — just the connection, the handshake, and heartbeats.
 *
 * Runtime model: the socket is held IN-MEMORY, not via the WebSocket
 * Hibernation API — hibernation (ctx.acceptWebSocket) exists only for
 * incoming WebSocketPair server-sides; calling it on an outbound socket
 * throws "pair has already been accepted", so no session ever opened.
 * The DO stays resident while the socket is open; if the edge evicts the
 * isolate, the socket dies with it and the cron backstop (every 5 min)
 * reconnects from a fresh instance. Alarms drive heartbeats and survive
 * evictions via storage. Nothing here needs a process or a keep-alive server.
 *
 * Token: DISCORD_TOKEN — a real Worker secret, the only secret this Worker
 * reads. If it is unset, the DO simply never connects; commands keep
 * working without it.
 */
import type { Env } from './interactions';

const GATEWAY_BOT_URL = 'https://discord.com/api/v10/gateway/bot';
const MIN_BACKOFF_MS = 5_000;
const MAX_BACKOFF_MS = 600_000;
const FATAL_CLOSE_CODES = new Set([4004, 4010, 4012, 4013, 4014]);
const FATAL_COOLDOWN_MS = 900_000; // bad token etc. — retry slowly via the cron backstop
const DEFAULT_HEARTBEAT_MS = 41_250;

interface GatewaySession {
	heartbeatIntervalMs: number | null;
	lastSeq: number | null;
	awaitingAck: boolean;
	reconnectBackoffMs: number;
	lastFatalAt: number | null;
}

export function classifyClose(code: number): 'fatal' | 'retry' {
	return FATAL_CLOSE_CODES.has(code) ? 'fatal' : 'retry';
}

export function nextBackoff(prev: number): number {
	return Math.min(prev * 2, MAX_BACKOFF_MS);
}

export function heartbeatPayload(lastSeq: number | null): string {
	return JSON.stringify({ op: 1, d: lastSeq });
}

function jitter(intervalMs: number): number {
	return Math.floor(Math.random() * intervalMs);
}

function freshSession(): GatewaySession {
	return {
		heartbeatIntervalMs: null,
		lastSeq: null,
		awaitingAck: false,
		reconnectBackoffMs: MIN_BACKOFF_MS,
		lastFatalAt: null,
	};
}

/** Live in this isolate only; an eviction wipes it and the cron reconnects. */
let liveSocket: WebSocket | null = null;

export class GatewayPresence {
	constructor(private ctx: DurableObjectState, private env: Env) {}

	async fetch(request: Request): Promise<Response> {
		const url = new URL(request.url);
		if (url.pathname !== '/ensure') return new Response('Not found', { status: 404 });
		await this.ensure();
		const session = await this.getSession();
		return Response.json({
			socketLive: liveSocket !== null && liveSocket.readyState === WebSocket.OPEN,
			session,
		});
	}

	/** Cron backstop: connect if this isolate holds no live socket. */
	async ensure(): Promise<void> {
		if (liveSocket && liveSocket.readyState === WebSocket.OPEN) return;
		liveSocket = null;
		const session = await this.getSession();
		if (session.lastFatalAt !== null && Date.now() - session.lastFatalAt < FATAL_COOLDOWN_MS) {
			return;
		}
		await this.connect();
	}

	private async connect(): Promise<void> {
		const token = this.env.DISCORD_TOKEN;
		if (!token) return;
		let url: string;
		try {
			const res = await fetch(GATEWAY_BOT_URL, { headers: { Authorization: 'Bot ' + token } });
			if (!res.ok) {
				const session = await this.getSession();
				session.lastFatalAt = Date.now();
				await this.ctx.storage.put('session', session);
				return;
			}
			const gw = (await res.json()) as { url?: string };
			if (!gw.url) return;
			url = gw.url;
		} catch {
			await this.scheduleReconnect(await this.getSession());
			return;
		}
		await this.ctx.storage.put('session', freshSession());
		const ws = new WebSocket(url + (url.includes('?') ? '&' : '?') + 'v=10&encoding=json');
		ws.onmessage = (e) => void this.handleMessage(String(e.data)).catch(() => this.killSocket(ws));
		ws.onclose = (e) => void this.handleClose(e.code).catch(() => {});
		ws.onerror = () => void this.handleClose(4000).catch(() => {});
		liveSocket = ws;
		// Safety: if HELLO never arrives, the alarm resets the zombie socket.
		await this.ctx.storage.setAlarm(Date.now() + 30_000);
	}

	private killSocket(ws: WebSocket): void {
		try { ws.close(4000, 'handler error'); } catch { /* already closed */ }
	}

	private async getSession(): Promise<GatewaySession> {
		return (await this.ctx.storage.get<GatewaySession>('session')) ?? freshSession();
	}

	private async scheduleReconnect(session: GatewaySession): Promise<void> {
		const delay = session.reconnectBackoffMs;
		session.reconnectBackoffMs = nextBackoff(delay);
		await this.ctx.storage.put('session', session);
		await this.ctx.storage.setAlarm(Date.now() + delay);
	}

	private async sendHeartbeat(session: GatewaySession): Promise<void> {
		if (!liveSocket || liveSocket.readyState !== WebSocket.OPEN) return;
		liveSocket.send(heartbeatPayload(session.lastSeq));
		session.awaitingAck = true;
		await this.ctx.storage.put('session', session);
	}

	async alarm(): Promise<void> {
		const session = await this.getSession();
		if (!liveSocket || liveSocket.readyState !== WebSocket.OPEN) {
			liveSocket = null;
			await this.ensure();
			return;
		}
		if (session.heartbeatIntervalMs === null) {
			// HELLO never arrived — zombie socket; close triggers the reconnect path.
			try { liveSocket.close(4000, 'no hello'); } catch { /* already closed */ }
			return;
		}
		if (session.awaitingAck) {
			// Missed heartbeat ACK — the gateway spec says reconnect.
			try { liveSocket.close(4000, 'missed ack'); } catch { /* already closed */ }
			return;
		}
		try {
			await this.sendHeartbeat(session);
		} catch {
			// Send on a silently-dead socket — force the reconnect path.
			try { liveSocket.close(4000, 'send failed'); } catch { /* already closed */ }
			liveSocket = null;
			await this.scheduleReconnect(await this.getSession());
		}
	}

	private async handleMessage(raw: string): Promise<void> {
		let payload: { op?: number; s?: number | null; d?: Record<string, unknown> };
		try {
			payload = JSON.parse(raw) as typeof payload;
		} catch {
			return;
		}
		const session = await this.getSession();
		if (typeof payload.s === 'number') session.lastSeq = payload.s;
		const op = payload.op;
		if (op === 10) {
			const hello = payload.d as { heartbeat_interval?: number } | undefined;
			session.heartbeatIntervalMs = hello?.heartbeat_interval ?? DEFAULT_HEARTBEAT_MS;
			session.awaitingAck = false;
			session.reconnectBackoffMs = MIN_BACKOFF_MS;
			session.lastFatalAt = null;
			await this.ctx.storage.put('session', session);
			if (this.env.DISCORD_TOKEN && liveSocket) {
				liveSocket.send(JSON.stringify({
					op: 2,
					d: {
						token: this.env.DISCORD_TOKEN,
						intents: 0,
						properties: { os: 'linux', browser: 'curtbot', device: 'curtbot' },
					},
				}));
			}
			await this.ctx.storage.setAlarm(Date.now() + jitter(session.heartbeatIntervalMs));
		} else if (op === 11) {
			session.awaitingAck = false;
			await this.ctx.storage.put('session', session);
		} else if (op === 1) {
			await this.sendHeartbeat(session);
		} else if (op === 7 || op === 9) {
			// Server-requested reconnect / invalid session — fresh identify.
			if (liveSocket) { try { liveSocket.close(4000, 'server requested reconnect'); } catch { /* already closed */ } }
		} else if (op === 0) {
			// READY and friends — presence is set by the connection itself;
			// persist the sequence number.
			await this.ctx.storage.put('session', session);
		}
	}

	private async handleClose(code: number): Promise<void> {
		liveSocket = null;
		const session = await this.getSession();
		if (classifyClose(code) === 'fatal') {
			session.lastFatalAt = Date.now();
			await this.ctx.storage.put('session', session);
			return; // the cron backstop retries after the cooldown
		}
		await this.scheduleReconnect(session);
	}
}
