import { beforeEach, describe, expect, it } from 'vitest';
import { handleInteraction, type Env } from './interactions';
import { COMMANDS } from './commands';
import worker from './index';
import { makeKeypair, signHex, type TestKeys } from './test-helpers';

let keys: TestKeys;

beforeEach(async () => {
	keys = await makeKeypair();
});

interface CallOpts {
	dropHeaders?: boolean;
	tamperBody?: boolean;
	staleTs?: string;
}

async function call(body: string, opts: CallOpts = {}): Promise<Response> {
	const ts = opts.staleTs ?? String(Math.floor(Date.now() / 1000));
	const headers: Record<string, string> = {};
	if (!opts.dropHeaders) {
		headers['X-Signature-Ed25519'] = await signHex(keys.priv, ts, body);
		headers['X-Signature-Timestamp'] = ts;
	}
	const request = new Request('https://curtbot.example/api/discord/interactions', {
		method: 'POST',
		headers,
		body: opts.tamperBody ? body + 'tamper' : body,
	});
	const env: Env = { DISCORD_PUBLIC_KEY: keys.pubHex };
	return handleInteraction(request, env);
}

interface Payload {
	type: number;
	data?: {
		content?: string;
		embeds?: { title: string; description: string; fields?: unknown[] }[];
	};
}

describe('POST /api/discord/interactions', () => {
	it('answers PING with {"type":1}', async () => {
		const res = await call(JSON.stringify({ type: 1 }));
		expect(res.status).toBe(200);
		await expect(res.json()).resolves.toEqual({ type: 1 });
	});

	it('answers every registered command with a type 4 message', async () => {
		for (const name of Object.keys(COMMANDS)) {
			const res = await call(JSON.stringify({ type: 2, data: { name } }));
			expect(res.status).toBe(200);
			const payload = (await res.json()) as Payload;
			expect(payload.type).toBe(4);
			const embed = payload.data?.embeds?.[0];
			expect(embed?.title.length).toBeGreaterThan(0);
			expect(embed?.description.length).toBeGreaterThan(0);
			// Whole message stays inside Discord's ~2000-char envelope budget.
			expect(JSON.stringify(payload.data).length).toBeLessThanOrEqual(2000);
		}
	});

	it('matches each command by its own name', async () => {
		for (const [name, command] of Object.entries(COMMANDS)) {
			const res = await call(JSON.stringify({ type: 2, data: { name } }));
			const payload = (await res.json()) as Payload;
			const expected = command.response.data.embeds?.[0]?.title;
			expect(payload.data?.embeds?.[0]?.title).toBe(expected);
		}
	});

	it('rejects unsigned requests with 401', async () => {
		const res = await call(JSON.stringify({ type: 1 }), { dropHeaders: true });
		expect(res.status).toBe(401);
	});

	it('rejects a tampered body with 401', async () => {
		const res = await call(JSON.stringify({ type: 1 }), { tamperBody: true });
		expect(res.status).toBe(401);
	});

	it('rejects a signature signed over a different timestamp with 401', async () => {
		const body = JSON.stringify({ type: 1 });
		// Sign with today's ts, send with a stale one — must not verify.
		const now = String(Math.floor(Date.now() / 1000));
		const request = new Request('https://curtbot.example/api/discord/interactions', {
			method: 'POST',
			headers: {
				'X-Signature-Ed25519': await signHex(keys.priv, now, body),
				'X-Signature-Timestamp': '1000000000',
			},
			body,
		});
		const env: Env = { DISCORD_PUBLIC_KEY: keys.pubHex };
		expect((await handleInteraction(request, env)).status).toBe(401);
	});

	it('rejects an unknown command with 400', async () => {
		const res = await call(JSON.stringify({ type: 2, data: { name: 'nope' } }));
		expect(res.status).toBe(400);
	});

	it('rejects unknown interaction types with 400', async () => {
		const res = await call(JSON.stringify({ type: 3, data: { custom_id: 'x' } }));
		expect(res.status).toBe(400);
	});

	it('rejects signed garbage JSON with 400', async () => {
		const res = await call('not json');
		expect(res.status).toBe(400);
	});

	it('exposes only the four commands', () => {
		expect(Object.keys(COMMANDS).sort()).toEqual(['adopt', 'curt', 'faq', 'tools']);
	});
});

describe('default export (Worker fetch)', () => {
	const env: Env = { DISCORD_PUBLIC_KEY: 'unused' };

	it('routes a POST on the endpoint path (returns non-404)', async () => {
		const res = await worker.fetch(
			new Request('https://curtbot.example/api/discord/interactions', { method: 'POST', body: '' }),
			env,
		);
		// Signature check fails on the empty body — 401, proving the route wired.
		expect(res.status).toBe(401);
	});

	it('404s GET requests and unknown paths', async () => {
		expect(
			(await worker.fetch(new Request('https://x/api/discord/interactions'), env)).status,
		).toBe(404);
		expect(
			(await worker.fetch(new Request('https://x/other', { method: 'POST' }), env)).status,
		).toBe(404);
	});
});
