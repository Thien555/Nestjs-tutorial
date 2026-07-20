# 0001. Adopt Better Auth for cookie session authentication

**Date**: 2026-07-20
**Status**: In Progress

## Summary

This project has no authentication yet. We are adding it with Better Auth, a TypeScript authentication library you host yourself, wired into NestJS through the community package `@thallesp/nestjs-better-auth`. Users will sign in with email and password or with Google, sessions live in a cookie backed by rows in Postgres, and every route is protected unless it opts out. The build must respect one rule that is already in `CLAUDE.md`: nothing constructs a `PrismaClient` directly, so the auth instance is built by a Nest factory that injects the existing `PrismaService`.

## Rationale

Reasoning, the options weighed, the landscape check and the references: see [rationale.md](rationale.md). It also carries a premise note about a security interaction between two of the choices below, which is worth reading before building.

## Requirements

**User stories**:

- As a visitor, I want to create an account with my email and a password so that I can use the product.
- As a visitor, I want to sign in with Google so that I do not have to manage another password.
- As a user who forgot my password, I want a reset link by email so that I can get back into my account.
- As a user, I want my session to persist for a week so that I am not signing in constantly.
- As an admin, I want privileged endpoints that ordinary users cannot reach so that I can manage the system.
- As a developer on this codebase, I want new routes to be protected by default so that I cannot leak one by forgetting a decorator.

**Acceptance criteria** (the contract, each independently checkable):

- **AC-1**: A visitor can create an account with email, name and password. The response sets a session cookie and the user is signed in immediately, with no email confirmation step blocking them.
- **AC-2**: A registered user can sign in with email and password and receives a session cookie valid for 7 days.
- **AC-3**: A request to any route without a valid session is rejected with 401, unless that route carries `@AllowAnonymous()` or `@OptionalAuth()`.
- **AC-4**: A signed in user can sign out. The session row is removed, so replaying the same cookie afterwards returns 401.
- **AC-5**: A visitor can sign in with Google. When no account exists for that Google email, an account is created with the name and avatar Google returns.
- **AC-6**: When a Google sign in matches an existing account whose `emailVerified` is true, the Google account links to it and the user lands in that account. When the existing account's `emailVerified` is false, linking is refused, and the callback redirects the browser to `AUTH_ERROR_URL` carrying a reason code. It does not return a JSON 403, which a full page OAuth redirect would swallow. The refusal is recoverable rather than permanent, see AC-14.
- **AC-7**: Requesting a password reset sends an email containing a link valid for 1 hour. The HTTP response is byte for byte identical whether or not that address has an account, so the endpoint cannot be used to discover who is registered.
- **AC-8**: Completing a password reset sets the new password and deletes every existing session row for that user. Revocation is bounded, not instant: a signed cookie cache blob already in a browser cannot be withdrawn, so with `cookieCache.maxAge` at 60 seconds a stolen session stops working within 60 seconds of the reset, at its next cache refresh.
- **AC-9**: A user whose `role` is `admin` can call the admin plugin endpoints. A user whose `role` is `user` receives 403 from the same endpoints.
- **AC-10**: A newly created account has `role` set to `user`, whether it was created by password or by Google.
- **AC-11**: Repeated failed sign in attempts from one client are rejected by Better Auth's own limit well before the global Arcjet ceiling of 100 requests per minute is reached, and Arcjet's rules evaluate before any database session lookup happens.
- **AC-12**: Controllers other than the auth routes still receive parsed JSON bodies through `@Body()`, even though the Nest global body parser is disabled.
- **AC-13**: With `NODE_ENV=production`, session cookies carry the `Secure` flag, and a POST to `/api/auth/sign-in/email` whose `Origin` header is not listed in `TRUSTED_ORIGINS` is rejected with 403. Note the scope: `trustedOrigins` guards Better Auth's own mounted routes, not arbitrary Nest controllers.
- **AC-14**: A user can request a verification email and click its link to set their `emailVerified` to true. Verification is never required in order to sign in, so an unverified account stays fully usable. This is the path that makes an AC-6 refusal recoverable instead of a permanent lockout.

