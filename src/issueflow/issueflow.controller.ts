import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Request, Response } from 'express';
import {
  AddProjectMemberDto,
  CreateCommentDto,
  CreateDependencyDto,
  CreateProjectDto,
  CreateTicketDto,
  CreateUserDto,
  LoginDto,
  UpdateCommentDto,
  UpdateProjectDto,
  UpdateTicketDto,
  UpdateUserDto,
} from './dto';
import { Public } from './auth.decorators';
import { IssueflowService } from './issueflow.service';

const actorId = (request: Request) => Number(request['user']?.sub);

@Controller('users')
export class UsersController {
  constructor(private service: IssueflowService) {}

  @Get()
  list() {
    return this.service.listUsers();
  }

  @Get(':userId/mentions')
  mentions(
    @Param('userId', ParseIntPipe) userId: number,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.service.mentionsForUser(
      userId,
      Number(page ?? 1),
      Number(pageSize ?? 20),
    );
  }

  @Get(':userId')
  get(@Param('userId', ParseIntPipe) userId: number) {
    return this.service.getUser(userId);
  }

  @Post()
  create(@Body() dto: CreateUserDto, @Req() request: Request) {
    return this.service.createUser(dto, actorId(request));
  }

  @Post('update/:userId')
  update(
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: UpdateUserDto,
    @Req() request: Request,
  ) {
    return this.service.updateUser(userId, dto, actorId(request));
  }

  @Delete(':userId')
  delete(
    @Param('userId', ParseIntPipe) userId: number,
    @Req() request: Request,
  ) {
    return this.service.deleteUser(userId, actorId(request));
  }
}

@Controller('auth')
export class AuthController {
  constructor(private service: IssueflowService) {}

  @Public()
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.service.login(dto);
  }

  @Post('logout')
  logout(@Headers('authorization') authorization?: string) {
    return this.service.logout(authorization);
  }

  @Get('me')
  me(@Headers('authorization') authorization?: string) {
    return this.service.me(authorization);
  }
}

@Controller('projects')
export class ProjectsController {
  constructor(private service: IssueflowService) {}

  @Get()
  list() {
    return this.service.listProjects();
  }

  @Get('deleted')
  deleted(@Req() request: Request) {
    return this.service.listProjects(true, actorId(request));
  }

  @Get(':projectId/workload')
  workload(@Param('projectId', ParseIntPipe) projectId: number) {
    return this.service.projectWorkload(projectId);
  }

  @Get(':projectId')
  get(@Param('projectId', ParseIntPipe) projectId: number) {
    return this.service.getProject(projectId);
  }

  @Post()
  create(@Body() dto: CreateProjectDto, @Req() request: Request) {
    return this.service.createProject(dto, actorId(request));
  }

  @Post(':projectId/members')
  addMember(
    @Param('projectId', ParseIntPipe) projectId: number,
    @Body() dto: AddProjectMemberDto,
    @Req() request: Request,
  ) {
    return this.service.addProjectMember(
      projectId,
      dto.userId,
      actorId(request),
    );
  }

  @Patch(':projectId')
  update(
    @Param('projectId', ParseIntPipe) projectId: number,
    @Body() dto: UpdateProjectDto,
    @Req() request: Request,
  ) {
    return this.service.updateProject(projectId, dto, actorId(request));
  }

  @Delete(':projectId')
  delete(
    @Param('projectId', ParseIntPipe) projectId: number,
    @Req() request: Request,
  ) {
    return this.service.deleteProject(projectId, actorId(request));
  }

  @Post(':projectId/restore')
  restore(
    @Param('projectId', ParseIntPipe) projectId: number,
    @Req() request: Request,
  ) {
    return this.service.restoreProject(projectId, actorId(request));
  }
}

@Controller('tickets')
export class TicketsController {
  constructor(private service: IssueflowService) {}

  @Get()
  list(@Query('projectId') projectId?: string) {
    return this.service.listTickets(projectId ? Number(projectId) : undefined);
  }

  @Get('deleted')
  deleted(@Query('projectId') projectId?: string, @Req() request?: Request) {
    return this.service.listTickets(
      projectId ? Number(projectId) : undefined,
      true,
      actorId(request),
    );
  }

