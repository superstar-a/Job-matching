import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { AuthenticatedUser } from '../auth/types/auth.types';
import { CvQueueService } from './cv-queue.service';
import { CvsService } from './cvs.service';
import { MAX_CV_SIZE_BYTES } from './file-validation.util';

@ApiTags('CVs & AI Matching')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('cvs')
export class CvsController {
  constructor(
    private readonly cvsService: CvsService,
    private readonly cvQueueService: CvQueueService,
  ) {}

  @Post()
  @Roles(Role.CANDIDATE)
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: '[CANDIDATE] Upload CV (PDF/DOCX <= 5MB) lên RustFS & đưa vào hàng đợi AI' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_CV_SIZE_BYTES } }))
  upload(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.cvsService.createFromUpload(user.id, file, (cvId) =>
      this.cvQueueService.enqueueAnalysis(cvId),
    );
  }

  @Get()
  @Roles(Role.CANDIDATE)
  @ApiOperation({ summary: '[CANDIDATE] Danh sách CV của tôi' })
  findMine(@CurrentUser() user: AuthenticatedUser) {
    return this.cvsService.findMine(user.id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết CV và kỹ năng đã trích xuất (kiểm tra quyền sở hữu)' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.cvsService.findOneWithOwnership(id, user);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xóa CV khỏi RustFS và PostgreSQL' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.cvsService.remove(id, user);
  }

  @Get(':id/matches')
  @ApiOperation({ summary: 'Danh sách việc làm AI gợi ý kèm giải thích chi tiết (Explainable AI)' })
  getMatches(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.cvsService.getMatches(id, user);
  }

  @Post(':id/rematch')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Đưa CV vào hàng đợi phân tích & chấm điểm lại với JD mới nhất' })
  async rematch(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.cvsService.findOneWithOwnership(id, user);
    await this.cvQueueService.enqueueAnalysis(id);
    return { queued: true, cvId: id };
  }
}
