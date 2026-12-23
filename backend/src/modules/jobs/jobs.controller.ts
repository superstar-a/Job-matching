import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role, WorkMode } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { AuthenticatedUser } from '../auth/types/auth.types';
import { CrawlerSchedulerService } from './crawler-scheduler.service';
import { CreateJobDto, RunCrawlerDto, UpdateJobDto } from './dto/job.dto';
import { JobsService } from './jobs.service';

@ApiTags('Jobs')
@Controller('jobs')
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Get()
  @ApiOperation({ summary: 'Tìm kiếm & lọc việc làm đang mở (công khai)' })
  search(
    @Query('q') q?: string,
    @Query('workMode') workMode?: WorkMode,
    @Query('location') location?: string,
    @Query('skill') skill?: string,
    @Query('sourceName') sourceName?: string,
    @Query('minSalary') minSalary?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.jobsService.search({
      q,
      workMode,
      location,
      skill,
      sourceName,
      minSalary: minSalary ? Number(minSalary) : undefined,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('mine')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.RECRUITER, Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[RECRUITER] Danh sách JD tôi đã đăng' })
  findMine(@CurrentUser() user: AuthenticatedUser) {
    return this.jobsService.findMine(user.id);
  }

  @Get('saved/me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Danh sách việc làm đã lưu' })
  getSaved(@CurrentUser() user: AuthenticatedUser) {
    return this.jobsService.getSavedJobs(user.id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết một tin tuyển dụng' })
  findById(@Param('id', ParseUUIDPipe) id: string) {
    return this.jobsService.findById(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.RECRUITER, Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[RECRUITER/ADMIN] Đăng tin tuyển dụng mới' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateJobDto) {
    return this.jobsService.create(user, dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.RECRUITER, Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[RECRUITER/ADMIN] Cập nhật tin tuyển dụng' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateJobDto,
  ) {
    return this.jobsService.update(id, user, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.RECRUITER, Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[RECRUITER/ADMIN] Xóa tin tuyển dụng' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.jobsService.remove(id, user);
  }

  @Post(':id/save')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lưu tin tuyển dụng' })
  save(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.jobsService.saveJob(user.id, id);
  }

  @Delete(':id/save')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Bỏ lưu tin tuyển dụng' })
  unsave(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.jobsService.unsaveJob(user.id, id);
  }
}

@ApiTags('Admin Crawler')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin/crawler')
export class AdminCrawlerController {
  constructor(
    private readonly jobsService: JobsService,
    private readonly crawlerScheduler: CrawlerSchedulerService,
  ) {}

  @Get('schedule')
  @ApiOperation({ summary: '[ADMIN] Xem cấu hình lịch cào JD tự động (BullMQ Cron) và lần chạy gần nhất' })
  getSchedule() {
    return this.crawlerScheduler.getScheduleStatus();
  }

  @Post('run')
  @ApiOperation({ summary: '[ADMIN] Chạy Crawler cào JD và đồng bộ chống trùng lặp (upsert)' })
  run(@CurrentUser() admin: AuthenticatedUser, @Body() dto: RunCrawlerDto) {
    return this.jobsService.runCrawlerSync(admin.id, dto);
  }
}
