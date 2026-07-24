import { Controller, Get, Param } from '@nestjs/common'
// import { Roles } from '@thallesp/nestjs-better-auth'
import { UserService } from './user.service'
import { ResponseMessage } from 'src/common/decorators/response-message.decorator'

@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  // Declared before :id so "all" is matched as a literal path, not an id value.
  //
  @Get('all')
  @ResponseMessage('Get all users')
  findAll() {
    return this.userService.findAll()
  }
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.userService.findOne(id)
  }
}
