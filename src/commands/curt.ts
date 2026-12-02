/**
 * /curt — what the .curt format is.
 *
 * Copy sourced from dot_curt README.md and dotcurt.org (2026-12-02 clone).
 */
import type { SlashCommand } from './types';

export const OCHRE = 0x8a6a00; // dotcurt.org --ochre-700

const curt: SlashCommand = {
	name: 'curt',
	description: 'What the .curt conversation format is',
	response: {
		type: 4,
		data: {
			embeds: [
				{
					title: '.curt — one file, one conversation, kept whole',
					color: OCHRE,
					description:
						'`.curt` is an open, single-file format for AI chat conversations: one UTF-8 JSON file per conversation, full fidelity — images and tool calls ride verbatim. Unknown fields survive foreign readers, and a corrupted file is rejected whole, never half-imported.\n\n' +
						'Born in Curtis AI Chat, specified in the open so any app can read and write it. Spec v1 is frozen; new capability arrives as named extensions, never by editing the core. MIT — spec, reference code, schema, fixtures.',
					fields: [
						{
							name: 'Spec + reference implementation',
							value: 'https://github.com/dotcurt/dot_curt',
						},
						{ name: 'Site', value: 'https://dotcurt.org' },
						{ name: 'Library', value: '`npm install curt-format` — zero dependencies, TypeScript' },
					],
				},
			],
		},
	},
};

export default curt;
