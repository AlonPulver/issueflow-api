import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import { IsNull, Not, Repository } from 'typeorm';
import {
  AuditAction,
  Ticket,
  TicketDependency,
  TicketPriority,
  TicketStatus,
  TicketType,
} from './entities';
import { CreateDependencyDto, CreateTicketDto, UpdateTicketDto } from './dto';
import { AuditService } from './audit.service';
import { ProjectsService } from './projects.service';
import { UsersService } from './users.service';

const STATUS_ORDER = [
  TicketStatus.TODO,
  TicketStatus.IN_PROGRESS,
  TicketStatus.IN_REVIEW,
  TicketStatus.DONE,
];

@Injectable()
export class TicketsService implements OnModuleInit, OnModuleDestroy {
  private escalationTimer?: NodeJS.Timeout;

  constructor(
    @InjectRepository(Ticket) private tickets: Repository<Ticket>,
    @InjectRepository(TicketDependency)
    private dependencies: Repository<TicketDependency>,
    private audit: AuditService,
    private projects: ProjectsService,
    private users: UsersService,
  ) {}

  async onModuleInit() {
    await this.escalateOverdueTickets();
    this.escalationTimer = setInterval(
      () => this.escalateOverdueTickets(),
      60_000,
    );
    this.escalationTimer.unref?.();
  }

  onModuleDestroy() {
    if (this.escalationTimer) clearInterval(this.escalationTimer);
  }

  async listTickets(projectId?: number, deleted = false, actorId?: number) {
    if (deleted) await this.users.requireAdmin(actorId);
    const where: Record<string, unknown> = {
      deletedAt: deleted ? Not(IsNull()) : IsNull(),
    };
    if (projectId) where.projectId = projectId;
    return (await this.tickets.find({ where })).map(this.ticketResponse);
  }

  async getTicket(id: number) {
    return this.ticketResponse(await this.mustFindTicket(id));
  }

  async createTicket(dto: CreateTicketDto, actorId?: number) {
    await this.projects.mustFindProject(dto.projectId);
    if (dto.assigneeId) {
      await this.projects.validateProjectDeveloper(
        dto.projectId,
        dto.assigneeId,
      );
    }
    const assigneeId =
      dto.assigneeId ?? (await this.leastLoadedDeveloper(dto.projectId));
    const saved = await this.tickets.save(
      this.tickets.create({
        ...dto,
        status: dto.status ?? TicketStatus.TODO,
        priority: dto.priority ?? TicketPriority.MEDIUM,
        type: dto.type ?? TicketType.TECHNICAL,
        assigneeId,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
      }),
    );
    await this.audit.record(
      AuditAction.CREATE,
      'TICKET',
      saved.id,
      actorId,
      'USER',
    );
    return this.ticketResponse(saved);
  }

  async updateTicket(id: number, dto: UpdateTicketDto, actorId?: number) {
    const ticket = await this.mustFindTicket(id);
    this.validateVersion(ticket.version, dto.version, 'Ticket');
    this.validateTicketLifecycle(ticket, dto);
    await this.validateResolvedBlockers(ticket, dto);
    if (dto.assigneeId) {
      await this.projects.validateProjectDeveloper(
        ticket.projectId,
        dto.assigneeId,
      );
    }
    const priorityChanged = !!dto.priority && dto.priority !== ticket.priority;
    Object.assign(ticket, {
      ...dto,
      dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
    });
    if (priorityChanged) {
      ticket.isOverdue = false;
      ticket.autoEscalationCount = 0;
    }
    await this.tickets.save(ticket);
    await this.audit.record(AuditAction.UPDATE, 'TICKET', id, actorId, 'USER');
    return this.getTicket(id);
  }

  async deleteTicket(id: number, actorId?: number) {
    await this.mustFindTicket(id);
    await this.tickets.update(id, { deletedAt: new Date() });
    await this.audit.record(AuditAction.DELETE, 'TICKET', id, actorId, 'USER');
  }

  async restoreTicket(id: number, actorId?: number) {
    await this.users.requireAdmin(actorId);
    const ticket = await this.tickets.findOne({
      where: { id, deletedAt: Not(IsNull()) },
    });
    if (!ticket) throw new NotFoundException('Deleted ticket not found');
    await this.tickets.update(id, { deletedAt: null });
    await this.audit.record(AuditAction.RESTORE, 'TICKET', id, actorId, 'USER');
  }

  async exportTickets(projectId?: number) {
    const rows = await this.listTickets(projectId);
    return stringify(rows, {
      header: true,
      columns: [
        'id',
        'title',
        'description',
        'status',
        'priority',
        'type',
        'assigneeId',
      ],
    });
  }

