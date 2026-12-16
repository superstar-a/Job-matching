import { ApiProperty } from '@nestjs/swagger';
import { AccountStatus } from '@prisma/client';
import { IsEnum } from 'class-validator';

export class UpdateUserStatusDto {
  @ApiProperty({ enum: AccountStatus })
  @IsEnum(AccountStatus, { message: 'Trạng thái phải là ACTIVE hoặc SUSPENDED.' })
  status: AccountStatus;
}
