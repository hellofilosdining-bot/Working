import { UserRole } from '@prisma/client';

// Tell @fastify/jwt what our JWT payload looks like so req.user is typed correctly.
declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: {
      sub: string;
      email: string;
      role?: string;
      user_metadata?: { name?: string };
      iat?: number;
      exp?: number;
    };
    user: {
      sub: string;
      email: string;
      role?: string;
      user_metadata?: { name?: string };
      iat: number;
      exp: number;
    };
  }
}

declare module 'fastify' {
  interface FastifyRequest {
    membership?: {
      role: UserRole;
      isActive: boolean;
    };
  }
}
