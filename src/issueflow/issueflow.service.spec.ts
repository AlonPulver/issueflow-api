import { ForbiddenException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AttachmentsService } from './attachments.service';
import { AuditService } from './audit.service';
import { AuthService } from './auth.service';
import { CommentsService } from './comments.service';
import { IssueflowService } from './issueflow.service';
import { PasswordService } from './password.service';
import { ProjectsService } from './projects.service';
import { TicketsService } from './tickets.service';
import { UsersService } from './users.service';
import {
  AuditLog,
  Comment,
  Project,
  Ticket,
  TicketPriority,
  TicketStatus,
  TicketType,
  User,
  UserRole,
} from './entities';

class FakeRepository<T extends { id?: number }> {
  rows: T[];
  nextId: number;

  constructor(rows: T[] = []) {
    this.rows = rows;
    this.nextId = rows.length + 1;
  }

  create(value: Partial<T>) {
    return value as T;
  }

  async save(value: Partial<T> & { id?: number }) {
    if (!value.id) value.id = this.nextId++;
    const index = this.rows.findIndex((row) => row.id === value.id);
    if (index >= 0) Object.assign(this.rows[index], value);
    else this.rows.push(value as T);
    return value as T;
  }

  async find(options?: { where: Partial<T> }) {
    if (options?.where) return this.findMatchingWhere(options.where);
    return this.rows;
  }

  async findOne(options: { where: Partial<T> }) {
    return (
      this.rows.find((row) =>
        Object.entries(options.where).every(([key, value]) => {
          if (value && typeof value === 'object') return row[key] == null;
          return row[key] === value;
        }),
      ) ?? null
    );
  }

  async update(id: number, patch: Partial<T>) {
    const row = this.rows.find((item) => item.id === id);
    if (row) Object.assign(row, patch);
  }

  async upsert(value: T, conflictPaths: string[]) {
    const existing = this.rows.find((row) =>
      conflictPaths.every((path) => row[path] === value[path]),
    );
    if (existing) Object.assign(existing, value);
    else await this.save(value);
  }

  async count(options?: { where: Partial<T> }) {
    if (!options) return this.rows.length;
    return (await this.findMatchingWhere(options.where)).length;
  }

  async delete(criteria: number | Partial<T>) {
    if (typeof criteria === 'number') {
      this.rows = this.rows.filter((row) => row.id !== criteria);
      return;
    }

    this.rows = this.rows.filter(
      (row) =>
        !Object.entries(criteria).every(([key, value]) => row[key] === value),
    );
  }

  private async findMatchingWhere(where: Partial<T>) {
    return this.rows.filter((row) =>
      Object.entries(where).every(([key, value]) => {
        if (value && typeof value === 'object') return row[key] == null;
        return row[key] === value;
      }),
    );
  }
}

