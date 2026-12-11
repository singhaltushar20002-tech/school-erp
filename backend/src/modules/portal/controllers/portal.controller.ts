import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiHeader,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthUser } from '~/common/auth/auth-user';
import { CurrentUser } from '~/common/decorators/current-user.decorator';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { PaginationQueryDto } from '~/common/dto/pagination-query.dto';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import { NoticeService } from '~/modules/notices/services/notice.service';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import {
  PortalAttendanceQueryDto,
  PortalCalendarQueryDto,
  PortalHandoffDto,
  PortalLeaveDto,
  PortalReceiptPdfDto,
} from '../dto/portal.dto';
import { TimetableGridService } from '~/modules/timetable/services/timetable-grid.service';
import { HandInDto } from '~/modules/homework/dto/homework.dto';
import { HomeworkService } from '~/modules/homework/services/homework.service';
import { StudyMaterialService } from '~/modules/homework/services/study-material.service';
import { UPLOAD_THROTTLE } from '~/common/throttling/throttle.constants';
import {
  FileUpload,
  requireFile,
} from '~/modules/files/file-upload.interceptor';
import { Throttle } from '@nestjs/throttler';
import { CalendarService } from '~/modules/calendar/calendar.service';
import { TransportService } from '~/modules/transport/transport.service';
import { LibraryService } from '~/modules/library/library.service';
import { PortalAccessService } from '../services/portal-access.service';
import { PortalService } from '../services/portal.service';

/**
 * The guardian and student portal (PRD 6.14). Every route needs
 * `portal:access` and reaches only the user's own children; any other
 * student is 404.
 */
@ApiTags('Tenant / Portal')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('portal')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions(PERMISSIONS.PORTAL_ACCESS)
export class PortalController {
  constructor(
    private readonly access: PortalAccessService,
    private readonly portal: PortalService,
    private readonly notices: NoticeService,
    private readonly timetables: TimetableGridService,
    private readonly homeworkService: HomeworkService,
    private readonly studyMaterialService: StudyMaterialService,
    private readonly calendarService: CalendarService,
    private readonly transportService: TransportService,
    private readonly libraryService: LibraryService,
  ) {}

  /** This school's children (a student sees themself). */
  @Get('children')
  @ResponseMessage('Children')
  children() {
    return this.access.children();
  }

  /** Children at the user's other schools, with the host to switch to. */
  @Get('schools')
  @ResponseMessage('Other schools')
  schools() {
    return this.access.otherSchools();
  }

  /** A one-time code to switch to another school (`redirectUrl`). */
  @Post('handoff')
  @HttpCode(200)
  @ResponseMessage('Handoff code issued')
  handoff(@Body() dto: PortalHandoffDto) {
    return this.access.handoff(dto.orgId);
  }

  @Get('children/:id/dashboard')
  @ResponseMessage('Child dashboard')
  dashboard(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.portal.dashboard(id, user.userId);
  }

  @Get('children/:id/attendance')
  @ResponseMessage('Attendance')
  attendance(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PortalAttendanceQueryDto,
  ) {
    return this.portal.attendance(id, query.month);
  }

  @Get('children/:id/results')
  @ResponseMessage('Results')
  results(@Param('id', ParseUUIDPipe) id: string) {
    return this.portal.results(id);
  }

  @Get('children/:id/results/:resultId')
  @ResponseMessage('Result')
  result(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('resultId', ParseUUIDPipe) resultId: string,
  ) {
    return this.portal.result(id, resultId);
  }

  @Get('children/:id/results/:resultId/report-card')
  @ResponseMessage('Download link')
  reportCard(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('resultId', ParseUUIDPipe) resultId: string,
  ) {
    return this.portal.reportCard(id, resultId);
  }

  /** Invoices and the balance. */
  @Get('children/:id/fees')
  @ResponseMessage('Fees')
  fees(@Param('id', ParseUUIDPipe) id: string) {
    return this.portal.fees(id);
  }

  /** The section's timetable, once the school has published it. */
  @Get('children/:id/timetable')
  @ResponseMessage('Timetable')
  async timetable(@Param('id', ParseUUIDPipe) id: string) {
    const { enrollment } = await this.access.enrollmentOf(id);
    return {
      timetable: await this.timetables.publishedGrid(enrollment.sectionId),
    };
  }

