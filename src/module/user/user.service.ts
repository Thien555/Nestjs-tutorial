import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../lib/database/prisma.service'
import type { User } from '../../generated/prisma/client'

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.user.findMany()
  }

  async findOne(id: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id } })
    if (!user) {
      throw new NotFoundException(`User ${id} not found`)
    }
    return user
  }
}
