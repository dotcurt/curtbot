import { describe, expect, it } from 'vitest';
import { classifyClose, heartbeatPayload, nextBackoff } from './gateway';

describe('classifyClose', () => {
	it('marks auth and invalid-session codes as fatal', () => {
		for (const code of [4004, 4010, 4012, 4013, 4014]) {
			expect(classifyClose(code)).toBe('fatal');
		}
	});
	it('marks transient and network codes as retry', () => {
		for (const code of [1000, 1006, 4000, 4001, 4009]) {
			expect(classifyClose(code)).toBe('retry');
		}
	});
});

describe('nextBackoff', () => {
	it('doubles the previous delay, capped', () => {
		expect(nextBackoff(5_000)).toBe(10_000);
		expect(nextBackoff(300_000)).toBe(600_000);
		expect(nextBackoff(600_000)).toBe(600_000);
	});
});

describe('heartbeatPayload', () => {
	it('carries the last sequence number, or null before any event', () => {
		expect(JSON.parse(heartbeatPayload(42))).toEqual({ op: 1, d: 42 });
		expect(JSON.parse(heartbeatPayload(null))).toEqual({ op: 1, d: null });
	});
});

