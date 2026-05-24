import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Attachment,
  AuditLog,
  Comment,
  Project,
  ProjectMember,
  RevokedToken,
  Ticket,
  TicketDependency,
  User,
} from './entities';
import { JwtAuthGuard } from './jwt-auth.guard';
import { AttachmentsService } from './attachments.service';
import { AuditService } from './audit.service';
import { AuthService } from './auth.service';
import { CommentsService } from './comments.service';
import {
  AuditLogsController,
  AuthController,
  ProjectsController,
  TicketsController,
  UsersController,
} from './issueflow.controller';
import { IssueflowService } from './issueflow.service';
import { PasswordService } from './password.service';
import { ProjectsService } from './projects.service';
import { TicketsService } from './tickets.service';
import { UsersService } from './users.service';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? 'issueflow-local-secret',
      signOptions: { expiresIn: '1h' },
    }),
    TypeOrmModule.forFeature([
      User,
      Project,
      ProjectMember,
      Ticket,
      Comment,
      AuditLog,
      TicketDependency,
      Attachment,
      RevokedToken,
    ]),
  ],
  controllers: [
    UsersController,
    AuthController,
    ProjectsController,
    TicketsController,
    AuditLogsController,
  ],
  providers: [
    IssueflowService,
    AttachmentsService,
    AuditService,
    AuthService,
    CommentsService,
    PasswordService,
    ProjectsService,
    TicketsService,
    UsersService,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
})
export class IssueflowModule {}
