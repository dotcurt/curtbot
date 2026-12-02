/**
 * Shared shapes for .curtbot's static slash-command responses.
 *
 * Command names + descriptions are single-sourced in registry.json — the
 * same file scripts/register.mjs reads to bulk-PUT to Discord. Each command
 * pulls its name/description via commandMeta() so the two can't drift.
 */
import registry from './registry.json';

export interface Embed {
	title: string;
	description?: string;
	color: number;
	fields?: { name: string; value: string }[];
}

export interface CommandResponse {
	type: 4;
	data: {
		content?: string;
		embeds?: Embed[];
	};
}

export interface SlashCommand {
	name: string;
	description: string;
	response: CommandResponse;
}

/** Name/description pair for one command, from registry.json. */
export function commandMeta(name: string): { name: string; description: string } {
	const meta = registry.find((c) => c.name === name);
	if (!meta) {
		throw new Error(`Command "${name}" missing from src/commands/registry.json`);
	}
	return meta;
}

export interface Embed {
	title: string;
	description?: string;
	color: number;
	fields?: { name: string; value: string }[];
}

export interface CommandResponse {
	type: 4;
	data: {
		content?: string;
		embeds?: Embed[];
	};
}

export interface SlashCommand {
	name: string;
	description: string;
	response: CommandResponse;
}
