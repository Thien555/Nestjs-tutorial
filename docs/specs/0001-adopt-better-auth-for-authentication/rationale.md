# 0001. Rationale: adopt Better Auth for cookie session authentication

Decision record for [index.md](index.md). Not needed to build from.

## Context

> ⚠️ Premise note: two choices made during design combine into a real account takeover path, and neither looks dangerous alone. Sign up does not require email verification, and a Google sign in automatically links to any existing account with a matching address. Together they mean an attacker can register `victim@gmail.com` with a password they choose, wait, and then when the real owner signs in with Google that Google identity gets attached to the attacker's account, password and all. The clean fix is to require email verification on sign up, which the engineer declined for demo speed. The fix carried in this spec instead is to gate linking on `emailVerified` being true (AC-6), so the automatic link only happens for accounts that proved ownership of the address. That is why the linking hook in build task 11 exists and why it is not optional. Enabling verification later removes the need for it, which is why it is on the Follow-up list.
>
> A cross check on this spec caught that the first version of that gate had no way out. Nothing set `emailVerified` to true for a password account, so the refusal was permanent, and it hit ordinary users rather than only attackers: sign up by password, later try Google, locked out forever with no remedy, not even a password reset. The gate only works if proving ownership is possible, so AC-14 and build task 10 add send and verify email endpoints, without making verification a condition of signing in. That keeps the engineer's original choice intact while turning a permanent block into a recoverable one. It is worth stating plainly, because a future change that removes the verify email flow silently reintroduces the lockout.

This is a NestJS 11 backend on Express with no authentication of any kind. There is a single `AppController`, a Prisma 7 database layer talking to Postgres through `@prisma/adapter-pg`, and Arcjet registered as a global guard running a shield rule plus a sliding window, both currently in DRY_RUN so nothing is actually blocked. The `User` model in `prisma/schema.prisma` is a placeholder with a comment saying so.

Three forces shape this decision.

The first is `CLAUDE.md`, which bans constructing services directly and requires every infrastructure integration to be a module plus a service under `src/lib/`, injected through Nest's container. Better Auth's documented shape is the opposite: a module level `export const auth = betterAuth({ database: prismaAdapter(prisma) })` evaluated at import time. Something has to give, and the Better Auth CLI makes it worse, because it generates the Prisma schema by statically importing that exported instance. An instance that only exists inside a DI factory is invisible to it.

The second is that this is a backend with no frontend in the repository. Whatever consumes it is a browser application on the same origin, so cookie sessions are the right shape, but nothing in this repository can be tested against a real client until that frontend exists.

The third is that there is already a global guard. Arcjet's `APP_GUARD` runs on every request. Adding a second global guard means their relative order becomes load bearing, because a session lookup is a database query and a rate limiter that runs after it is a rate limiter that does not protect the database.

There is no `docs/scope/`, no `AGENTS.md` and no prior spec. This is the first recorded decision in the project, and it defines the `User` model that every later feature builds on, so getting the shape wrong is expensive to undo.

## Options considered

### Option 1: `@thallesp/nestjs-better-auth`

The community NestJS integration linked from Better Auth's own documentation. It provides `AuthModule.forRoot` and `forRootAsync`, a global `AuthGuard`, and the `@Session()`, `@AllowAnonymous()`, `@OptionalAuth()` and `@Roles()` decorators. It requires `bodyParser: false` on the Nest application and re adds default body parsing for non auth routes itself.

**Pros**:
- `forRootAsync` supports `useFactory` with `inject`, which is exactly the seam needed to build the auth instance from the injected `PrismaService` and satisfy the `CLAUDE.md` rule without hacks.
- Decorators and guard come for free, including `@Roles()`, which the admin requirement needs.
- Actively maintained at 2.7.0 with roughly 17,000 weekly downloads, so the integration bugs are being found by people other than us.
- `disableGlobalAuthGuard` exists as an escape hatch if the Arcjet ordering turns out to be a problem.

**Cons**:
- One more dependency in the critical path, maintained by a single author, pinning `better-auth` below 2.0. A Better Auth major release becomes a waiting game.
- Guard ordering against an existing `APP_GUARD` is not documented anywhere in its README or type definitions.
- Disabling the global body parser is an application wide change made to satisfy one module.

### Option 2: Mount the handler yourself