## Decision

**Chosen option**: Option 1: Better Auth mounted through `@thallesp/nestjs-better-auth`, with a shared config object feeding both a DI built runtime instance and a build time file for the schema generator.

Better Auth is adopted as the authentication layer. It mounts through the community NestJS package, which handles the route wiring, the global guard and the parameter decorators. The auth options live in one shared module that two callers import: a Nest factory that injects `PrismaService` for the running application, and a small file that the Better Auth CLI reads to generate the Prisma schema.

**Implementation skills**: `better-auth-best-practices` (`.agents/skills/better-auth-best-practices/`) · `create-auth` (`.agents/skills/create-auth/`) · `resend` (`resend/resend-skills`, `.agents/skills/resend/`) · `email-best-practices` (`resend/resend-skills`, `.agents/skills/email-best-practices/`)

## Feature design

**Data model sketch**

Better Auth's CLI owns these four models. Fields marked *(admin)* come from the admin plugin.

`User`
| Field | Type | Notes |
|---|---|---|
| `id` | String | primary key |
| `name` | String | required, from sign up form or Google profile |
| `email` | String | required, unique |
| `emailVerified` | Boolean | default false. Load bearing: gates account linking, see AC-6 |
| `image` | String? | nullable, Google avatar URL |
| `role` | String? | *(admin)* default `user` |
| `banned` | Boolean? | *(admin)* nullable |
| `banReason` | String? | *(admin)* nullable |
| `banExpires` | DateTime? | *(admin)* nullable |
| `createdAt` | DateTime | |
| `updatedAt` | DateTime | |

`Session`
| Field | Type | Notes |
|---|---|---|
| `id` | String | primary key |
| `token` | String | unique, the value carried in the cookie |
| `expiresAt` | DateTime | now plus 7 days at creation |
| `ipAddress` | String? | nullable |
| `userAgent` | String? | nullable |
| `userId` | String | foreign key to `User.id`, cascade delete |
| `impersonatedBy` | String? | *(admin)* nullable |
| `createdAt` / `updatedAt` | DateTime | |

`Account` (one row per sign in method per user)
| Field | Type | Notes |
|---|---|---|
| `id` | String | primary key |
| `accountId` | String | provider's own user id, or the user id for password accounts |
| `providerId` | String | `credential` for password, `google` for Google |
| `userId` | String | foreign key to `User.id`, cascade delete |
| `password` | String? | nullable, hashed, only on `credential` rows |
| `accessToken` / `refreshToken` / `idToken` | String? | nullable, OAuth only |
| `accessTokenExpiresAt` / `refreshTokenExpiresAt` | DateTime? | nullable |
| `scope` | String? | nullable |
| `createdAt` / `updatedAt` | DateTime | |

`Verification` (password reset and email verification tokens)
| Field | Type | Notes |
|---|---|---|
| `id` | String | primary key |
| `identifier` | String | what the token is for |
| `value` | String | the token |
| `expiresAt` | DateTime | 1 hour for reset tokens |
| `createdAt` / `updatedAt` | DateTime | |

The placeholder `User` model currently in `prisma/schema.prisma` is replaced by the generated one. Its `id`, `email`, `name`, `createdAt` and `updatedAt` all survive in shape, so this is an additive migration on top of `20260720083814_init` rather than a reset.

**State transitions**

Session: `created` (on sign up or sign in) → `active` → `expired` (after 7 days) or `revoked` (sign out, or password reset which revokes all).

Account linking: `unlinked` → `linked` only when the target `User.emailVerified` is true. Otherwise the transition is refused and the state stays `unlinked`.

**API surface**

