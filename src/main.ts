import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module'

async function bootstrap() {
  // bodyParser: false is required by Better Auth, which reads the raw request body.
  // Other controllers keep working: @thallesp/nestjs-better-auth implements NestModule
  // and re-registers the default JSON and urlencoded parsers for non auth routes.
  // Spec 0001 AC-12 is the regression test guarding this.
  const app = await NestFactory.create(AppModule, { bodyParser: false })
  await app.listen(process.env.PORT ?? 3000)
}
bootstrap()
