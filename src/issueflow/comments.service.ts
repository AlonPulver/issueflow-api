import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditAction, Comment, User } from './entities';
import { CreateCommentDto, UpdateCommentDto } from './dto';
import { AuditService } from './audit.service';
import { TicketsService } from './tickets.service';
import { UsersService } from './users.service';

@Injectable()
export class CommentsService {
  constructor(
    @InjectRepository(Comment) private comments: Repository<Comment>,
    @InjectRepository(User) private users: Repository<User>,
    private audit: AuditService,
    private tickets: TicketsService,
    private usersService: UsersService,
  ) {}

  async listComments(ticketId: number) {
    await this.tickets.mustFindTicket(ticketId);
    return this.comments.find({ where: { ticketId } });
  }

  async createComment(
    ticketId: number,
    dto: CreateCommentDto,
    actorId?: number,
  ) {
    await this.tickets.mustFindTicket(ticketId);
    await this.usersService.mustFindUser(dto.authorId);
    const mentionedUsers = await this.resolveMentions(dto.content);
    const saved = await this.comments.save(
      this.comments.create({
        ticketId,
        authorId: dto.authorId,
        content: dto.content,
        mentionedUsers,
      }),
    );
    await this.audit.record(
      AuditAction.CREATE,
      'COMMENT',
      saved.id,
      actorId,
      'USER',
    );
    return saved;
  }

  async updateComment(
    ticketId: number,
    commentId: number,
    dto: UpdateCommentDto,
    actorId?: number,
  ) {
    const comment = await this.mustFindComment(ticketId, commentId);
    this.validateVersion(comment.version, dto.version, 'Comment');
    comment.content = dto.content;
    comment.mentionedUsers = await this.resolveMentions(dto.content);
    await this.comments.save(comment);
    await this.audit.record(
      AuditAction.UPDATE,
      'COMMENT',
      commentId,
      actorId,
      'USER',
    );
    return this.mustFindComment(ticketId, commentId);
  }

  async deleteComment(ticketId: number, commentId: number, actorId?: number) {
    await this.mustFindComment(ticketId, commentId);
    await this.comments.delete(commentId);
    await this.audit.record(
      AuditAction.DELETE,
      'COMMENT',
      commentId,
      actorId,
      'USER',
    );
  }

  async mentionsForUser(userId: number, page = 1, pageSize = 20) {
    const user = await this.usersService.mustFindUser(userId);
    const [data, total] = await this.comments
      .createQueryBuilder('comment')
      .leftJoinAndSelect('comment.mentionedUsers', 'user')
      .where('user.id = :userId', { userId: user.id })
      .orderBy('comment.createdAt', 'DESC')
      .addOrderBy('comment.id', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    return { data, total, page };
  }

  private async mustFindComment(ticketId: number, id: number) {
    const comment = await this.comments.findOne({ where: { id, ticketId } });
    if (!comment) throw new NotFoundException('Comment not found');
    return comment;
  }

  private async resolveMentions(content: string) {
    const usernames = [
      ...new Set(
        [...content.matchAll(/@([a-zA-Z0-9_.-]+)/g)].map((match) => match[1]),
      ),
    ];
    const users = [];
    for (const username of usernames) {
      const user = await this.users.findOne({ where: { username } });
      if (user) users.push(user);
    }
    return users;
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
}
