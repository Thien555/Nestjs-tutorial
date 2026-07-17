import { Injectable } from '@nestjs/common'
import { CreateUserDto } from './dto/create-user.dto'
import { UpdateUserDto } from './dto/update-user.dto'

export interface User {
  id: string
  name: string
  email: string
}

@Injectable()
export class UserService {
  private users: User[] = [
    { id: '1', name: 'John Doe', email: 'john.doe@example.com' },
    { id: '2', name: 'Good Vu', email: 'good.vu@example.com' },
  ]

  findAllUsers(name: string = '') {
    return this.users.filter((user) =>
      user.name.toLowerCase().includes(name.toLowerCase()),
    )
  }

  getUserById(id: string) {
    return this.users.find((user) => user.id === id)
  }

  createUser(createUserDto: CreateUserDto) {
    if (!createUserDto) return
    const newUser: User = {
      id: String(this.users.length + 1),
      name: createUserDto.name,
      email: createUserDto.email,
    }
    this.users.push(newUser)
    return { message: 'User created successfully', data: newUser }
  }

  updateUser(id: string, user: UpdateUserDto) {
    const index = this.users.findIndex((u) => u.id === id)
    if (index === -1) return { message: 'User not found' }
    this.users[index] = { ...this.users[index], ...user, id }
    return { message: 'User updated successfully' }
  }
}
