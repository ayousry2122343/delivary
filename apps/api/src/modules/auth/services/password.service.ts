import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';

@Injectable()
export class PasswordService {
  private readonly cost = 12;

  async hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, this.cost);
  }

  async compare(plain: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plain, hash);
  }

  /** Validates password strength: min 8 chars, at least 1 letter, 1 digit. */
  validateStrength(password: string): { valid: boolean; reason?: string } {
    if (password.length < 8) {
      return { valid: false, reason: 'Password must be at least 8 characters' };
    }
    if (!/[A-Za-z]/.test(password)) {
      return { valid: false, reason: 'Password must contain a letter' };
    }
    if (!/\d/.test(password)) {
      return { valid: false, reason: 'Password must contain a digit' };
    }
    return { valid: true };
  }
}