Every route below is served by Better Auth under the `basePath` of `/api/auth`. No Nest controller is written for any of them.

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `/api/auth/sign-up/email` | POST | `email:string` (req), `password:string` (req), `name:string` (req) | user, session cookie | public | 400 invalid, 422 email taken |
| `/api/auth/sign-in/email` | POST | `email:string` (req), `password:string` (req) | user, session cookie | public | 401 bad credentials, 429 rate limited |
| `/api/auth/sign-in/social` | POST | `provider:"google"` (req), `callbackURL:string` (opt) | redirect URL | public | 400 unknown provider |
| `/api/auth/callback/google` | GET | provider query params | redirect, session cookie | public | 400 bad state; linking refusal redirects to `AUTH_ERROR_URL`, never a JSON body |
| `/api/auth/sign-out` | POST | none | success | session | 401 no session |
| `/api/auth/get-session` | GET | none | user, session, or null | optional | none |
| `/api/auth/forget-password` | POST | `email:string` (req), `redirectTo:string` (opt) | always success | public | 429 rate limited |
| `/api/auth/reset-password` | POST | `token:string` (req), `newPassword:string` (req) | success | public | 400 token expired or unknown |
| `/api/auth/send-verification-email` | POST | `email:string` (req), `callbackURL:string` (opt) | always success | public | 429 rate limited |
| `/api/auth/verify-email` | GET | `token:string` (req) | redirect, sets `emailVerified` true | public | 400 token expired or unknown |
| `/api/auth/list-sessions` | GET | none | sessions for current user | session | 401 no session |
| `/api/auth/admin/list-users` | GET | `limit:number` (opt), `offset:number` (opt) | paginated users | role `admin` | 401, 403 not admin |
| `/api/auth/admin/set-role` | POST | `userId:string` (req), `role:string` (req) | updated user | role `admin` | 403 not admin, 404 unknown user |
| `/api/auth/admin/ban-user` | POST | `userId:string` (req), `banReason:string` (opt) | updated user | role `admin` | 403 not admin |

**Value sourcing**

| Action | Value produced / displayed | Source |
|---|---|---|
| any protected request | current user id | `Session.token` from the cookie, joined to `Session.userId` |
| any protected request | current user role | `User.role` column, written by the admin plugin |
| sign up (password) | `role` = `user` | `admin({ defaultRole: 'user' })` in the shared auth config |
| sign up (password) | `emailVerified` = false | Better Auth default. Deliberate, and it is what AC-6 keys on |
| sign up (Google) | `emailVerified` = true | Google's `email_verified` claim in the OAuth id token |
| sign up (Google) | name, avatar | Google userinfo response mapped to `User.name` and `User.image` |
| password reset request | reset link URL | `BETTER_AUTH_URL` env var plus the token row in `Verification` |
| password reset request | reset token lifetime | literal `emailAndPassword.resetPasswordTokenExpiresIn = 3600` (seconds) in the shared config. An explicit override, not a library default |
| verify email | `emailVerified` becomes true | the `/api/auth/verify-email` endpoint, the only path that sets it for a password account |
| sign in or sign up | session lifetime | literal `session.expiresIn = 604800` (7 days, seconds) in the shared config. An explicit override |
| any protected request | session cache window | literal `session.cookieCache.maxAge = 60` (seconds) in the shared config. This value is what bounds AC-8 |
| Google callback, linking refused | redirect destination | `AUTH_ERROR_URL` env var, passed as the provider's `errorCallbackURL` |
| password reset email | sender address | `MAIL_FROM` env var, passed to `MailService` |
| password reset email | delivery outcome | Resend API response. Deliberately not surfaced to the caller, see AC-7 |
| account linking on Google callback | link or refuse | `User.emailVerified` of the matching account, checked in a `databaseHooks.account.create.before` hook |
| any response | cookie `Secure` flag | derived from `NODE_ENV === 'production'` |
| any request | allowed origin list | `TRUSTED_ORIGINS` env var, comma separated, split at config build time |
| sign in attempt | rate limit verdict | two sources: Arcjet's global sliding window of 100 per minute, then Better Auth's per path limit of 5 per 10 minutes |
| password reset request | rate limit verdict | Better Auth per path limit of 3 per hour, keyed on client IP |