Call `toNodeHandler(auth)` on the underlying Express instance in `main.ts`, before re registering `express.json()` for everything else, and write the guard, the session parameter decorator and the public route decorator by hand. Roughly sixty lines of code owned outright.

**Pros**:
- No third party integration package, so no peer dependency pin and no waiting on someone else for a Better Auth upgrade.
- Matches how `arcjet.module.ts` and `prisma.service.ts` are already hand wired in this repository, so it reads as native to the codebase.
- Body parser ordering is explicit and visible in `main.ts` rather than being a documented side effect of a library.
- Guard ordering is fully under our control because we write both registrations.

**Cons**:
- Sixty lines of security relevant code that nobody else tests. The guard is the piece where a subtle mistake is an authentication bypass, not a crash.
- Re implements `@Roles()`, hooks and the session decorator that option 1 already ships.
- The maintenance saving is illusory in the short term: a Better Auth upgrade still needs checking, it is just checked by us instead of by the package author.

### Option 3: A hosted authentication provider

Drop Better Auth and use a managed identity service such as Clerk, Auth0 or WorkOS. Sessions, the user table, OAuth and the reset flow all live outside this application.

**Pros**:
- Least code and least security surface owned here. Password storage, breach response and OAuth maintenance become someone else's operational problem.
- Hosted user management screens exist on day one, so the admin requirement partly disappears.

**Cons**:
- The user record lives in a third party system, so every domain table joins to a foreign identifier and local joins on user data become API calls.
- Ongoing cost per monthly active user, and pricing that bites exactly when the product succeeds.
- Vendor migration is famously painful because password hashes are usually not exportable.
- The engineer explicitly asked for Better Auth, and there is no force in Context that a hosted provider solves and Better Auth does not.

## Sub decision: reconciling the DI rule with the schema generator

Given option 1, three shapes were weighed for the conflict between `CLAUDE.md` and the Better Auth CLI.

- **A module level `auth.ts`, as the docs show.** One file, the CLI reads it directly, single source of truth. Rejected because it constructs a `PrismaClient` outside the container, which is the one thing `CLAUDE.md` names explicitly, and it would mean two live database clients in the process.
- **Full DI with the four models hand written into `schema.prisma`.** No second file and no exception to the rule. Rejected because every plugin change then becomes a manual schema merge against a moving target, and the admin plugin alone contributes five columns across two models.
- **A DI factory plus a build time file for the generator (chosen).** The runtime instance is built by the factory; a separate file exists purely so the CLI has something to import.

The obvious weakness of the chosen shape is drift: two files describing the same auth configuration will eventually disagree, usually right after someone adds a plugin. That is solved by making neither file the configuration. A third module, `auth.config.ts`, exports the options object with everything except `database`, and both callers import it. The only thing that can differ between the generator and the running application is which database adapter is attached, which is precisely the thing that should differ.

## Rationale

Option 1 wins on the specific force that dominates this decision: `forRootAsync` with `inject` is a real seam for dependency injection, and it means the `CLAUDE.md` rule survives contact with a library that was not designed for it. Option 2 could reach the same place, but it would get there by writing the authentication guard by hand, and the guard is the single piece of this feature where a quiet mistake is a bypass rather than an error. Trading sixty lines of owned code for a maintained implementation is the right trade when those sixty lines are the ones that decide who gets in.

The body parser objection, which was the strongest argument for option 2 at the start of this design, turned out to be much weaker on inspection. The package's README states it re adds default body parsers for non auth routes, so `@Body()` keeps working elsewhere. That is a claim rather than something proven in this repository, which is why AC-12 promotes it to a hard acceptance criterion with a regression test instead of being trusted.

The guard ordering gap is the honest weak point and is not resolved by this spec. Nothing in the package documents how its global guard sequences against Arcjet's, so the plan relies on Nest's registration order, and build task 7 tests that assumption rather than assuming it. If the test fails, `disableGlobalAuthGuard` makes the ordering explicit, so there is a known way out rather than a redesign.

Option 3 was never a serious contender given the engineer named Better Auth, but it is recorded because the cost profile inverts at scale: if this project ever needs enterprise single sign on and audited access management, a hosted provider stops looking expensive.

On the security posture: closed by default (basis: fail closed as the standard authorisation default) was chosen over opt in protection because the two failure modes are not symmetric. Forgetting `@AllowAnonymous()` breaks a route visibly in development. Forgetting `@UseGuards()` ships an open endpoint that nothing complains about. The cost of the safer default is remembering to mark the health check public, which is a one time annoyance.

