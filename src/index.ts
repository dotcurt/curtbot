/**
 * .curtbot Worker entry point — one POST route: /api/discord/interactions.
 * Zero processes: the Worker only ever answers Discord's signed requests.
 *
 * The scheduled handler is the presence backstop: every 5 minutes it nudges
 * the GatewayPresence Durable Object, which holds the gateway WebSocket that
 * keeps .curtBot Online in the member list. Commands never touch it.
 */
import { handleInteraction, type Env } from './interactions';

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		if (request.method !== 'POST' || url.pathname !== '/api/discord/interactions') {
			return new Response('Not found', { status: 404 });
		}
		return handleInteraction(request, env);
	},
	async scheduled(_controller: ScheduledController, env: Env, _ctx: ExecutionContext): Promise<void> {
		if (!env.GATEWAY) return;
		const id = env.GATEWAY.idFromName('presence');
		await env.GATEWAY.get(id).fetch('https://presence/ensure');
	},
};

export { GatewayPresence } from './gateway';
export type { Env };