  async importTickets(
    projectId: number,
    file?: Express.Multer.File,
    actorId?: number,
  ) {
    if (!file) throw new BadRequestException('CSV file is required');
    await this.projects.mustFindProject(projectId);
    const records = parse(file.buffer.toString('utf8'), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });
    let created = 0;
    const errors = [];
    for (const [index, row] of records.entries()) {
      try {
        await this.createTicket(
          {
            title: row.title,
            description: row.description,
            status: row.status || TicketStatus.TODO,
            priority: row.priority || TicketPriority.MEDIUM,
            type: row.type || TicketType.TECHNICAL,
            projectId,
            assigneeId: row.assigneeId ? Number(row.assigneeId) : undefined,
          },
          actorId,
        );
        created += 1;
      } catch (error) {
        errors.push({ row: index + 2, error: error.message });
      }
    }
    await this.audit.record(
      AuditAction.IMPORT,
      'TICKET',
      projectId,
      actorId,
      'USER',
    );
    return { created, failed: errors.length, errors };
  }

  async addDependency(
    ticketId: number,
    dto: CreateDependencyDto,
    actorId?: number,
  ) {
    if (ticketId === dto.blockedBy) {
      throw new BadRequestException('A ticket cannot depend on itself');
    }
    const ticket = await this.mustFindTicket(ticketId);
    const blocker = await this.mustFindTicket(dto.blockedBy);
    if (ticket.projectId !== blocker.projectId) {
      throw new BadRequestException(
        'Dependent tickets must belong to the same project',
      );
    }
    await this.dependencies.upsert({ ticketId, blockedBy: dto.blockedBy }, [
      'ticketId',
      'blockedBy',
    ]);
    await this.audit.record(
      AuditAction.CREATE,
      'DEPENDENCY',
      ticketId,
      actorId,
      'USER',
    );
  }

  async listDependencies(ticketId: number) {
    await this.mustFindTicket(ticketId);
    const links = await this.dependencies.find({ where: { ticketId } });
    const blockers = await Promise.all(
      links.map((link) => this.mustFindTicket(link.blockedBy)),
    );
    return blockers.map(({ id, title, status }) => ({ id, title, status }));
  }

  async removeDependency(
    ticketId: number,
    blockerId: number,
    actorId?: number,
  ) {
    await this.dependencies.delete({ ticketId, blockedBy: blockerId });
    await this.audit.record(
      AuditAction.DELETE,
      'DEPENDENCY',
      ticketId,
      actorId,
      'USER',
    );
  }

  async mustFindTicket(id: number) {
    const ticket = await this.tickets.findOne({
      where: { id, deletedAt: IsNull() },
    });
    if (!ticket) throw new NotFoundException('Ticket not found');
    return ticket;
  }

  private async escalateOverdueTickets() {
    const openTicketsWithDueDates = await this.tickets
      .createQueryBuilder('ticket')
      .where('ticket.deletedAt IS NULL')
      .andWhere('ticket.status != :done', { done: TicketStatus.DONE })
      .andWhere('ticket.dueDate IS NOT NULL')
      .getMany();

    const now = Date.now();
    for (const ticket of openTicketsWithDueDates) {
      const overdue = ticket.dueDate.getTime() < now;
      if (!overdue) {
        if (ticket.isOverdue || ticket.autoEscalationCount) {
          ticket.isOverdue = false;
          ticket.autoEscalationCount = 0;
          await this.tickets.save(ticket);
        }
        continue;
      }

      if (ticket.priority !== TicketPriority.CRITICAL) {
        ticket.priority = this.nextPriority(ticket.priority);
        ticket.autoEscalationCount = (ticket.autoEscalationCount ?? 0) + 1;
      }
      ticket.isOverdue = ticket.priority === TicketPriority.CRITICAL;
      await this.tickets.save(ticket);
      await this.audit.record(
        AuditAction.ESCALATE,
        'TICKET',
        ticket.id,
        undefined,
        'SYSTEM',
      );
    }
  }

  private async leastLoadedDeveloper(projectId: number) {
    const workload = await this.projects.projectWorkload(projectId);
    return workload[0]?.userId;
  }

  private validateTicketLifecycle(ticket: Ticket, dto: UpdateTicketDto) {
    if (ticket.status === TicketStatus.DONE) {
      throw new BadRequestException('DONE tickets cannot be updated');
    }

    if (!dto.status || dto.status === ticket.status) return;

    const currentIndex = STATUS_ORDER.indexOf(ticket.status);
    const nextIndex = STATUS_ORDER.indexOf(dto.status);
    if (nextIndex < currentIndex) {
      throw new BadRequestException(
        `Ticket status cannot move backward from ${ticket.status} to ${dto.status}`,
      );
    }
  }

  private validateVersion(
    currentVersion: number,
    requestedVersion: number,
    entityName: string,
  ) {
    if (requestedVersion !== currentVersion) {
      throw new ConflictException(
        `${entityName} was modified by another user; reload it and retry`,
      );
    }
  }

  private async validateResolvedBlockers(ticket: Ticket, dto: UpdateTicketDto) {
    if (dto.status !== TicketStatus.DONE) return;

    const blockers = await this.listDependencies(ticket.id);
    const unresolved = blockers.filter(
      (blocker) => blocker.status !== TicketStatus.DONE,
    );

    if (unresolved.length > 0) {
      throw new BadRequestException(
        'Ticket cannot be moved to DONE while it has unresolved blockers',
      );
    }
  }

  private nextPriority(priority: TicketPriority) {
    if (priority === TicketPriority.LOW) return TicketPriority.MEDIUM;
    if (priority === TicketPriority.MEDIUM) return TicketPriority.HIGH;
    return TicketPriority.CRITICAL;
  }

  private ticketResponse(ticket: Ticket) {
    return {
      ...ticket,
      isOverdue: ticket.isOverdue,
    };
  }
}