describe('IssueflowService', () => {
  let users: FakeRepository<User>;
  let projects: FakeRepository<Project>;
  let projectMembers: FakeRepository<{
    id?: number;
    projectId: number;
    userId: number;
  }>;
  let tickets: FakeRepository<Ticket>;
  let comments: FakeRepository<Comment>;
  let auditLogs: FakeRepository<AuditLog>;
  let dependencies: FakeRepository<{
    id?: number;
    ticketId: number;
    blockedBy: number;
  }>;
  let revokedTokens: FakeRepository<{
    id?: number;
    tokenHash: string;
    expiresAt: Date;
  }>;
  let service: IssueflowService;

  beforeEach(() => {
    users = new FakeRepository<User>();
    projects = new FakeRepository<Project>();
    projectMembers = new FakeRepository();
    tickets = new FakeRepository<Ticket>();
    comments = new FakeRepository<Comment>();
    auditLogs = new FakeRepository<AuditLog>();
    dependencies = new FakeRepository();
    revokedTokens = new FakeRepository();
    const auditService = new AuditService(auditLogs as never);
    const passwordService = new PasswordService();
    const usersService = new UsersService(
      users as never,
      auditService,
      passwordService,
    );
    const authService = new AuthService(
      new JwtService({ secret: 'issueflow-local-secret' }),
      users as never,
      revokedTokens as never,
      auditService,
      passwordService,
      usersService,
    );
    const projectsService = new ProjectsService(
      projects as never,
      projectMembers as never,
      tickets as never,
      auditService,
      usersService,
    );
    const ticketsService = new TicketsService(
      tickets as never,
      dependencies as never,
      auditService,
      projectsService,
      usersService,
    );
    const commentsService = new CommentsService(
      comments as never,
      users as never,
      auditService,
      ticketsService,
      usersService,
    );
    const attachmentsService = new AttachmentsService(
      new FakeRepository() as never,
      auditService,
      ticketsService,
    );
    service = new IssueflowService(
      authService,
      usersService,
      projectsService,
      ticketsService,
      commentsService,
      attachmentsService,
      auditService,
    );
  });

  it('creates users without returning password hashes and supports login', async () => {
    const user = await service.createUser({
      username: 'jdoe',
      email: 'jdoe@example.com',
      fullName: 'John Doe',
      role: UserRole.DEVELOPER,
      password: 'secret',
    });

    expect(user).toEqual({
      id: 1,
      username: 'jdoe',
      email: 'jdoe@example.com',
      fullName: 'John Doe',
      role: UserRole.DEVELOPER,
    });
    expect(users.rows[0].passwordHash).toBeDefined();

    await expect(
      service.login({ username: 'jdoe', password: 'wrong' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.login({ username: 'jdoe', password: 'secret' }),
    ).resolves.toMatchObject({
      tokenType: 'Bearer',
      expiresIn: 3600,
    });
  });

  it('stores known mentions and ignores unknown handles when creating comments', async () => {
    await users.save({
      id: 1,
      username: 'author',
      email: 'author@example.com',
      fullName: 'Author',
      role: UserRole.DEVELOPER,
    });
    await users.save({
      id: 2,
      username: 'jdoe',
      email: 'jdoe@example.com',
      fullName: 'John Doe',
      role: UserRole.DEVELOPER,
    });
    await tickets.save({
      id: 1,
      title: 'Bug',
      projectId: 1,
      status: TicketStatus.TODO,
      priority: TicketPriority.MEDIUM,
      type: TicketType.BUG,
      version: 1,
    });

    await expect(
      service.createComment(1, {
        authorId: 1,
        content: 'Please check @jdoe and @missing',
      }),
    ).resolves.toMatchObject({
      content: 'Please check @jdoe and @missing',
      mentionedUsers: [{ id: 2, username: 'jdoe' }],
    });
  });

  it('prevents backward status transitions', async () => {
    await tickets.save({
      id: 1,
      title: 'Review API',
      projectId: 1,
      status: TicketStatus.IN_REVIEW,
      priority: TicketPriority.MEDIUM,
      type: TicketType.TECHNICAL,
      version: 1,
    });

    await expect(
      service.updateTicket(1, {
        version: 1,
        status: TicketStatus.IN_PROGRESS,
      }),
    ).rejects.toThrow('cannot move backward');
  });

  it('prevents updates after a ticket is done', async () => {
    await tickets.save({
      id: 1,
      title: 'Closed issue',
      projectId: 1,
      status: TicketStatus.DONE,
      priority: TicketPriority.MEDIUM,
      type: TicketType.BUG,
      version: 1,
    });

    await expect(
      service.updateTicket(1, { version: 1, title: 'Edited closed issue' }),
    ).rejects.toThrow('DONE tickets cannot be updated');
  });

  it('requires dependencies to stay within the same project', async () => {
    await tickets.save({
      id: 1,
      title: 'Main issue',
      projectId: 1,
      status: TicketStatus.TODO,
      priority: TicketPriority.MEDIUM,
      type: TicketType.BUG,
      version: 1,
    });
    await tickets.save({
      id: 2,
      title: 'Other project blocker',
      projectId: 2,
      status: TicketStatus.TODO,
      priority: TicketPriority.MEDIUM,
      type: TicketType.TECHNICAL,
      version: 1,
    });

    await expect(service.addDependency(1, { blockedBy: 2 })).rejects.toThrow(
      'same project',
    );
  });

  it('prevents moving a ticket to done while blockers are unresolved', async () => {
    await tickets.save({
      id: 1,
      title: 'Main issue',
      projectId: 1,
      status: TicketStatus.IN_REVIEW,
      priority: TicketPriority.MEDIUM,
      type: TicketType.FEATURE,
      version: 1,
    });
    await tickets.save({
      id: 2,
      title: 'Blocking issue',
      projectId: 1,
      status: TicketStatus.IN_PROGRESS,
      priority: TicketPriority.MEDIUM,
      type: TicketType.TECHNICAL,
      version: 1,
    });
    await dependencies.save({ id: 1, ticketId: 1, blockedBy: 2 });

    await expect(
      service.updateTicket(1, { version: 1, status: TicketStatus.DONE }),
    ).rejects.toThrow('unresolved blockers');
  });

  it('rejects stale ticket updates', async () => {
    await tickets.save({
      id: 1,
      title: 'Concurrent ticket',
      projectId: 1,
      status: TicketStatus.TODO,
      priority: TicketPriority.MEDIUM,
      type: TicketType.BUG,
      version: 2,
    });

    await expect(
      service.updateTicket(1, { version: 1, title: 'Stale edit' }),
    ).rejects.toThrow('modified by another user');
  });

  it('rejects stale comment updates', async () => {
    await comments.save({
      id: 1,
      ticketId: 1,
      authorId: 1,
      content: 'Original',
      mentionedUsers: [],
      version: 3,
    });

    await expect(
      service.updateComment(1, 1, { version: 2, content: 'Stale edit' }),
    ).rejects.toThrow('modified by another user');
  });

  it('rejects unsupported attachment types', async () => {
    await expect(
      service.addAttachment(1, {
        originalname: 'script.sh',
        mimetype: 'application/x-sh',
        size: 42,
        buffer: Buffer.from('echo bad'),
      } as Express.Multer.File),
    ).rejects.toThrow('Attachment type');
  });

  it('rejects attachments larger than 10 MB', async () => {
    await expect(
      service.addAttachment(1, {
        originalname: 'large.pdf',
        mimetype: 'application/pdf',
        size: 10 * 1024 * 1024 + 1,
        buffer: Buffer.alloc(1),
      } as Express.Multer.File),
    ).rejects.toThrow('10 MB');
  });

  it('returns the persisted overdue flag instead of computing it from due date', async () => {
    await tickets.save({
      id: 1,
      title: 'Overdue but not critical',
      projectId: 1,
      status: TicketStatus.IN_PROGRESS,
      priority: TicketPriority.HIGH,
      type: TicketType.BUG,
      dueDate: new Date(Date.now() - 60_000),
      isOverdue: false,
      autoEscalationCount: 1,
      version: 1,
    });

    await expect(service.getTicket(1)).resolves.toMatchObject({
      id: 1,
      isOverdue: false,
    });
  });

  it('resets auto-escalation state on manual priority changes', async () => {
    await tickets.save({
      id: 1,
      title: 'Manually reprioritized',
      projectId: 1,
      status: TicketStatus.IN_PROGRESS,
      priority: TicketPriority.CRITICAL,
      type: TicketType.BUG,
      dueDate: new Date(Date.now() - 60_000),
      isOverdue: true,
      autoEscalationCount: 3,
      version: 1,
    });

    await service.updateTicket(1, {
      version: 1,
      priority: TicketPriority.MEDIUM,
    });

    expect(tickets.rows[0]).toMatchObject({
      priority: TicketPriority.MEDIUM,
      isOverdue: false,
      autoEscalationCount: 0,
    });
  });

  it('auto-assigns to the oldest project developer when workloads tie', async () => {
    await projects.save({ id: 1, name: 'Project', ownerId: 1 });
    await users.save({
      id: 1,
      username: 'older',
      email: 'older@example.com',
      fullName: 'Older Developer',
      role: UserRole.DEVELOPER,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });
    await users.save({
      id: 2,
      username: 'newer',
      email: 'newer@example.com',
      fullName: 'Newer Developer',
      role: UserRole.DEVELOPER,
      createdAt: new Date('2026-02-01T00:00:00Z'),
    });
    await projectMembers.save({ id: 1, projectId: 1, userId: 2 });
    await projectMembers.save({ id: 2, projectId: 1, userId: 1 });

    await expect(
      service.createTicket({
        title: 'Tie break',
        projectId: 1,
      }),
    ).resolves.toMatchObject({ assigneeId: 1 });
  });

  it('leaves tickets unassigned when a project has no developer members', async () => {
    await projects.save({ id: 1, name: 'Project', ownerId: 10 });
    await users.save({
      id: 1,
      username: 'global-dev',
      email: 'global@example.com',
      fullName: 'Global Developer',
      role: UserRole.DEVELOPER,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });

    await expect(
      service.createTicket({
        title: 'No project developers',
        projectId: 1,
      }),
    ).resolves.toMatchObject({ assigneeId: undefined });
  });

  it('requires admin to list deleted projects', async () => {
    await users.save({
      id: 1,
      username: 'dev',
      email: 'dev@example.com',
      fullName: 'Developer',
      role: UserRole.DEVELOPER,
    });

    await expect(service.listProjects(true, 1)).rejects.toThrow(
      'ADMIN user is required',
    );
  });

  it('requires admin to list deleted tickets', async () => {
    await users.save({
      id: 1,
      username: 'dev',
      email: 'dev@example.com',
      fullName: 'Developer',
      role: UserRole.DEVELOPER,
    });

    await expect(service.listTickets(undefined, true, 1)).rejects.toThrow(
      'ADMIN user is required',
    );
  });
});