**Key invariants**

- `User.email` is unique across the whole table, regardless of which provider created the row.
- A `User` never has two `Account` rows with the same `providerId`.
- An `Account` row with `providerId = "credential"` always has a non null `password`; every other provider row always has it null.
- A Google `Account` row is only ever created against an existing `User` when that user's `emailVerified` is true. This is the invariant AC-6 protects and it is the one most likely to be broken by a careless config change.
- `User.emailVerified` becomes true by exactly two routes: consuming a token from `/api/auth/verify-email`, or being created by a Google sign in where Google asserted the address. Nothing else may set it, because the linking gate above trusts it completely.
- Deleting a `User` cascades to all their `Session` and `Account` rows. No orphans.
- **The Better Auth CLI owns `User`, `Session`, `Account` and `Verification` in `prisma/schema.prisma`.** Domain fields are never added to those models by hand. They go through `user.additionalFields` in the shared auth config, or into a separate model with a foreign key. Editing the generated models directly means the next `generate` silently reverts the change.

**Security model**

- **Default posture is closed.** The library's `AuthGuard` is registered globally, so an unannotated route requires a session. Making something public is a deliberate act. The two escape decorators are not interchangeable and the build must not treat them as such: `@AllowAnonymous()` skips the guard entirely, so `@Session()` on that route may be undefined and any code reading it must handle that. `@OptionalAuth()` still resolves a session when a valid cookie is present and passes when it is not, so `@Session()` is populated for signed in callers and absent otherwise. Use `@AllowAnonymous()` for genuinely public routes such as the health check, and `@OptionalAuth()` only where behaviour should differ for signed in users.
- **Roles**: two, `user` and `admin`. `admin` is granted by hand with a direct database update; there is no self service promotion path and no seeding code. Admin only endpoints come from the plugin and are gated on `User.role`.
- **Ownership**: every user reads and writes only their own sessions. The admin plugin endpoints are the only cross user read path.
- **Passwords**: hashed by Better Auth (scrypt by default). Minimum length 8, no composition rules, because length beats forced symbol classes.
- **Session theft**: mitigated by a 7 day expiry, `HttpOnly` and `SameSite=Lax` cookies, `Secure` in production, and full session revocation on password reset, bounded by the 60 second cookie cache window described in AC-8.
- **Enumeration**: the password reset endpoint returns the same response for known and unknown addresses, and sends the email without awaiting it so the two paths take comparable time. Matching the response body alone leaves a timing oracle open. The same applies to `/api/auth/send-verification-email`.
- **Secrets**: `BETTER_AUTH_SECRET`, the Google client secret and the Resend key are read from environment variables through `ConfigService` and never committed.
- **Compliance scope**: none identified. This stores email, name and avatar URL, which is personal data, but no payment, health or regulated data. No formal regime (GDPR, SOC2, HIPAA, PCI) has been declared for this project. Revisit if that changes.
- **What is logged**: sign in failures with IP and timestamp. Never a password, token, session id or reset link.

**Configuration required**

- `BETTER_AUTH_SECRET`: signing key for sessions and tokens. At least 32 characters. Generate with `openssl rand -base64 32`.
- `BETTER_AUTH_URL`: the public base URL of this API. Used to build reset links and the OAuth callback.
- `TRUSTED_ORIGINS`: comma separated list of origins allowed to call the auth routes.
- `GOOGLE_CLIENT_ID`: Google OAuth client id.
- `GOOGLE_CLIENT_SECRET`: Google OAuth client secret.
- `RESEND_API_KEY`: Resend API key for sending the reset email.
- `MAIL_FROM`: sender address on outgoing mail. Resend's test sender works before a domain is verified.
- `AUTH_ERROR_URL`: page the OAuth callback redirects to when linking is refused, carrying a reason code. Needed because a browser mid redirect cannot show a JSON error.

