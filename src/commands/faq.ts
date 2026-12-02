/**
 * /faq — the honest answers.
 *
 * Every claim sourced from dotcurt content (launch post 2026-10-25,
 * dotcurt.org/privacy, dotcurt.org/adopt) — nothing invented. Status caveats
 * are dotcurt's own, stated plainly: one author, no outside consumer yet.
 */
import type { SlashCommand } from './types';
import { OCHRE } from './tokens';

const faq: SlashCommand = {
	name: 'faq',
	description: 'FAQ — privacy, why not vendor logs, honest status',
	response: {
		type: 4,
		data: {
			embeds: [
				{
					title: 'FAQ',
					description: 'The honest answers.',
					color: OCHRE,
					fields: [
						{
							name: 'Privacy — where does my data go?',
							value:
								'`.curt` is a file format, not a service: no server, no account, nothing collected. Writers run locally and hand the file to your own disk — the export extension makes zero network requests, ever (https://dotcurt.org/privacy). What you do with the file afterwards is yours.',
						},
						{
							name: 'Why not just keep the raw vendor logs?',
							value:
								"Vendor logs live in someone else's database, in a private format that changes under you, behind export buttons that flatten. `.curt` keeps the whole thread intact — images and tool calls ride verbatim, unknown fields survive re-save, corrupted files are rejected whole — in one diffable UTF-8 file per conversation, against a frozen v1 spec.",
						},
						{
							name: 'Honest status',
							value:
								"Stated plainly: eleven entries in the implementation registry, all the author's own. No outside consumer depends on `curt-format` yet. One maintainer, BDFL — deliberately. Bindings beyond TypeScript: not yet. The launch post doesn't pretend otherwise: https://dotcurt.org/posts/2026-10-25-one-file/",
						},
						{
							name: 'Will the spec change under me?',
							value:
								'No. Core is frozen at v1; evolution is registry-only, and extensions never change how existing files parse — readers must ignore what they don’t know.',
						},
					],
				},
			],
		},
	},
};

export default faq;
