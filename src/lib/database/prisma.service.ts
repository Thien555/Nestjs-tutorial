import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../../generated/prisma/client'

/**
 * Prisma Postgres connection, owned by the Nest DI container.
 *
 * Extends PrismaClient so feature services inject this one class instead of
 * constructing a client themselves. Prisma 7 has no Rust query engine, so a
 * driver adapter is required — @prisma/adapter-pg needs the *direct*
 * postgres:// URL, not the Accelerate one.
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name)

  constructor(config: ConfigService) {
    super({
      adapter: new PrismaPg({
        connectionString: config.getOrThrow<string>('DATABASE_URL'),
      }),
    })
  }

  async onModuleInit(): Promise<void> {
    await this.$connect()
    this.logger.log('Connected to Prisma Postgres')
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect()
  }
}
