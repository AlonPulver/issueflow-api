import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Attachment, AuditAction } from './entities';
import { AuditService } from './audit.service';
import { TicketsService } from './tickets.service';

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_ATTACHMENT_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'application/pdf',
  'text/plain',
]);

@Injectable()
export class AttachmentsService {
  constructor(
    @InjectRepository(Attachment) private attachments: Repository<Attachment>,
    private audit: AuditService,
    private tickets: TicketsService,
  ) {}

  async addAttachment(
    ticketId: number,
    file?: Express.Multer.File,
    actorId?: number,
  ) {
    if (!file) throw new BadRequestException('File is required');
    this.validateAttachment(file);
    await this.tickets.mustFindTicket(ticketId);
    const saved = await this.attachments.save(
      this.attachments.create({
        ticketId,
        filename: file.originalname,
        contentType: file.mimetype,
        data: file.buffer,
      }),
    );
    await this.audit.record(
      AuditAction.CREATE,
      'ATTACHMENT',
      saved.id,
      actorId,
      'USER',
    );
    return {
      id: saved.id,
      ticketId: saved.ticketId,
      filename: saved.filename,
      contentType: saved.contentType,
    };
  }

  async deleteAttachment(
    ticketId: number,
    attachmentId: number,
    actorId?: number,
  ) {
    await this.attachments.delete({ id: attachmentId, ticketId });
    await this.audit.record(
      AuditAction.DELETE,
      'ATTACHMENT',
      attachmentId,
      actorId,
      'USER',
    );
  }

  private validateAttachment(file: Express.Multer.File) {
    if (file.size > MAX_ATTACHMENT_BYTES) {
      throw new BadRequestException('Attachment size must not exceed 10 MB');
    }

    if (!ALLOWED_ATTACHMENT_TYPES.has(file.mimetype)) {
      throw new BadRequestException(
        'Attachment type must be image/png, image/jpeg, application/pdf, or text/plain',
      );
    }
  }
}
