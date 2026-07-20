import 'dotenv/config'
import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../../generated/prisma/client'
import { buildAuthOptions } from './auth.config'

/**
 * BUILD TIME ONLY. Never imported by the running application.
 *
 * This file exists for one reason: `@better-auth/cli generate` reads the Prisma
 * models off a statically importable `auth` instance, and the real instance is
 * built inside a Nest factory where the CLI cannot see it (spec 0001, the sub
 * decision in rationale.md).
 *
 * It is therefore the ONE deliberate exception to the CLAUDE.md rule against
 * constructing a client directly. It is excluded from tsconfig.build.json, so it
 * never reaches dist/ and never opens a second connection pool at runtime.
 *
 * Regenerate the schema with:
 *   npx @better-auth/cli@latest generate --config src/lib/auth/auth.cli.ts --output prisma/schema.prisma
 *
 * Re-run it after changing the plugin list in auth.config.ts.
 */
const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DATABASE_URL ?? '',
  }),
})

export const auth = betterAuth({
  ...buildAuthOptions({
    secret: process.env.BETTER_AUTH_SECRET ?? 'cli-placeholder-secret',
    baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3000',
    trustedOrigins: [],
    useSecureCookies: false,
  }),
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
})
