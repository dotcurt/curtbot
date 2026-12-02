# .curtbot

Discord bot for the dotcurt Discord. Slash commands about the .curt format.
Zero-process Cloudflare Worker.

## Commands

`/curt`, `/tools`, `/adopt`, `/faq` — guild-scoped static responses, no
message-content intent, no external calls at invoke time.

## Setup (Jordan-only, Discord dev portal)

1. Create the Discord app **`.curtbot`** in the
   [developer portal](https://discord.com/developers/applications); bot user on.
   Copy the token, public key, and application ID.
2. OAuth-invite the app to the dotcurt guild with the `applications.commands`
   scope.
3. Set the repo secrets (GitHub): `CLOUDFLARE_API_TOKEN`,
   `CLOUDFLARE_ACCOUNT_ID`.
4. Set the Worker secret (once, via `wrangler secret put`): `DISCORD_PUBLIC_KEY`
   — the only secret the Worker reads at runtime. `DISCORD_APPLICATION_ID`,
   `DISCORD_GUILD_ID`, and `DISCORD_TOKEN` are env vars for `npm run register`
   only (local, at registration time — never a Worker secret).
5. Register the slash commands (after the env vars exist locally):

```
npm run register
```

## Deploy

Push to `main` — `.github/workflows/deploy.yml` runs `npx wrangler deploy`
with `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` from repo secrets.

## Development

```
npm ci
npm test
```