On rate limiting: Arcjet's global 100 per minute is a reasonable ceiling for an application and a terrible one for a login endpoint (basis: OWASP guidance on authentication brute force protection). Both layers are kept, with Better Auth applying tight per path limits and Arcjet promoted to LIVE for everything else, because they protect against different things. Arcjet stops abusive traffic before it reaches the application; Better Auth stops credential stuffing that stays politely under the global ceiling.

On passwords: the minimum is length 8 with no composition rules (basis: NIST SP 800-63B, which recommends length over forced character classes and advises against composition rules). Forced symbols and digits push users toward predictable substitutions and password reuse.

## Landscape check

Run on 2026-07-20 against npm, the package repository and the Better Auth documentation. Recorded because several of these facts changed the design.

| Fact | Finding |
|---|---|
| `@thallesp/nestjs-better-auth` version | 2.7.0, published 2026-07-04 |
| Its maintenance signals | roughly 17,000 weekly downloads, 576 stars, 3 open issues |
| Its peer dependencies | `@nestjs/common` and `@nestjs/core` at `^11.1.6`, `better-auth` at `>=1.5.0 <2.0.0` |
| `better-auth` current stable | 1.6.23, published 2026-06-29. No 2.0 exists |
| `forRoot` options shape | `{ auth, disableTrustedOriginsCors?, bodyParser?, middleware?, disableGlobalAuthGuard?, disableControllers? }` |
| `forRootAsync` | supports `useFactory`, `inject` and `imports` |
| Body parsing for other routes | README states the library re adds default body parsers for non auth routes |
| Exported decorators | `@Session()`, `@AllowAnonymous()`, `@OptionalAuth()`, `@Roles()`, plus organisation, permission, endpoint hook and database hook decorators |
| Injectable access to the instance | an exported `AuthService<T>` |
| Guard order against another `APP_GUARD` | **not documented.** This is why build task 7 is a test |
| `accountLinking.trustedProviders` semantics | **not checked.** Whether it only marks a provider eligible for auto linking, or can itself short circuit a `databaseHooks.account.create.before` hook, was never confirmed |

Three items are treated as assumptions in the build plan rather than facts. The guard ordering behaviour above, verified by build task 7. Whether Better Auth documents lazy construction of the instance inside a provider factory (it does not, though `forRootAsync` makes the question moot in practice). And the `trustedProviders` semantics, which the landscape check should have covered and did not: it guards the account takeover path in the premise note above, so build task 11 opens by confirming it against Better Auth's source before anything is wired. If `trustedProviders` can bypass the hook, the gate is not a gate and that task needs redesigning rather than implementing.

## References

**Project sources** (verifiable, in this repo):
- `CLAUDE.md`, the no direct instantiation rule and the `src/lib/<integration>/` module convention, which drove the entire sub decision above
- `src/lib/arcjet/arcjet.module.ts`, the existing global `APP_GUARD` that forces the guard ordering question
- `src/lib/database/prisma.service.ts`, the single injected `PrismaClient` the auth factory attaches to
- `prisma/schema.prisma`, whose placeholder `User` model this decision replaces
- the installed `better-auth-best-practices` skill, for the model name versus table name rule and the plugin import convention
- the installed `create-auth` skill, for the Prisma adapter and migration command sequence

**Practices & standards**:
- fail closed as the default authorisation posture
- NIST SP 800-63B, password length over composition rules
- OWASP authentication guidance on brute force protection of credential endpoints
- account enumeration resistance on password reset endpoints

**Links** (web verified during this design):
- Better Auth NestJS integration: https://better-auth.com/llms.txt/docs/integrations/nestjs.md
- Package on npm: https://www.npmjs.com/package/@thallesp/nestjs-better-auth
- Package repository: https://github.com/thallesp/nestjs-better-auth
- Package README at 2.7.0: https://cdn.jsdelivr.net/npm/@thallesp/nestjs-better-auth@2.7.0/README.md
- Package type definitions at 2.7.0: https://cdn.jsdelivr.net/npm/@thallesp/nestjs-better-auth@2.7.0/dist/index.d.ts
- Better Auth on npm: https://www.npmjs.com/package/better-auth
- Better Auth Express integration, for the manual mount option: https://better-auth.com/docs/integrations/express
- Better Auth Prisma adapter: https://better-auth.com/docs/adapters/prisma
