import { Global, Module } from '@nestjs/common'
import { PrismaService } from './prisma.service'

/**
 * Database infrastructure module.
 *
 * Global so feature modules in src/module/ can inject PrismaService without
 * importing this module each time. Imported once, in AppModule.
 */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
