import { FastifyRequest, FastifyReply } from 'fastify';
import { Errors } from '../errors/AppError.js';

/**
 * Verifies the Supabase JWT and attaches the decoded payload to request.user.
 * Registered globally on the Fastify instance via fastify-jwt with the
 * SUPABASE_JWT_SECRET — no per-route setup needed beyond calling this hook.
 */
export async function authenticate(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    await req.jwtVerify();
  } catch (err) {
    // Log the real error server-side for debugging; never expose it to the client.
    req.log.warn({ jwtError: String(err) }, 'JWT verification failed');
    throw Errors.unauthorized('Invalid or expired token');
  }
}
