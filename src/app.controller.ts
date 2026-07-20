import { Controller, Get } from '@nestjs/common'
import {
  AllowAnonymous,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth'
import { AppService } from './app.service'

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  /**
   * Public. The global auth guard protects everything by default, so a route that
   * should be reachable without signing in has to say so out loud.
   */
  @Get()
  @AllowAnonymous()
  getHello(): string {
    return this.appService.getHello()
  }

  /**
   * Carries no decorator, so the global guard protects it. This exists to make
   * AC-3 observable: without a valid session cookie it returns 401, with one it
   * returns 200. It is the guard proof, not a product endpoint. Real session data
   * for a client comes from GET /api/auth/get-session.
   */
  @Get('protected')
  getProtected(@Session() session: UserSession) {
    return {
      message: 'Signed in.',
      user: {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
        role: session.user.role,
      },
    }
  }
}
