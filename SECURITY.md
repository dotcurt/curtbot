# Security Policy

## Reporting a Vulnerability

Please open a GitHub issue at https://github.com/dotcurt/curtbot/issues for any
security concern. For anything sensitive you would rather not file publicly,
contact the maintainer directly before opening the issue.

## Scope

.curtbot is a zero-process Cloudflare Worker that serves a single
Ed25519-verified `/api/discord/interactions` route. All incoming requests are
signature-verified against the Discord application public key; anything that
fails verification is rejected with a 400.

## Handling

- Reports will be acknowledged and triaged as soon as practical.
- Fixes will land on `main` and ship with the next Worker deploy.
- Please do not test against the live Discord guild without coordination.
