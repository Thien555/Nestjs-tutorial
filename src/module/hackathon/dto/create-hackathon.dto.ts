import { Type } from 'class-transformer'
import {
  IsBoolean,
  IsDate,
  IsOptional,
  IsString,
  MaxLength,
  MinDate,
  MinLength,
} from 'class-validator'

export class CreateHackathonDto {
  @IsString()
  @MinLength(3)
  name!: string

  @IsOptional()
  @IsString()
  @MinLength(10, { message: 'phai lon hon 10 ki tu' })
  @MaxLength(1000, { message: 'phai nho hon 1000 ki tu' })
  description?: string

  @Type(() => Date)
  @IsDate({ message: 'startsAt must be a valid date' })
  @MinDate(() => new Date(), { message: 'startsAt must be a future date' })
  startsAt!: Date

  @Type(() => Date)
  @IsDate({ message: 'endsAt must be a valid date' })
  @MinDate(() => new Date(), { message: 'endsAt must be a future date' })
  endsAt!: Date

  @IsOptional()
  @IsBoolean()
  isActive?: boolean
}