Prerequisite before coding starts: a Google Cloud OAuth client must exist, with `${BETTER_AUTH_URL}/api/auth/callback/google` registered as an authorised redirect URI, and a Resend account must exist with an API key issued.

**Critical test scenarios**

- Happy path: sign up with email and password, then call a protected route with the returned cookie and get 200. Verifies **AC-1**, **AC-3**.
- Happy path: request a verification email, consume the token, and confirm `emailVerified` flips to true while sign in worked fine before it. Verifies **AC-14**.
- Failure case: a user signs up by password with an address, never verifies it, then that address signs in with Google. Linking must be refused and the browser must land on `AUTH_ERROR_URL`, not receive a JSON body. Then the same user verifies their email and retries Google, and linking must now succeed. The second half is the important half: it is what proves the refusal is recoverable. Verifies **AC-6**, **AC-14**.
- Failure case: request a password reset for an address that has no account. Response body and response time must both be indistinguishable from the registered case. Verifies **AC-7**.
- Failure case: complete a password reset while holding a session cookie issued before the reset, then poll the protected route. It must return 401 within 60 seconds. Verifies **AC-8**.
- Failure case: POST a JSON body to the throwaway non auth route added in build task 6 and read it with `@Body()`. It must be parsed. This is the regression test for disabling the global body parser. Verifies **AC-12**.
- Auth/permission: a `user` role account calls `/api/auth/admin/list-users` and receives 403, not 200 and not 500. Verifies **AC-9**.
- Auth/permission: hammer `/api/auth/sign-in/email` with wrong passwords. Better Auth must reject with 429 after 5 attempts, well before Arcjet's 100, and the Arcjet guard must be observed running first. Verifies **AC-11**.
- Config: boot with `NODE_ENV=production` and confirm the `Secure` flag on the session cookie, then POST to `/api/auth/sign-in/email` with an `Origin` header absent from `TRUSTED_ORIGINS` and confirm a 403. Verifies **AC-13**.
- Google, automated: stub the Google token and userinfo endpoints so a new account is created with `role` of `user` without a live consent screen. Verifies **AC-5**, **AC-10**.
- Google, manual: one real end to end round trip against a live Google client on a staging host with a publicly reachable `BETTER_AUTH_URL`. Not automatable in CI, and deliberately so. Confirms **AC-5** against the real provider.

## Build plan

Ordered as a thin end to end slice first, then thickened. Tasks 1 to 5 exist to get one real user signing in against real Postgres as early as possible; nothing after task 5 is needed for that to work.

