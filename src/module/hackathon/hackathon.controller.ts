import { Controller } from '@nestjs/common'
import { HackathonService } from './hackathon.service'

@Controller('hackathon')
export class HackathonController {
  constructor(private readonly hackathonService: HackathonService) {}
}
