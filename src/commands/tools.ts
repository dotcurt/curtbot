/**
 * /tools — converter directory, npm/PyPI links.
 *
 * Every link verified 2026-12-02: `npm view <pkg>` for the npm names,
 * PyPI JSON API for langchain-curt, github.com/dotcurt/* for repos.
 * curt-openwith is a desktop viewer, not an npm package — GitHub link only.
 * "What it does" lines follow dot_curt README.md / CAPABILITIES.md phrasing.
 */
import type { SlashCommand } from './types';
import { OCHRE } from './tokens';

const NPM = 'https://www.npmjs.com/package/';

const TOOLS: { name: string; what: string; link: string }[] = [
	{ name: 'curt-convert', what: 'Claude Code JSONL → .curt', link: NPM + 'curt-convert' },
	{ name: 'curt-vcon', what: '.curt ⇄ vCon bridge', link: NPM + 'curt-vcon' },
	{ name: 'curt-wildchat', what: 'WildChat corpus → .curt', link: NPM + 'curt-wildchat' },
	{
		name: 'curt-openwith',
		what: 'double-click any .curt — offline viewer (Win/macOS/Linux)',
		link: 'https://github.com/dotcurt/curt-openwith',
	},
	{ name: 'curt-openclaw', what: 'OpenClaw sessions → .curt', link: NPM + 'curt-openclaw' },
	{ name: 'curt-hermes', what: 'Hermes agent sessions → .curt', link: NPM + 'curt-hermes' },
	{ name: 'curt-codex', what: 'Codex CLI sessions → .curt', link: NPM + 'curt-codex' },
	{ name: 'curt-claudeai', what: 'Claude AI exports → .curt', link: NPM + 'curt-claudeai' },
	{
		name: 'langchain-curt',
		what: 'LangChain (Python) ↔ .curt',
		link: 'https://pypi.org/project/langchain-curt/',
	},
];

const tools: SlashCommand = {
	name: 'tools',
	description: 'Converter directory — npm/PyPI packages that read or write .curt',
	response: {
		type: 4,
		data: {
			embeds: [
				{
					title: '.curt tools',
					color: OCHRE,
					description:
						'Converters and bridges built on `curt-format`. Reference library: `npm install curt-format`.',
					fields: TOOLS.map((t) => ({ name: `${t.name} — ${t.what}`, value: t.link })),
				},
			],
		},
	},
};

export default tools;
