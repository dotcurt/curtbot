/**
 * POST /api/discord/interactions — Discord Interactions Endpoint URL for
 * .curtbot. Zero processes, zero external calls at invoke time: Ed25519-
 * verified requests get static answers. PING → {"type":1}; the four guild
 * commands → type 4 channel messages; anything else → 400.
 */
import { COMMANDS } from './commands';
import { verifyInteraction } from './verify';

export interface Env {
	DISCORD_PUBLIC_KEY?: string;
}

interface InteractionPayload {
	type?: number;
	data?: { name?: string };
}

export async function handleInteraction(request: Request, env: Env): Promise<Response> {
	const rawBody = await request.text();

	if (!(await verifyInteraction(request, rawBody, env.DISCORD_PUBLIC_KEY))) {
		return new Response('Unauthorized', { status: 401 });
	}

	let payload: InteractionPayload;
	try {
		payload = JSON.parse(rawBody) as InteractionPayload;
	} catch {
		return new Response('Invalid payload', { status: 400 });
	}

	if (payload.type === 1) {
		return Response.json({ type: 1 });
	}

	if (payload.type === 2 && payload.data?.name) {
		const command = COMMANDS[payload.data.name];
		if (command) {
			return Response.json(command.response);
		}
	}

	return new Response('Unknown interaction', { status: 400 });
}
