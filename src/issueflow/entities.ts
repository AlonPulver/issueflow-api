import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinTable,
  ManyToMany,
  PrimaryGeneratedColumn,
  Unique,
  VersionColumn,
} from 'typeorm';

export enum UserRole {
  ADMIN = 'ADMIN',
  DEVELOPER = 'DEVELOPER',
}

export enum TicketStatus {
  TODO = 'TODO',
  IN_PROGRESS = 'IN_PROGRESS',
  IN_REVIEW = 'IN_REVIEW',
  DONE = 'DONE',
}

export enum TicketPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export enum TicketType {
  BUG = 'BUG',
  FEATURE = 'FEATURE',
  TECHNICAL = 'TECHNICAL',
}

export enum AuditAction {
  CREATE = 'CREATE',
  UPDATE = 'UPDATE',
  DELETE = 'DELETE',
  RESTORE = 'RESTORE',
  LOGIN = 'LOGIN',
  LOGOUT = 'LOGOUT',
  IMPORT = 'IMPORT',
  ESCALATE = 'ESCALATE',
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  username: string;

  @Column({ unique: true })
  email: string;

  @Column()
  fullName: string;

  @Column()
  role: UserRole;

  @Column({ nullable: true })
  passwordHash?: string;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('projects')
export class Project {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column()
  ownerId: number;

  @Column({ type: 'timestamp', nullable: true })
  deletedAt?: Date;
}

@Entity('project_members')
@Unique(['projectId', 'userId'])
export class ProjectMember {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  projectId: number;

  @Column()
  userId: number;
}

@Entity('tickets')
@Index(['projectId'])
export class Ticket {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  title: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ default: TicketStatus.TODO })
  status: TicketStatus;

  @Column({ default: TicketPriority.MEDIUM })
  priority: TicketPriority;

  @Column({ default: TicketType.TECHNICAL })
  type: TicketType;

  @Column()
  projectId: number;

  @Column({ nullable: true })
  assigneeId?: number;

  @Column({ type: 'timestamp', nullable: true })
  dueDate?: Date;

  @Column({ name: 'is_overdue', default: false })
  isOverdue: boolean;

  @Column({ name: 'auto_escalation_count', default: 0 })
  autoEscalationCount: number;

  @Column({ type: 'timestamp', nullable: true })
  deletedAt?: Date;

  @VersionColumn()
  version: number;
}

@Entity('comments')
@Index(['ticketId'])
export class Comment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  ticketId: number;

  @Column()
  authorId: number;

  @Column({ type: 'text' })
  content: string;

  @ManyToMany(() => User, { eager: true })
  @JoinTable()
  mentionedUsers: User[];

  @CreateDateColumn()
  createdAt: Date;

  @VersionColumn()
  version: number;
}

@Entity('audit_logs')
@Index(['entityType', 'entityId'])
export class AuditLog {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  action: AuditAction;

  @Column()
  entityType: string;

  @Column({ nullable: true })
  entityId?: number;

  @Column({ nullable: true })
  performedBy?: number;

  @Column({ default: 'SYSTEM' })
  actor: string;

  @CreateDateColumn()
  timestamp: Date;
}

@Entity('ticket_dependencies')
@Unique(['ticketId', 'blockedBy'])
export class TicketDependency {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  ticketId: number;

  @Column()
  blockedBy: number;
}

@Entity('attachments')
@Index(['ticketId'])
export class Attachment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  ticketId: number;

  @Column()
  filename: string;

  @Column()
  contentType: string;

  @Column({ type: 'bytea' })
  data: Buffer;
}

@Entity('revoked_tokens')
export class RevokedToken {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  tokenHash: string;

  @Column({ type: 'timestamp' })
  expiresAt: Date;
}

export const entities = [
  User,
  Project,
  ProjectMember,
  Ticket,
  Comment,
  AuditLog,
  TicketDependency,
  Attachment,
  RevokedToken,
];
