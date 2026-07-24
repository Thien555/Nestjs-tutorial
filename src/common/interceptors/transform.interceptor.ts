import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { Response } from 'express'
import { map, type Observable } from 'rxjs'
import { RESPONSE_MESSAGE_KEY } from '../decorators/response-message.decorator'

export interface ResponseEnvelope<T> {
  statusCode: number
  message: string
  data: T
}

/**
 * Wraps every controller response in a uniform { statusCode, message, data }
 * envelope.
 *
 * - statusCode is read from the outgoing response object.
 * - message comes from @ResponseMessage() on the handler or its class, and
 *   defaults to 'Success' when neither sets one.
 *
 * Only responses produced by Nest controllers pass through here. Better Auth's
 * /api/auth/* routes are served by raw Express middleware and never reach the
 * interceptor pipeline, so their payloads stay in Better Auth's own shape.
 *
 * Thrown errors bypass this interceptor (they go to the exception layer), so
 * error bodies keep Nest's default shape rather than this envelope.
 */
@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<
  T,
  ResponseEnvelope<T>
> {
  constructor(private readonly reflector: Reflector) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ResponseEnvelope<T>> {
    const response = context.switchToHttp().getResponse<Response>()
    const message =
      this.reflector.getAllAndOverride<string>(RESPONSE_MESSAGE_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? 'Success'

    return next.handle().pipe(
      map((data: T) => ({
        statusCode: response.statusCode,
        message,
        data,
      })),
    )
  }
}
