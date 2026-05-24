import { Injectable } from '@nestjs/common';
import { pbkdf2Sync, randomBytes, timingSafeEqual } from 'crypto';

@Injectable()
export class PasswordService {
  hash(password: string) {
    const salt = randomBytes(16).toString('hex');
    const hash = pbkdf2Sync(password, salt, 120_000, 32, 'sha256').toString(
      'hex',
    );
    return `pbkdf2_sha256$120000$${salt}$${hash}`;
  }

  verify(password: string, passwordHash?: string) {
    if (!passwordHash) return false;
    const [algorithm, iterations, salt, hash] = passwordHash.split('$');
    if (algorithm !== 'pbkdf2_sha256' || !iterations || !salt || !hash) {
      return false;
    }

    const computed = pbkdf2Sync(
      password,
      salt,
      Number(iterations),
      32,
      'sha256',
    ).toString('hex');
    const expected = Buffer.from(hash, 'hex');
    const actual = Buffer.from(computed, 'hex');
    if (expected.length !== actual.length) return false;
    return timingSafeEqual(expected, actual);
  }
}
