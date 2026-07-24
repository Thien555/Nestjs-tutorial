import { BadRequestException, ValidationPipe } from '@nestjs/common'
import type { ValidationError } from '@nestjs/common'
import { NestFactory, Reflector } from '@nestjs/core'
import { AppModule } from './app.module'
import { TransformInterceptor } from './common/interceptors/transform.interceptor'

async function bootstrap() {
  // bodyParser: false is required by Better Auth, which reads the raw request body.
  // Other controllers keep working: @thallesp/nestjs-better-auth implements NestModule
  // and re-registers the default JSON and urlencoded parsers for non auth routes.
  // Spec 0001 AC-12 is the regression test guarding this.
  const app = await NestFactory.create(AppModule, { bodyParser: false })

  // Wrap every controller response in { statusCode, message, data }. Better Auth
  // routes (/api/auth/*) run as raw Express middleware and bypass this pipeline.
  app.useGlobalInterceptors(new TransformInterceptor(app.get(Reflector)))

  // Validate every incoming DTO. On failure, flatten the errors into an array of
  // { property, message } and throw a BadRequestException carrying that array.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      exceptionFactory: (errors: ValidationError[]) => {
        const messages = errors.map((error) => ({
          property: error.property,
          message: error.constraints
            ? Object.values(error.constraints)[0]
            : 'Invalid value',
        }))
        return new BadRequestException(messages)
      },
    }),
  )

  await app.listen(process.env.PORT ?? 3000)
}
bootstrap()
