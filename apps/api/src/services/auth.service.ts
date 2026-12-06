import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { ServiceResult } from '@clip/shared';
import { env } from '../config/env.js';
import { userRepository } from '../repositories/user.repository.js';
import type { AuthTokenPayload } from '../middlewares/auth.middleware.js';

export interface AuthSessionData {
  user: { id: string; email: string; name: string; role: string };
  token: string;
  rememberMe: boolean;
}

function issueToken(
  user: { id: string; email: string; name: string; role: string },
  rememberMe = true
): string {
  const payload: AuthTokenPayload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role
  };
  const expiresIn = (rememberMe ? '30d' : env.JWT_EXPIRES_IN || '1d') as SignOptions['expiresIn'];
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn });
}

export const authService = {
  async getSetupStatus(): Promise<ServiceResult<{ needsSetup: boolean }>> {
    const count = await userRepository.countUsers();
    return { ok: true, data: { needsSetup: count === 0 } };
  },

  async setupFirstAdmin(input: {
    name: string;
    email: string;
    password: string;
    rememberMe?: boolean;
  }): Promise<ServiceResult<AuthSessionData>> {
    const existingCount = await userRepository.countUsers();
    if (existingCount > 0) {
      return {
        ok: false,
        code: 'SETUP_ALREADY_COMPLETED',
        message: 'Akun pemilik studio sudah terdaftar. Silakan masuk melalui halaman Login.',
        statusCode: 409
      };
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const created = await userRepository.createUser({
      name: input.name,
      email: input.email.toLowerCase(),
      passwordHash,
      role: 'admin'
    });

    const rememberMe = input.rememberMe !== false;
    const token = issueToken(created, rememberMe);
    return { ok: true, data: { user: created, token, rememberMe } };
  },

  async login(input: { email: string; password: string; rememberMe?: boolean }): Promise<ServiceResult<AuthSessionData>> {
    const user = await userRepository.findByEmail(input.email.toLowerCase());
    if (!user) {
      return {
        ok: false,
        code: 'INVALID_CREDENTIALS',
        message: 'Email atau kata sandi tidak sesuai.',
        statusCode: 401
      };
    }

    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) {
      return {
        ok: false,
        code: 'INVALID_CREDENTIALS',
        message: 'Email atau kata sandi tidak sesuai.',
        statusCode: 401
      };
    }

    const safeUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role
    };
    const rememberMe = input.rememberMe !== false;
    const token = issueToken(safeUser, rememberMe);
    return { ok: true, data: { user: safeUser, token, rememberMe } };
  },

  async getCurrentUser(userId: string): Promise<ServiceResult<{ id: string; email: string; name: string; role: string }>> {
    const user = await userRepository.findById(userId);
    if (!user) {
      return {
        ok: false,
        code: 'USER_NOT_FOUND',
        message: 'Profil pengguna tidak ditemukan.',
        statusCode: 404
      };
    }
    return { ok: true, data: user };
  }
};
