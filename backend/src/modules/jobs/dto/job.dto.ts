import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { JobStatus, WorkMode } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateJobDto {
  @ApiProperty()
  @IsUUID()
  companyId: string;

  @ApiProperty({ example: 'Backend Developer (NestJS & PostgreSQL)' })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title: string;

  @ApiProperty()
  @IsString()
  @MinLength(10)
  description: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  requirements: string;

  @ApiProperty({ example: 'TP. Hồ Chí Minh' })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  location: string;

  @ApiPropertyOptional({ enum: WorkMode, default: WorkMode.ONSITE })
  @IsOptional()
  @IsEnum(WorkMode)
  workMode?: WorkMode;

  @ApiPropertyOptional({ example: 20000000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  salaryMin?: number;

  @ApiPropertyOptional({ example: 35000000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  salaryMax?: number;

  @ApiPropertyOptional({ example: 'VND' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  minYearsExp?: number;

  @ApiPropertyOptional({ enum: JobStatus, default: JobStatus.PUBLISHED })
  @IsOptional()
  @IsEnum(JobStatus)
  status?: JobStatus;

  @ApiPropertyOptional({ type: [String], example: ['TypeScript', 'NestJS', 'PostgreSQL'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredSkills?: string[];

  @ApiPropertyOptional({ type: [String], example: ['Redis', 'Docker'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  preferredSkills?: string[];
}

export class UpdateJobDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(10)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(5)
  requirements?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  location?: string;

  @ApiPropertyOptional({ enum: WorkMode })
  @IsOptional()
  @IsEnum(WorkMode)
  workMode?: WorkMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  salaryMin?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  salaryMax?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  minYearsExp?: number;

  @ApiPropertyOptional({ enum: JobStatus })
  @IsOptional()
  @IsEnum(JobStatus)
  status?: JobStatus;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredSkills?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  preferredSkills?: string[];
}

export class ScrapedJobInputDto {
  @IsString()
  external_id: string;

  @IsString()
  source_name: string;

  @IsOptional()
  @IsString()
  source_url?: string | null;

  @IsString()
  title: string;

  @IsString()
  company_name: string;

  @IsString()
  location: string;

  @IsOptional()
  @IsEnum(WorkMode)
  work_mode?: WorkMode;

  @IsOptional()
  @IsInt()
  salary_min?: number | null;

  @IsOptional()
  @IsInt()
  salary_max?: number | null;

  @IsOptional()
  @IsInt()
  min_years_exp?: number;

  @IsString()
  description: string;

  @IsString()
  requirements: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  required_skills?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  preferred_skills?: string[];

  @IsOptional()
  @IsString()
  expires_at?: string | null;
}

export class RunCrawlerDto {
  @ApiPropertyOptional({ default: 'vn-jobboard' })
  @IsOptional()
  @IsString()
  sourceName?: string;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ type: [ScrapedJobInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ScrapedJobInputDto)
  jobsOverride?: ScrapedJobInputDto[];
}
