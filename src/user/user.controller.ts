import { Body, Controller, Get, Param, Post, Query, Put } from '@nestjs/common'
import { CreateUserDto } from './dto/create-user.dto'
import { UpdateUserDto } from './dto/update-user.dto'
import { UserService } from './user.service'

@Controller('user')
export class UserController {
  // private readonly userService: UserService

  // constructor(userService: UserService) {
  //   this.userService = userService
  // }
  constructor(private readonly userService: UserService) {}

  @Get()
  getUsers(@Query('name') name: string) {
    return this.userService.findAllUsers(name)
    // const userService = new UserService()
    // return userService.findAllUsers(name)
    // const users = [
    //   { id: 1, name: 'John Doe' },
    //   { id: 2, name: 'Good Vu' },
    // ]
    // if (name) {
    //   return users.filter((user) =>
    //     user.name.toLowerCase().includes(name.toLowerCase()),
    //   )
    // }
    // return users
  }

  @Get(':id')
  getUserById(@Param('id') id: string) {
    return this.userService.getUserById(id)
  }

  @Post()
  createUser(@Body() createUserDto: CreateUserDto) {
    return this.userService.createUser(createUserDto)
  }

  @Put(':id')
  updateUser(@Param('id') id: string, @Body() updateUserDto: UpdateUserDto) {
    return this.userService.updateUser(id, updateUserDto)
  }
}