1. ✅ Install `better-auth`, `@thallesp/nestjs-better-auth` and `resend`. Add every variable from **Configuration required** to `.env.example` with empty values. Groundwork for all ACs.
2. ✅ Write `src/lib/auth/auth.config.ts`, exporting the shared options object with **no** `database` key. Set the literal values this spec fixes: `session.expiresIn = 604800`, `session.cookieCache = { enabled: true, maxAge: 60 }`, `emailAndPassword.resetPasswordTokenExpiresIn = 3600`. Both later callers import this one object. Groundwork for all ACs.
3. ✅ Write `src/lib/auth/auth.cli.ts` for the schema generator only: it imports the shared config and attaches a plain `PrismaClient`, with a comment saying why it is exempt from the `CLAUDE.md` rule. Exclude it from `tsconfig.build.json`. Run `npx @better-auth/cli generate --config src/lib/auth/auth.cli.ts --output prisma/schema.prisma`, then **stop and read the diff before migrating**: the generator rewrites the placeholder `User` model and this is the one chance to catch it dropping something. Then `npm run db:migrate`. Satisfies **AC-1**, **AC-2**, **AC-10**.
4. ✅ Write `src/lib/auth/auth.module.ts`. Import the package's module under an alias (`AuthModule as NestBetterAuthModule`) because its exported name collides with ours, and wrap `NestBetterAuthModule.forRootAsync({ useFactory, inject: [PrismaService, ConfigService] })` inside a project owned `@Global()` class named `AuthModule`. Note that `forRootAsync` returns a `DynamicModule` value, so `@Global()` decorates the wrapper class, never the call result. The factory builds the instance from the shared config plus `prismaAdapter(prisma, { provider: 'postgresql' })`. Satisfies **AC-1**, **AC-2**.
5. ✅ Set `bodyParser: false` in `main.ts`, import our `AuthModule` into `AppModule` **after** `ArcjetModule`, and mark the existing `AppController` routes `@AllowAnonymous()`. **Thin slice checkpoint: sign up, sign in and one protected route must now work end to end against real Postgres.** Satisfies **AC-1**, **AC-2**, **AC-3**, **AC-4**. Built with `GET /protected` on `AppController` as the guard proof, since AC-3 needs an observable protected route and `AppController` had only a public `GET /`.
6. Add a POST route on a non auth controller that echoes its body, since `AppController` currently has only `GET /` and there is nothing to test against. Then write the regression test asserting `@Body()` is populated on it. Satisfies **AC-12**.
7. Write a test asserting the Arcjet guard evaluates before the auth guard. If registration order turns out not to control this, fall back to `disableGlobalAuthGuard: true` and register both guards explicitly in the intended order. Satisfies **AC-11**.
8. Build `src/lib/mail/mail.module.ts` and `mail.service.ts` wrapping Resend, reading `RESEND_API_KEY` and `MAIL_FROM` from `ConfigService`, marked `@Global()`. Define its one public method explicitly so task 9 and task 10 have a contract to call: `send(to: string, subject: string, html: string): Promise<void>`, which resolves on send failure and logs rather than throwing, because no auth path may fail on mail delivery. Groundwork for **AC-7**, **AC-14**.
9. Wire `emailAndPassword.sendResetPassword` to `MailService`, and set `onPasswordReset` to delete all sessions for the user. Do **not** await the send inside the handler: both the known and unknown address paths must return in comparable time or the identical response body is undone by a timing oracle. Satisfies **AC-7**, **AC-8**.
10. Wire `emailVerification.sendVerificationEmail` to `MailService`, leaving `requireEmailVerification` false so verification never blocks sign in. This is what makes an AC-6 refusal recoverable and it must land before task 11. Satisfies **AC-14**.
11. Add Google to `socialProviders` with `errorCallbackURL` set from `AUTH_ERROR_URL`, set `account.accountLinking.enabled` with `trustedProviders: ['google']`, and add the `databaseHooks.account.create.before` hook that throws `APIError('FORBIDDEN', ...)` when the target `User` has `emailVerified` false. **Before wiring this, confirm from Better Auth's source, not its README, that `trustedProviders` only controls which providers are eligible for auto linking and cannot itself bypass the hook.** If it can, the hook is not a sufficient gate and this task needs redesigning. Satisfies **AC-5**, **AC-6**.
12. Add the `admin` plugin with `defaultRole: 'user'`, and document the SQL for promoting the first admin by hand in the repo README. Satisfies **AC-9**, **AC-10**.
13. Add Better Auth's `rateLimit` config: 5 attempts per 10 minutes on `/sign-in/email` keyed on IP plus email, 3 per hour on `/forget-password` and `/send-verification-email` keyed on IP. Then flip `ARCJET_MODE` to `LIVE`. Satisfies **AC-11**.
14. Set `advanced.useSecureCookies` from `NODE_ENV` and populate `trustedOrigins` by splitting `TRUSTED_ORIGINS`. Satisfies **AC-13**.

## Consequences

**Positive**

- Authentication is not hand written. Password hashing, token expiry, CSRF (cross site request forgery) protection and OAuth state handling are the library's problem, and those are exactly the places bespoke auth gets breached.
- Closed by default means a forgotten decorator produces a 401, not a data leak. The failure mode is a broken feature, which you notice, instead of an open endpoint, which you do not.
- The DI factory keeps the `CLAUDE.md` rule intact. There is still exactly one `PrismaClient` in the running process, owned by Nest.
- One shared config object means the schema generator and the running application cannot drift on plugin configuration, which is the usual way this two file pattern goes wrong.
- Adding a sign in method later (magic link, passkey, another OAuth provider) is a config change plus a regenerate, not a redesign.