  /** Homework of the last two weeks and everything still due. */
  @Get('children/:id/homework')
  @ResponseMessage('Homework')
  async homework(@Param('id', ParseUUIDPipe) id: string) {
    const { enrollment } = await this.access.enrollmentOf(id);
    return this.homeworkService.forEnrollment(
      enrollment.id,
      enrollment.sectionId,
    );
  }

  /** Study material shared with the child's section (download links). */
  @Get('children/:id/study-materials')
  @ResponseMessage('Study material')
  async studyMaterials(@Param('id', ParseUUIDPipe) id: string) {
    const { enrollment } = await this.access.enrollmentOf(id);
    return this.studyMaterialService.forSection(enrollment.sectionId);
  }

  /** A file of the child's work, to hand in (multipart `file`). */
  @Post('children/:id/homework/files')
  @Throttle(UPLOAD_THROTTLE)
  @UseInterceptors(FileUpload('homework_work'))
  @ApiConsumes('multipart/form-data')
  @ResponseMessage('File uploaded')
  async uploadWork(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    await this.access.enrollmentOf(id);
    return this.homeworkService.uploadWork(requireFile(file));
  }

  /** Hands the homework in online (again, until the teacher has checked it). */
  @Post('children/:id/homework/:homeworkId/hand-in')
  @ResponseMessage('Handed in')
  async handIn(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('homeworkId', ParseUUIDPipe) homeworkId: string,
    @Body() dto: HandInDto,
  ) {
    const { enrollment } = await this.access.enrollmentOf(id);
    return this.homeworkService.handIn(
      enrollment.id,
      enrollment.sectionId,
      homeworkId,
      dto,
    );
  }

  /** A month of the school calendar for the child's class. */
  @Get('children/:id/calendar')
  @ResponseMessage('Calendar')
  async calendar(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PortalCalendarQueryDto,
  ) {
    const { enrollment } = await this.access.enrollmentOf(id);
    return this.calendarService.month(query.month, {
      classId: enrollment.classId,
      forParents: true,
    });
  }

  /** The child's bus route, stop, and where the bus is now (simulated). */
  @Get('children/:id/transport')
  @ResponseMessage('Transport')
  async transport(@Param('id', ParseUUIDPipe) id: string) {
    const child = await this.access.child(id);
    return {
      transport: await this.transportService.forStudent(child.studentId),
    };
  }

  /** Library books the child has out now. */
  @Get('children/:id/library')
  @ResponseMessage('Library')
  async library(@Param('id', ParseUUIDPipe) id: string) {
    const child = await this.access.child(id);
    return this.libraryService.forStudent(child.studentId);
  }

  @Get('children/:id/leave')
  @ResponseMessage('Leave requests')
  leaves(@Param('id', ParseUUIDPipe) id: string) {
    return this.portal.leaves(id);
  }

  /** The class teacher approves or rejects it. */
  @Post('children/:id/leave')
  @ResponseMessage('Leave requested')
  applyLeave(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PortalLeaveDto,
  ) {
    return this.portal.applyLeave(id, dto);
  }

  /** Payments for any of the user's children, with receipts. */
  @Get('payments')
  @ResponseMessage('Payments')
  payments() {
    return this.portal.payments();
  }

  /** A receipt PDF (job); poll `GET /jobs/:id`. */
  @Post('receipts/:id/pdf')
  @HttpCode(HttpStatus.ACCEPTED)
  @ResponseMessage('Receipt PDF started')
  receiptPdf(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PortalReceiptPdfDto,
  ) {
    return this.portal.receiptPdf(id, dto.paper ?? 'A4');
  }

  @Get('notices')
  @ResponseMessage('Notices')
  noticesFeed(
    @CurrentUser() user: AuthUser,
    @Query() page: PaginationQueryDto,
  ) {
    return this.notices.feed(user.userId, page);
  }

  @Get('notices/:id')
  @ResponseMessage('Notice')
  notice(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.notices.findForViewer(id, user.userId);
  }
}
