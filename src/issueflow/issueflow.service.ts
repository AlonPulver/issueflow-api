import { Injectable } from '@nestjs/common';
import {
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
import { AuditLog } from './entities';
import { AttachmentsService } from './attachments.service';
import { AuditService } from './audit.service';
import { AuthService } from './auth.service';
import { CommentsService } from './comments.service';
import { ProjectsService } from './projects.service';
import { TicketsService } from './tickets.service';
import { UsersService } from './users.service';

@Injectable()
export class IssueflowService {
  constructor(
    private auth: AuthService,
    private users: UsersService,
    private projects: ProjectsService,
    private tickets: TicketsService,
    private comments: CommentsService,
    private attachments: AttachmentsService,
    private audit: AuditService,
  ) {}

  login(dto: LoginDto) {
    return this.auth.login(dto);
  }

  logout(token?: string) {
    return this.auth.logout(token);
  }

  me(token?: string) {
    return this.auth.me(token);
  }

  validateAccessToken(authHeader?: string) {
    return this.auth.validateAccessToken(authHeader);
  }

  listUsers() {
    return this.users.listUsers();
  }

  getUser(id: number) {
    return this.users.getUser(id);
  }

  createUser(dto: CreateUserDto, actorId?: number) {
    return this.users.createUser(dto, actorId);
  }

  updateUser(id: number, dto: UpdateUserDto, actorId?: number) {
    return this.users.updateUser(id, dto, actorId);
  }

  deleteUser(id: number, actorId?: number) {
    return this.users.deleteUser(id, actorId);
  }

  listProjects(includeDeleted = false, actorId?: number) {
    return this.projects.listProjects(includeDeleted, actorId);
  }

  getProject(id: number) {
    return this.projects.getProject(id);
  }

  createProject(dto: CreateProjectDto, actorId?: number) {
    return this.projects.createProject(dto, actorId);
  }

  updateProject(id: number, dto: UpdateProjectDto, actorId?: number) {
    return this.projects.updateProject(id, dto, actorId);
  }

  deleteProject(id: number, actorId?: number) {
    return this.projects.deleteProject(id, actorId);
  }

  restoreProject(id: number, actorId?: number) {
    return this.projects.restoreProject(id, actorId);
  }

  addProjectMember(projectId: number, userId: number, actorId?: number) {
    return this.projects.addProjectMember(projectId, userId, actorId);
  }

  projectWorkload(projectId: number) {
    return this.projects.projectWorkload(projectId);
  }

  listTickets(projectId?: number, deleted = false, actorId?: number) {
    return this.tickets.listTickets(projectId, deleted, actorId);
  }

  getTicket(id: number) {
    return this.tickets.getTicket(id);
  }

  createTicket(dto: CreateTicketDto, actorId?: number) {
    return this.tickets.createTicket(dto, actorId);
  }

  updateTicket(id: number, dto: UpdateTicketDto, actorId?: number) {
    return this.tickets.updateTicket(id, dto, actorId);
  }

  deleteTicket(id: number, actorId?: number) {
    return this.tickets.deleteTicket(id, actorId);
  }

  restoreTicket(id: number, actorId?: number) {
    return this.tickets.restoreTicket(id, actorId);
  }

  exportTickets(projectId?: number) {
    return this.tickets.exportTickets(projectId);
  }

  importTickets(
    projectId: number,
    file?: Express.Multer.File,
    actorId?: number,
  ) {
    return this.tickets.importTickets(projectId, file, actorId);
  }

  listComments(ticketId: number) {
    return this.comments.listComments(ticketId);
  }

  createComment(ticketId: number, dto: CreateCommentDto, actorId?: number) {
    return this.comments.createComment(ticketId, dto, actorId);
  }

  updateComment(
    ticketId: number,
    commentId: number,
    dto: UpdateCommentDto,
    actorId?: number,
  ) {
    return this.comments.updateComment(ticketId, commentId, dto, actorId);
  }

  deleteComment(ticketId: number, commentId: number, actorId?: number) {
    return this.comments.deleteComment(ticketId, commentId, actorId);
  }

  mentionsForUser(userId: number, page = 1, pageSize = 20) {
    return this.comments.mentionsForUser(userId, page, pageSize);
  }

  addDependency(ticketId: number, dto: CreateDependencyDto, actorId?: number) {
    return this.tickets.addDependency(ticketId, dto, actorId);
  }

  listDependencies(ticketId: number) {
    return this.tickets.listDependencies(ticketId);
  }

  removeDependency(ticketId: number, blockerId: number, actorId?: number) {
    return this.tickets.removeDependency(ticketId, blockerId, actorId);
  }

  addAttachment(
    ticketId: number,
    file?: Express.Multer.File,
    actorId?: number,
  ) {
    return this.attachments.addAttachment(ticketId, file, actorId);
  }

  deleteAttachment(ticketId: number, attachmentId: number, actorId?: number) {
    return this.attachments.deleteAttachment(ticketId, attachmentId, actorId);
  }

  auditLog(filters: Partial<AuditLog>) {
    return this.audit.list(filters);
  }
}
