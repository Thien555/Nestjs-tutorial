import { Injectable } from '@nestjs/common'

interface User {
  id: number
  name: string
  email: string
}

@Injectable()
export class UserService {
  private users: User[] = [
    { id: 1, name: 'John Doe', email: 'john.doe@example.com' },
    { id: 2, name: 'Good Vu', email: 'good.vu@example.com' },
  ]

  findAllUsers(name: string = '') {
    if (name) {
      return this.users.filter((user) =>
        user.name.toLowerCase().includes(name.toLowerCase()),
      )
    }
    return this.users
  }
}
