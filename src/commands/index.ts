/** Registry of .curtbot's slash commands, keyed by command name. */
import type { SlashCommand } from './types';
import curt from './curt';
import tools from './tools';
import adopt from './adopt';
import faq from './faq';

export const COMMANDS: Record<string, SlashCommand> = Object.fromEntries(
	[curt, tools, adopt, faq].map((c) => [c.name, c]),
);

export type { SlashCommand };
