/**
 * Reverse-drift guard: the registry.json that scripts/register.mjs pushes
 * to Discord must match the command modules the Worker dispatches. A stale
 * registry entry would register fine on Discord, then 400 in the Worker.
 */
import { describe, expect, it } from 'vitest';
import registry from './registry.json';
import { COMMANDS } from './index';

describe('commands', () => {
	it('registry.json names match the command modules', () => {
		expect(registry.map((c) => c.name).sort()).toEqual(Object.keys(COMMANDS).sort());
	});
});
