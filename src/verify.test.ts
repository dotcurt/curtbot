import { describe, expect, it } from 'vitest';
import { verifyInteraction } from './verify';

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
	return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function makeKeypair(): Promise<{ priv: CryptoKey; pubHex: string }> {
	const kp = (await crypto.subtle.generateKey(
		{ name: 'Ed25519' },
		true,
		['sign', 'verify'],
	)) as CryptoKeyPair;
	const raw = (await crypto.subtle.exportKey('raw', kp.publicKey)) as ArrayBuffer;
	return { priv: kp.privateKey, pubHex: toHex(raw) };
}

async function signedRequest(
	body: string,
	keys: { priv: CryptoKey; pubHex: string },
	opts: { tamper?: boolean; dropHeaders?: boolean; ts?: string } = {},
): Promise<Request> {
	const ts = opts.ts ?? '1733000000';
	const headers: Record<string, string> = {};
	if (!opts.dropHeaders) {
		const sig = await crypto.subtle.sign({ name: 'Ed25519' }, keys.priv, enc.encode(ts + body));
		headers['X-Signature-Ed25519'] = opts.tamper ? 'ff'.repeat(64) : toHex(sig);
		headers['X-Signature-Timestamp'] = ts;
	}
	return new Request('https://curtbot.example/api/discord/interactions', {
		method: 'POST',
		headers,
		body,
	});
}

const PING = JSON.stringify({ type: 1 });

describe('verifyInteraction()', () => {
	it('accepts a correctly signed request', async () => {
		const keys = await makeKeypair();
		const req = await signedRequest(PING, keys);
		await expect(verifyInteraction(req, PING, keys.pubHex)).resolves.toBe(true);
	});

	it('rejects a tampered body', async () => {
		const keys = await makeKeypair();
		const req = await signedRequest(PING, keys);
		await expect(verifyInteraction(req, PING + ' ', keys.pubHex)).resolves.toBe(false);
	});

	it('rejects a wrong signature', async () => {
		const keys = await makeKeypair();
		const req = await signedRequest(PING, keys, { tamper: true });
		await expect(verifyInteraction(req, PING, keys.pubHex)).resolves.toBe(false);
	});

	it('rejects missing headers', async () => {
		const keys = await makeKeypair();
		const req = await signedRequest(PING, keys, { dropHeaders: true });
		await expect(verifyInteraction(req, PING, keys.pubHex)).resolves.toBe(false);
	});

	it('rejects when the env key is unset', async () => {
		const keys = await makeKeypair();
		const req = await signedRequest(PING, keys);
		await expect(verifyInteraction(req, PING, undefined)).resolves.toBe(false);
	});

	it('rejects malformed hex signatures and keys', async () => {
		const keys = await makeKeypair();
		const req = await signedRequest(PING, keys);
		const bad = new Request(req.url, {
			method: 'POST',
			headers: { 'X-Signature-Ed25519': 'zz', 'X-Signature-Timestamp': '1' },
			body: PING,
		});
		await expect(verifyInteraction(bad, PING, keys.pubHex)).resolves.toBe(false);
		await expect(verifyInteraction(req, PING, 'deadbeef')).resolves.toBe(false);
	});

	it('rejects wrong-length signatures and keys', async () => {
		const keys = await makeKeypair();
		const req = await signedRequest(PING, keys);
		const short = new Request(req.url, {
			method: 'POST',
			headers: {
				'X-Signature-Ed25519': 'ab'.repeat(32), // 32 bytes, Ed25519 sigs are 64
				'X-Signature-Timestamp': '1',
			},
			body: PING,
		});
		await expect(verifyInteraction(short, PING, keys.pubHex)).resolves.toBe(false);
		await expect(verifyInteraction(req, PING, 'ab'.repeat(31))).resolves.toBe(false);
	});

	it('accepts a stale-but-validly-signed timestamp (no wall-clock window)', async () => {
		// Reference policy: the timestamp is bound into the signature and is
		// not checked against wall-clock time. Any change to it breaks the
		// signature, so there is no separate staleness rejection.
		const keys = await makeKeypair();
		const req = await signedRequest(PING, keys, { ts: '1000000000' }); // 2001
		await expect(verifyInteraction(req, PING, keys.pubHex)).resolves.toBe(true);
	});
});
