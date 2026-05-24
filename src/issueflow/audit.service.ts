import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditAction, AuditLog } from './entities';

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog) private auditLogs: Repository<AuditLog>,
  ) {}

  async list(filters: Partial<AuditLog>) {
    return this.auditLogs.find({
      where: filters,
      order: { timestamp: 'DESC' },
    });
  }

  async record(
    action: AuditAction,
    entityType: string,
    entityId?: number,
    performedBy?: number,
    actor = 'SYSTEM',
  ) {
    await this.auditLogs.save(
      this.auditLogs.create({
        action,
        entityType,
        entityId,
        performedBy,
        actor,
      }),
    );
  }
}
