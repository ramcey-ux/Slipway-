import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Kysely } from 'kysely';
import * as argon2 from 'argon2';
import * as jwt from 'jsonwebtoken';
import { KYSELY_CONNECTION } from '../../db/database.module';
import { Database } from '../../db/types';

export interface LoginResult {
  token: string;
  user: {
    id: string;
    companyId: string;
    email: string;
    fullName: string;
    permissions: string[];
  };
}

/**
 * PLACEHOLDER AUTH: Argon2id password hashing + a single signed JWT stored
 * in an httpOnly cookie. This is a simplified stand-in for the real Phase 1
 * rotating refresh-token/session architecture described in the project
 * handoff, which did not exist in this repository. See
 * PHASE_7_COMPLETION_REPORT.md.
 */
@Injectable()
export class AuthService {
  constructor(@Inject(KYSELY_CONNECTION) private readonly db: Kysely<Database>) {}

  async validateAndLogin(email: string, password: string): Promise<LoginResult> {
    const user = await this.db
      .selectFrom('users')
      .selectAll()
      .where('email', '=', email)
      .where('active', '=', true)
      .executeTakeFirst();

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await argon2.verify(user.password_hash, password);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const permissions = await this.getPermissionsForUser(user.id);

    const payload = {
      sub: user.id,
      companyId: user.company_id,
      email: user.email,
      fullName: user.full_name,
      permissions,
    };

    const token = jwt.sign(payload, process.env.JWT_SECRET as string, {
      expiresIn: (process.env.JWT_EXPIRES_IN ?? '8h') as jwt.SignOptions['expiresIn'],
    });

    return {
      token,
      user: {
        id: user.id,
        companyId: user.company_id,
        email: user.email,
        fullName: user.full_name,
        permissions,
      },
    };
  }

  async getPermissionsForUser(userId: string): Promise<string[]> {
    const rows = await this.db
      .selectFrom('user_roles')
      .innerJoin('role_permissions', 'role_permissions.role_id', 'user_roles.role_id')
      .innerJoin('permissions', 'permissions.id', 'role_permissions.permission_id')
      .select('permissions.code')
      .distinct()
      .where('user_roles.user_id', '=', userId)
      .execute();

    return rows.map((r) => r.code);
  }

  async hashPassword(password: string): Promise<string> {
    return argon2.hash(password);
  }
}
