import {
  ArcjetGuard,
  ArcjetModule as ArcjetCore,
  shield,
  slidingWindow,
} from '@arcjet/nest'
import { Global, Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { APP_GUARD } from '@nestjs/core'

/**
 * Arcjet infrastructure module.
 *
 * Registers ArcjetGuard as an APP_GUARD so every route is protected without
 * per-controller wiring. Rules stay in DRY_RUN (log only, never block) until
 * ARCJET_MODE=LIVE, so the shape of real traffic can be checked first.
 */
@Global()
@Module({
  imports: [
    ArcjetCore.forRootAsync({
      isGlobal: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const mode =
          config.get<string>('ARCJET_MODE') === 'LIVE' ? 'LIVE' : 'DRY_RUN'

        return {
          key: config.getOrThrow<string>('ARCJET_KEY'),
          rules: [
            // WAF: blocks SQLi, XSS and other common attacks.
            shield({ mode }),
            // 100 requests per minute, keyed on client IP by default.
            slidingWindow({ mode, interval: '1m', max: 100 }),
          ],
        }
      },
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: ArcjetGuard }],
})
export class ArcjetModule {}
