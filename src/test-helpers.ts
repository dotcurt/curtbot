/** Shared helpers for the signed-request tests: hex encoding + throwaway Ed25519 keys. */

export interface TestKeys {
	priv: CryptoKey;
	pubHex: string;
}

export function toHex(buf: ArrayBuffer): string {
	return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function makeKeypair(): Promise<TestKeys> {
	const kp = (await crypto.subtle.generateKey(
		{ name: 'Ed25519' },
		true,
		['sign', 'verify'],
	)) as CryptoKeyPair;
	return {
		priv: kp.privateKey,
		pubHex: toHex((await crypto.subtle.exportKey('raw', kp.publicKey)) as ArrayBuffer),
	};
}

export async function signHex(priv: CryptoKey, ts: string, body: string): Promise<string> {
	return toHex(
		await crypto.subtle.sign({ name: 'Ed25519' }, priv, new TextEncoder().encode(ts + body)),
	);
}
