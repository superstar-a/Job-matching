import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { AuthenticatedUser } from '../auth/types/auth.types';
import { ApplicationsService } from './applications.service';
import {
  CreateApplicationDto,
  DraftOutreachDto,
  SendOutreachDto,
  UpdateApplicationStatusDto,
} from './dto/application.dto';

@ApiTags('Applications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Post()
  @Roles(Role.CANDIDATE)
  @ApiOperation({ summary: '[CANDIDATE] Nộp đơn ứng tuyển vào một việc làm' })
  apply(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateApplicationDto) {
    return this.applicationsService.apply(user.id, dto);
  }

  @Post('outreach/draft')
  @Roles(Role.CANDIDATE)
  @ApiOperation({
    summary: '[CANDIDATE] AI tự soạn email & gợi ý tinh chỉnh CV theo JD để ứng viên duyệt trước khi gửi',
  })
  draftOutreach(@CurrentUser() user: AuthenticatedUser, @Body() dto: DraftOutreachDto) {
    return this.applicationsService.draftOutreach(user.id, dto);
  }

  @Post('outreach/send')
  @Roles(Role.CANDIDATE)
  @ApiOperation({
    summary: '[CANDIDATE] Xác nhận gửi đơn ứng tuyển đã duyệt & lưu vào bảng theo dõi',
  })
  sendOutreach(@CurrentUser() user: AuthenticatedUser, @Body() dto: SendOutreachDto) {
    return this.applicationsService.sendOutreach(user.id, dto);
  }

  @Get('me')
  @Roles(Role.CANDIDATE)
  @ApiOperation({ summary: '[CANDIDATE] Theo dõi danh sách đơn đã ứng tuyển (Job Tracker)' })
  findMine(@CurrentUser() user: AuthenticatedUser) {
    return this.applicationsService.findMyApplications(user.id);
  }

  @Get('job/:jobId')
  @Roles(Role.RECRUITER, Role.ADMIN)
  @ApiOperation({ summary: '[RECRUITER/ADMIN] Xem danh sách ứng viên đã nộp vào 1 tin tuyển dụng' })
  findForJob(@Param('jobId', ParseUUIDPipe) jobId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.applicationsService.findForJob(jobId, user);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Cập nhật trạng thái đơn ứng tuyển (HR duyệt / Ứng viên rút đơn)' })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateApplicationStatusDto,
  ) {
    return this.applicationsService.updateStatus(id, user, dto);
  }
}
