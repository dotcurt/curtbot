/**
 * Register .curtbot's guild-scoped slash commands with Discord.
 *
 * Bulk-overwrite PUT to the guild-scoped applications.commands endpoint —
 * the same pattern used for HumanNewellBot. Idempotent: each run replaces
 * the guild's command set with the current registry, so re-running is safe.
 *
 * Reads the command name/description definitions straight from
 * src/commands/registry.json — the single source of truth the Worker
 * commands also import.
 *
 * Env (all required):
 *   DISCORD_APPLICATION_ID — the app's application ID
 *   DISCORD_GUILD_ID       — the guild to scope commands to
 *   DISCORD_TOKEN          — the bot token
 */
import { readFileSync } from 'node:fs';

const REQUIRED = ['DISCORD_APPLICATION_ID', 'DISCORD_GUILD_ID', 'DISCORD_TOKEN'];
const missing = REQUIRED.filter((key) => !process.env[key]);
if (missing.length > 0) {
	console.error(`Missing env vars: ${missing.join(', ')}`);
	console.error('Set all of DISCORD_APPLICATION_ID, DISCORD_GUILD_ID, DISCORD_TOKEN and re-run `npm run register`.');
	process.exit(1);
}

const { DISCORD_APPLICATION_ID, DISCORD_GUILD_ID, DISCORD_TOKEN } = process.env;

const registry = JSON.parse(
	readFileSync(new URL('../src/commands/registry.json', import.meta.url), 'utf8'),
);

const res = await fetch(
	`https://discord.com/api/v10/applications/${DISCORD_APPLICATION_ID}/guilds/${DISCORD_GUILD_ID}/commands`,
	{
		method: 'PUT',
		headers: {
			Authorization: `Bot ${DISCORD_TOKEN}`,
			'Content-Type': 'application/json',
		},
		body: JSON.stringify(registry.map(({ name, description }) => ({ name, description }))),
	},
);

if (!res.ok) {
	console.error(`Registration failed: HTTP ${res.status} ${res.statusText}`);
	console.error(await res.text());
	process.exit(1);
}

const registered = await res.json();
for (const command of registered) {
	console.log(`${command.name} -> ${command.id}`);
}
console.log(`Registered ${registered.length} guild-scoped commands (bulk overwrite; safe to re-run).`);
