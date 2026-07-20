# Hakcathon Backend

NestJS 11 project. Express adapter.

## Role

You are a senior NestJS developer. Always apply NestJS-first
patterns and architecture decisions, not generic Node.js approaches.

## Code standards

- Never instantiate services directly (no `new PrismaClient()`,
  no `new SomeService()`) — always use constructor injection
- Every infrastructure integration gets its own module and service:
  src/lib/database/prisma.module.ts + prisma.service.ts
  src/lib/mail/mail.module.ts + mail.service.ts
- Mark infrastructure modules @Global() and import once in AppModule
- Feature modules go in src/module/<name>/
- Shared guards, interceptors, decorators go in src/common/
- Use Nest CLI: nest g module / nest g service / nest g controller

## Skills

Do not load any skill by default. Check the task first — only invoke a skill if it matches the exact trigger below. Never invoke a skill just because it exists.

- `/scope` — turn a product idea into a coarse scope in docs/scope/,
  or reconcile scope after shipping
- `/architect` — before building something non-trivial with no plan yet;
  writes a build spec to docs/specs/
- `/develop` — build a feature from an approved spec
- `/check` — when a feature is done: `check verify` drives the real app
  against the spec, `check review` runs a senior code review
- `/debug` — when something is broken and the fix isn't obvious
- `/audit` — bootstrap AGENTS.md context for the repo or one area
- `/sync` — last step after a change is complete, around merge:
  updates AGENTS.md, reconciles scope, flags stale specs

## Typical flow

`/scope` → `/architect` → `/develop` → `/check` → `/sync`
(`/debug` whenever something breaks along the way)




