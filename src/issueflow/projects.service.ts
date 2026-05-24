import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import {
  AuditAction,
  Project,
  ProjectMember,
  Ticket,
  TicketStatus,
  UserRole,
} from './entities';
import { CreateProjectDto, UpdateProjectDto } from './dto';
import { AuditService } from './audit.service';
import { UsersService } from './users.service';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectRepository(Project) private projects: Repository<Project>,
    @InjectRepository(ProjectMember)
    private projectMembers: Repository<ProjectMember>,
    @InjectRepository(Ticket) private tickets: Repository<Ticket>,
    private audit: AuditService,
    private users: UsersService,
  ) {}

  async listProjects(includeDeleted = false, actorId?: number) {
    if (includeDeleted) await this.users.requireAdmin(actorId);
    const where = includeDeleted
      ? { deletedAt: Not(IsNull()) }
      : { deletedAt: IsNull() };
    return this.projects.find({ where });
  }

  async getProject(id: number) {
    return this.mustFindProject(id);
  }

  async createProject(dto: CreateProjectDto, actorId?: number) {
    const owner = await this.users.mustFindUser(dto.ownerId);
    const saved = await this.projects.save(this.projects.create(dto));
    if (owner.role === UserRole.DEVELOPER) {
      await this.projectMembers.upsert(
        { projectId: saved.id, userId: owner.id },
        ['projectId', 'userId'],
      );
    }
    await this.audit.record(
      AuditAction.CREATE,
      'PROJECT',
      saved.id,
      actorId,
      'USER',
    );
    return saved;
  }

  async updateProject(id: number, dto: UpdateProjectDto, actorId?: number) {
    await this.mustFindProject(id);
    await this.projects.update(id, dto);
    await this.audit.record(AuditAction.UPDATE, 'PROJECT', id, actorId, 'USER');
    return this.getProject(id);
  }

  async deleteProject(id: number, actorId?: number) {
    await this.mustFindProject(id);
    await this.projects.update(id, { deletedAt: new Date() });
    await this.audit.record(AuditAction.DELETE, 'PROJECT', id, actorId, 'USER');
  }

  async restoreProject(id: number, actorId?: number) {
    await this.users.requireAdmin(actorId);
    const project = await this.projects.findOne({
      where: { id, deletedAt: Not(IsNull()) },
    });
    if (!project) throw new NotFoundException('Deleted project not found');
    await this.projects.update(id, { deletedAt: null });
    await this.audit.record(
      AuditAction.RESTORE,
      'PROJECT',
      id,
      actorId,
      'USER',
    );
  }

  async addProjectMember(projectId: number, userId: number, actorId?: number) {
    await this.mustFindProject(projectId);
    const user = await this.users.mustFindUser(userId);
    if (user.role !== UserRole.DEVELOPER) {
      throw new BadRequestException('Only DEVELOPER users can join a project');
    }

    await this.projectMembers.upsert({ projectId, userId }, [
      'projectId',
      'userId',
    ]);
    await this.audit.record(
      AuditAction.UPDATE,
      'PROJECT',
      projectId,
      actorId,
      'USER',
    );
  }

  async projectWorkload(projectId: number) {
    await this.mustFindProject(projectId);
    const developers = await this.projectDevelopers(projectId);
    const rows = await Promise.all(
      developers.map(async (user) => ({
        userId: user.id,
        username: user.username,
        createdAt: user.createdAt,
        openTicketCount: await this.tickets.count({
          where: {
            projectId,
            assigneeId: user.id,
            deletedAt: IsNull(),
            status: Not(TicketStatus.DONE),
          },
        }),
      })),
    );
    return rows
      .sort(
        (a, b) =>
          a.openTicketCount - b.openTicketCount ||
          a.createdAt.getTime() - b.createdAt.getTime() ||
          a.userId - b.userId,
      )
      .map((row) => ({
        userId: row.userId,
        username: row.username,
        openTicketCount: row.openTicketCount,
      }));
  }

  async mustFindProject(id: number) {
    const project = await this.projects.findOne({
      where: { id, deletedAt: IsNull() },
    });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }

  async validateProjectDeveloper(projectId: number, userId: number) {
    const user = await this.users.mustFindUser(userId);
    if (user.role !== UserRole.DEVELOPER) {
      throw new BadRequestException('Assignee must be a DEVELOPER');
    }

    const membership = await this.projectMembers.findOne({
      where: { projectId, userId },
    });
    if (!membership) {
      throw new BadRequestException(
        'Assignee must be a developer member of the project',
      );
    }
  }

  private async projectDevelopers(projectId: number) {
    const memberships = await this.projectMembers.find({
      where: { projectId },
    });
    const users = await Promise.all(
      memberships.map((membership) =>
        this.users.mustFindUser(membership.userId),
      ),
    );
    return users
      .filter((user) => user.role === UserRole.DEVELOPER)
      .sort(
        (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id,
      );
  }
}
