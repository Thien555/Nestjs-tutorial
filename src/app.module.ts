import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { AppController } from './app.controller'
import { AppService } from './app.service'
import { ArcjetModule } from './lib/arcjet/arcjet.module'
import { AuthModule } from './lib/auth/auth.module'
import { PrismaModule } from './lib/database/prisma.module'
import { UserModule } from './module/user/user.module'
import { HackathonModule } from './module/hackathon/hackathon.module'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // ArcjetModule stays ahead of AuthModule on purpose. Nest registers APP_GUARD
    // providers in import order, so Arcjet's shield and rate limit evaluate before
    // the auth guard runs a session lookup against the database. Spec 0001, AC-11.
    ArcjetModule,
    PrismaModule,
    AuthModule,
    UserModule,
    HackathonModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