  @Get('export')
  @Header('Content-Type', 'text/csv')
  async export(
    @Query('projectId') projectId?: string,
    @Res() response?: Response,
  ) {
    const csv = await this.service.exportTickets(
      projectId ? Number(projectId) : undefined,
    );
    response.setHeader(
      'Content-Disposition',
      'attachment; filename="tickets.csv"',
    );
    response.send(csv);
  }

  @Post('import')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage() }))
  import(
    @UploadedFile() file: Express.Multer.File,
    @Body('projectId', ParseIntPipe) projectId: number,
    @Req() request: Request,
  ) {
    return this.service.importTickets(projectId, file, actorId(request));
  }

  @Get(':ticketId')
  get(@Param('ticketId', ParseIntPipe) ticketId: number) {
    return this.service.getTicket(ticketId);
  }

  @Post()
  create(@Body() dto: CreateTicketDto, @Req() request: Request) {
    return this.service.createTicket(dto, actorId(request));
  }

  @Patch(':ticketId')
  update(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Body() dto: UpdateTicketDto,
    @Req() request: Request,
  ) {
    return this.service.updateTicket(ticketId, dto, actorId(request));
  }

  @Delete(':ticketId')
  delete(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Req() request: Request,
  ) {
    return this.service.deleteTicket(ticketId, actorId(request));
  }

  @Post(':ticketId/restore')
  restore(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Req() request: Request,
  ) {
    return this.service.restoreTicket(ticketId, actorId(request));
  }

  @Get(':ticketId/comments')
  comments(@Param('ticketId', ParseIntPipe) ticketId: number) {
    return this.service.listComments(ticketId);
  }

  @Post(':ticketId/comments')
  createComment(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Body() dto: CreateCommentDto,
    @Req() request: Request,
  ) {
    return this.service.createComment(ticketId, dto, actorId(request));
  }

  @Patch(':ticketId/comments/:commentId')
  updateComment(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Param('commentId', ParseIntPipe) commentId: number,
    @Body() dto: UpdateCommentDto,
    @Req() request: Request,
  ) {
    return this.service.updateComment(
      ticketId,
      commentId,
      dto,
      actorId(request),
    );
  }

  @Delete(':ticketId/comments/:commentId')
  deleteComment(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Param('commentId', ParseIntPipe) commentId: number,
    @Req() request: Request,
  ) {
    return this.service.deleteComment(ticketId, commentId, actorId(request));
  }

  @Post(':ticketId/dependencies')
  addDependency(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Body() dto: CreateDependencyDto,
    @Req() request: Request,
  ) {
    return this.service.addDependency(ticketId, dto, actorId(request));
  }

  @Get(':ticketId/dependencies')
  dependencies(@Param('ticketId', ParseIntPipe) ticketId: number) {
    return this.service.listDependencies(ticketId);
  }

  @Delete(':ticketId/dependencies/:blockerId')
  removeDependency(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Param('blockerId', ParseIntPipe) blockerId: number,
    @Req() request: Request,
  ) {
    return this.service.removeDependency(ticketId, blockerId, actorId(request));
  }

  @Post(':ticketId/attachments')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage() }))
  addAttachment(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @UploadedFile() file: Express.Multer.File,
    @Req() request: Request,
  ) {
    return this.service.addAttachment(ticketId, file, actorId(request));
  }

  @Delete(':ticketId/attachments/:attachmentId')
  deleteAttachment(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Param('attachmentId', ParseIntPipe) attachmentId: number,
    @Req() request: Request,
  ) {
    return this.service.deleteAttachment(
      ticketId,
      attachmentId,
      actorId(request),
    );
  }
}

@Controller('audit-logs')
export class AuditLogsController {
  constructor(private service: IssueflowService) {}

  @Get()
  list(
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('action') action?: string,
    @Query('actor') actor?: string,
  ) {
    return this.service.auditLog({
      entityType,
      entityId: entityId ? Number(entityId) : undefined,
      action: action as never,
      actor,
    });
  }
}
