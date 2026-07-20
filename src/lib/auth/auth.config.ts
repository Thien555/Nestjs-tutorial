import { admin } from 'better-auth/plugins/admin'

/**
 * Shared Better Auth options, per spec 0001.
 *
 * This is the single source of truth for auth configuration. Two callers import
 * it and each attaches its own database adapter:
 *
 *   - auth.module.ts  the running app, adapter built from the injected PrismaService
 *   - auth.cli.ts     the schema generator, adapter built from a throwaway client
 *
 * The only thing that may ever differ between those two is the adapter. Anything
 * else (plugins above all) must live here, or the generated Prisma schema and the
 * running app will drift.
 */

export interface AuthConfigInput {
  secret: string
  baseURL: string
  trustedOrigins: string[]
  useSecureCookies: boolean
}

/**
 * Literal values fixed by spec 0001. They are written out rather than left to
 * library defaults because acceptance criteria depend on them:
 *
 *   - sessionExpiresIn  AC-2, a session lasts 7 days
 *   - cookieCacheMaxAge AC-8, this is what bounds how long a revoked session
 *                       can still be honoured. Raising it weakens AC-8.
 */
const SESSION_EXPIRES_IN_SECONDS = 604800
const SESSION_UPDATE_AGE_SECONDS = 86400
const COOKIE_CACHE_MAX_AGE_SECONDS = 60
const MIN_PASSWORD_LENGTH = 8

export function buildAuthOptions(input: AuthConfigInput) {
  return {
    appName: 'Hackathon Backend',
    secret: input.secret,
    baseURL: input.baseURL,
    trustedOrigins: input.trustedOrigins,

    emailAndPassword: {
      enabled: true,
      // Length over composition rules, per NIST SP 800-63B (spec 0001 security model).
      minPasswordLength: MIN_PASSWORD_LENGTH,
      // Deliberate: verification never blocks sign in. See spec 0001 AC-14 and the
      // premise note in its rationale. If this is ever flipped to true, the account
      // linking hook added in build task 11 can be deleted.
      requireEmailVerification: false,
    },

    session: {
      expiresIn: SESSION_EXPIRES_IN_SECONDS,
      updateAge: SESSION_UPDATE_AGE_SECONDS,
      cookieCache: {
        enabled: true,
        maxAge: COOKIE_CACHE_MAX_AGE_SECONDS,
      },
    },

    advanced: {
      useSecureCookies: input.useSecureCookies,
    },

    // The admin plugin lands here in the FIRST config, not later, so the very first
    // generated migration already carries User.role, User.banned and friends. Adding
    // it after the schema is generated would mean a second migration for no reason.
    // defaultRole is what satisfies AC-10.
    plugins: [admin({ defaultRole: 'user' })],
  }
}
