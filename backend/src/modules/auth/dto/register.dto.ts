import { ApiProperty } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsEmail, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'student@jobmatching.local' })
  @IsEmail({}, { message: 'Email không đúng định dạng.' })
  email: string;

  @ApiProperty({ example: 'Nguyễn Văn A' })
  @IsString()
  @MinLength(2, { message: 'Họ tên tối thiểu 2 ký tự.' })
  @MaxLength(100)
  fullName: string;

  @ApiProperty({ example: 'StrongPass123!' })
  @IsString()
  @MinLength(8, { message: 'Mật khẩu tối thiểu 8 ký tự.' })
  @MaxLength(72)
  password: string;

  @ApiProperty({ enum: [Role.CANDIDATE, Role.RECRUITER], required: false, default: Role.CANDIDATE })
  @IsOptional()
  @IsEnum([Role.CANDIDATE, Role.RECRUITER], {
    message: 'Chỉ được đăng ký vai trò CANDIDATE hoặc RECRUITER.',
  })
  role?: 'CANDIDATE' | 'RECRUITER';
}
