import { AuthModule as NestBetterAuthModule } from '@thallesp/nestjs-better-auth'
import { Global, Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { PrismaService } from '../database/prisma.service'
import { buildAuthOptions } from './auth.config'

/**
 * Auth infrastructure module, per spec 0001.
 *
 * The package's own module is imported under an alias because it also exports a
 * class called AuthModule, which would collide with this one.
 *
 * forRootAsync is the reason this package was chosen: it gives a factory seam, so
 * the Better Auth instance is built from the PrismaService the Nest container
 * already owns. No second PrismaClient, no `new` anywhere, so the CLAUDE.md rule
 * holds even though Better Auth's documented shape is a module level singleton.
 *
 * Import order matters in AppModule: this must come AFTER ArcjetModule so Arcjet's
 * APP_GUARD is registered first and rate limiting runs before any session lookup
 * hits the database. See spec 0001 build task 7.
 */
@Global()
@Module({
  imports: [
    NestBetterAuthModule.forRootAsync({
      inject: [ConfigService, PrismaService],
      useFactory: (config: ConfigService, prisma: PrismaService) => {
        const trustedOrigins = (config.get<string>('TRUSTED_ORIGINS') ?? '')
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean)

        return {
          auth: betterAuth({
            ...buildAuthOptions({
              secret: config.getOrThrow<string>('BETTER_AUTH_SECRET'),
              baseURL: config.getOrThrow<string>('BETTER_AUTH_URL'),
              trustedOrigins,
              useSecureCookies: config.get<string>('NODE_ENV') === 'production',
            }),
            database: prismaAdapter(prisma, { provider: 'postgresql' }),
          }),
        }
      },
    }),
  ],
})
export class AuthModule {}
