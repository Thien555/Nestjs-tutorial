import { SetMetadata } from '@nestjs/common'

export const RESPONSE_MESSAGE_KEY = 'response_message'

/**
 * Sets the human-readable message the global TransformInterceptor puts in the
 * { statusCode, message, data } envelope. When a handler carries no
 * @ResponseMessage, the interceptor falls back to 'Success'.
 *
 * @example
 *   @Get('all')
 *   @ResponseMessage('Fetched all users')
 *   findAll() { ... }
 */
export const ResponseMessage = (message: string) =>
  SetMetadata(RESPONSE_MESSAGE_KEY, message)
