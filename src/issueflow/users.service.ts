import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditAction, User, UserRole } from './entities';
import { CreateUserDto, UpdateUserDto } from './dto';
import { AuditService } from './audit.service';
import { PasswordService } from './password.service';

@Injectable()
export class UsersService implements OnModuleInit {
  constructor(
    @InjectRepository(User) private users: Repository<User>,
    private audit: AuditService,
    private passwords: PasswordService,
  ) {}

  async onModuleInit() {
    await this.ensureDefaultAdmin();
  }

  async listUsers() {
    return (await this.users.find()).map(this.publicUser);
  }

  async getUser(id: number) {
    return this.publicUser(await this.mustFindUser(id));
  }

  async createUser(dto: CreateUserDto, actorId?: number) {
    const { password, ...userData } = dto;
    const user = this.users.create({
      ...userData,
      passwordHash: this.passwords.hash(password ?? 'secret'),
    });
    const saved = await this.users.save(user);
    await this.audit.record(
      AuditAction.CREATE,
      'USER',
      saved.id,
      actorId,
      'USER',
    );
    return this.publicUser(saved);
  }

  async updateUser(id: number, dto: UpdateUserDto, actorId?: number) {
    await this.mustFindUser(id);
    const patch: Partial<User> = { ...dto };
    delete (patch as { password?: string }).password;
    if (dto.password) patch.passwordHash = this.passwords.hash(dto.password);
    await this.users.update(id, patch);
    await this.audit.record(AuditAction.UPDATE, 'USER', id, actorId, 'USER');
    return this.getUser(id);
  }

  async deleteUser(id: number, actorId?: number) {
    await this.mustFindUser(id);
    await this.users.delete(id);
    await this.audit.record(AuditAction.DELETE, 'USER', id, actorId, 'USER');
  }

  async mustFindUser(id: number) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async requireAdmin(userId?: number) {
    if (!userId) throw new ForbiddenException('ADMIN user is required');
    const user = await this.mustFindUser(userId);
    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('ADMIN user is required');
    }
  }

  publicUser(user: User) {
    const safeUser = { ...user };
    delete safeUser.passwordHash;
    return safeUser;
  }

  private async ensureDefaultAdmin() {
    const existing = await this.users.findOne({ where: { username: 'admin' } });
    if (existing) {
      if (!existing.passwordHash?.startsWith('pbkdf2_sha256$')) {
        existing.passwordHash = this.passwords.hash('admin');
        await this.users.save(existing);
      }
      return;
    }

    await this.users.save(
      this.users.create({
        username: 'admin',
        email: 'admin@example.com',
        fullName: 'Default Admin',
        role: UserRole.ADMIN,
        passwordHash: this.passwords.hash('admin'),
      }),
    );
  }
}
