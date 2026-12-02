/**
 * /adopt — onboarding pointers.
 *
 * Copy sourced from dotcurt.org/adopt/ and dot_curt README.md (2026-12-02).
 */
import type { SlashCommand } from './types';
import { OCHRE } from './tokens';

const adopt: SlashCommand = {
	name: 'adopt',
	description: 'How to adopt .curt in your app — docs, library, conformance',
	response: {
		type: 4,
		data: {
			embeds: [
				{
					title: 'Adopt .curt',
					color: OCHRE,
					description:
						'Install, round-trip, claim. The library handles the envelope, the BOM, and unknown fields — "one afternoon of work buys your users a conversation file that never loses anything."',
					fields: [
						{
							name: '1. Install + round-trip',
							value:
								'`npm install curt-format` — `serializeCurt(conversation, "my-app@1.0.0")` writes, `parseCurt(body)` reads (`CurtConversation | null`). Docs: https://github.com/dotcurt/dot_curt',
						},
						{
							name: '2. Run the conformance vectors',
							value:
								'27 executable vectors (L1 core → L4 extensions) in `conformance/vectors/`. If your parser accepts what they accept and rejects what they reject, you match the level.',
						},
						{
							name: '3. Claim conformance',
							value:
								'Set your row in `capabilities.json` (level, extensions, lastAudited) and link a reproducible run. Claims are self-reported — and checkable by anyone from the same files.',
						},
						{
							name: 'Full path',
							value: 'https://dotcurt.org/adopt/',
						},
					],
				},
			],
		},
	},
};

export default adopt;
