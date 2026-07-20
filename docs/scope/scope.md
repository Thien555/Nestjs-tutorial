# Scope

**Approach:** Tracer Bullet. Stand up a thin slice end to end through every layer first, then thicken it.
**Workflow:** Full

## At a glance

| Feature | Status | Spec |
|---|---|---|
| Authentication and sessions | in-progress | [0001](../specs/0001-adopt-better-auth-for-authentication/index.md) |

## Authentication and sessions

People need accounts. Sign in with email and password or with Google, stay signed in for a week, recover a forgotten password by email, and let a small number of admins reach privileged endpoints that ordinary users cannot.

**Done when:** a visitor can create an account, sign in either way, lose and recover their password, and every route in the application refuses unauthenticated callers unless it explicitly opts out.

- [x] Design it (spec): [0001](../specs/0001-adopt-better-auth-for-authentication/index.md)
- [ ] Build it: `/develop authentication` · code in `src/lib/auth/`
  - [x] Working sign in end to end against real Postgres: dependencies, shared config, generated schema and migration, the DI wired auth module, and the global guard. Covers AC-1, AC-2, AC-3, AC-4, AC-10.
  - [ ] Prove the two risky pieces of wiring: that other controllers still parse JSON bodies with the global parser off, and that Arcjet's guard runs before the auth guard. Covers AC-11, AC-12.
  - [ ] Email flows behind a Resend backed MailModule: password reset with bounded session revocation, plus the verify email path that makes a linking refusal recoverable. Covers AC-7, AC-8, AC-14.
  - [ ] Google sign in with the account linking gate, including confirming `trustedProviders` cannot bypass the hook before wiring it. Covers AC-5, AC-6.
  - [ ] Roles, rate limits and production cookie settings. Covers AC-9, AC-11, AC-13.
- [ ] Verify it: `/check verify authentication`
- [ ] Test it: `/test authentication`

## Deferred

Not blocking anything. Surfaced by spec 0001.

- Decide whether `MailModule` deserves its own spec once a second feature needs to send email. Right now its provider choice is buried in an auth decision.
- Bootstrap `AGENTS.md` for the repo and for `src/lib/auth/`. Only `CLAUDE.md` exists, so the auth conventions spec 0001 establishes have nowhere durable to live. Run `/audit`.
- Reference the installed skills from a context file. `better-auth-best-practices`, `create-auth` and the `resend` bundle sit in `.agents/skills/` with nothing pointing at them.
- Connect the Resend MCP server (`resend/resend-mcp`) if you want live delivery inspection while building the mail work.
- Revisit making email verification mandatory. Turning it on lets the account linking hook be deleted, which removes the most delicate security logic in spec 0001.