**Negative / tradeoffs**

- **A community package sits in the critical path.** `@thallesp/nestjs-better-auth` is maintained by one author and pins `better-auth` below 2.0. When Better Auth ships a major version, this project waits for that package to catch up, or drops to mounting the handler by hand.
- **Guard ordering is undocumented.** The package does not state how its global guard orders against another `APP_GUARD`. This spec relies on Nest's registration order, which is why task 7 exists as a test rather than an assumption.
- **The global body parser is off.** The package's README says it re adds default parsing for non auth routes, so this should be invisible. It is still a whole application setting changed for one feature, which is why AC-12 is a hard acceptance criterion and not a footnote.
- **`prisma/schema.prisma` is now partly generated.** Four models are owned by a tool. Anyone adding domain fields to `User` by hand will lose them at the next generate, and nothing warns them.
- **The CLI file constructs a `PrismaClient` directly**, which is precisely what `CLAUDE.md` bans. It is exempt because it never runs as part of the application, but it is a real exception to a rule that was previously absolute, and it needs a comment saying so.
- **Verification exists but is never required**, so an unverified address can hold and use an account indefinitely. That is a deliberate trade for demo speed, and it is the whole reason the linking gate in task 11 has to exist. Anyone later tempted to remove that hook must turn on `requireEmailVerification` in the same change, or they reopen the takeover path.
- **The verify email flow is load bearing, not a nicety.** It is the only way a password account can ever reach `emailVerified: true`, so it is the only escape from an AC-6 refusal. If task 10 is skipped or its mail delivery quietly fails, users hit a permanent lockout with no obvious cause.

**Neutral**

- Two new infrastructure modules appear under `src/lib/`, following the pattern `arcjet` and `database` already set.
- Arcjet moves from DRY_RUN to LIVE, which changes behaviour for every existing route, not just the auth ones. Worth watching the first day.
- Sessions are database backed, so every cache miss is a query. The cookie cache keeps that off the hot path, at the cost of a bounded revocation delay. Be precise about why: the cache is a self contained signed cookie, so deleting session rows does not reach back and invalidate a blob already sitting in a browser. Revocation lands at the next refresh, which is why `maxAge` is set to 60 seconds rather than the library default. Raising that number directly weakens AC-8 and must not be done casually.

## Follow-up

- [ ] Decide whether `MailModule` deserves its own spec. It is being introduced here for one email, but it is shared infrastructure that the next notification feature will reuse, and at that point its provider choice stops being an auth decision.
- [ ] No `AGENTS.md` exists in this repo, only `CLAUDE.md`. The auth conventions this spec establishes (the shared config object, the generated model rule, closed by default routing) belong in `src/lib/auth/AGENTS.md` once one exists. Run `/audit` to bootstrap it.
- [ ] The `better-auth-best-practices` and `create-auth` skills, plus the `resend` bundle installed during this design (`resend`, `resend-cli`, `email-best-practices`, `react-email`, `agent-email-inbox`), all sit under `.agents/skills/` unreferenced by any context file, so nothing tells a future session they exist. Note that `react-email` and `agent-email-inbox` came along with the bundle and are not relevant to this project.
- [ ] Connect the official Resend MCP server (`resend/resend-mcp`) if you want a session to send test emails and read delivery status against the real account while building tasks 8 to 10. It is a config step on your side; nothing here depends on it.
- [ ] Revisit whether email verification should become mandatory once the mail plumbing is proven. Setting `requireEmailVerification` to true would let the linking hook in task 11 be deleted, which removes the most delicate piece of security logic in this spec. The tradeoff is the one declined during design: every account needs a working inbox before first sign in.
- [x] Enrolled on the scope as the *Authentication and sessions* feature in `docs/scope/scope.md`, so `/develop` advances this spec's status as the build progresses.
