import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'candidate@student.local' })
  @IsEmail({}, { message: 'Email không đúng định dạng.' })
  email: string;

  @ApiProperty({ example: 'Password123!' })
  @IsString()
  @MinLength(1, { message: 'Vui lòng nhập mật khẩu.' })
  password: string;
}
