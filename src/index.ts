/**
 * .curtbot Worker entry point — one POST route: /api/discord/interactions.
 * Zero processes: the Worker only ever answers Discord's signed requests.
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
};

export type { Env };
