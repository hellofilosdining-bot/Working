import { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { Prisma } from '@prisma/client';
import { AppError } from '../errors/AppError.js';
import { ZodError } from 'zod';
import { errorsTotal } from '../../lib/metrics.js';

export function errorHandler(
  error: FastifyError | AppError | ZodError | Error,
  req: FastifyRequest,
  reply: FastifyReply,
): void {
  // Known application errors
  if (error instanceof AppError) {
    errorsTotal.inc({ code: error.code, status_code: String(error.statusCode) });
    reply.status(error.statusCode).send({
      error: { code: error.code, message: error.message },
    });
    return;
  }

  // Zod validation errors (should be caught by schema validation, but just in case)
  if (error instanceof ZodError) {
    errorsTotal.inc({ code: 'VALIDATION_ERROR', status_code: '400' });
    reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: error.flatten().fieldErrors,
      },
    });
    return;
  }

  // Prisma known request errors — translate to safe HTTP responses
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      errorsTotal.inc({ code: 'CONFLICT', status_code: '409' });
      reply.status(409).send({
        error: { code: 'CONFLICT', message: 'A record with this data already exists' },
      });
      return;
    }
    if (error.code === 'P2025') {
      errorsTotal.inc({ code: 'NOT_FOUND', status_code: '404' });
      reply.status(404).send({
        error: { code: 'NOT_FOUND', message: 'Record not found' },
      });
      return;
    }
    // All other known Prisma errors: log and return 400
    req.log.warn({ prismaCode: error.code, reqId: req.id }, 'Prisma request error');
    errorsTotal.inc({ code: 'DATABASE_ERROR', status_code: '400' });
    reply.status(400).send({
      error: { code: 'DATABASE_ERROR', message: 'Database operation failed' },
    });
    return;
  }

  // Prisma validation errors (wrong types passed to queries)
  if (error instanceof Prisma.PrismaClientValidationError) {
    req.log.warn({ reqId: req.id }, 'Prisma validation error');
    errorsTotal.inc({ code: 'VALIDATION_ERROR', status_code: '400' });
    reply.status(400).send({
      error: { code: 'VALIDATION_ERROR', message: 'Invalid data provided' },
    });
    return;
  }

  // Fastify built-in errors (e.g. FST_ERR_VALIDATION)
  if ('statusCode' in error && typeof error.statusCode === 'number') {
    const code = (error as FastifyError).code ?? 'FASTIFY_ERROR';
    errorsTotal.inc({ code, status_code: String(error.statusCode) });
    reply.status(error.statusCode).send({
      error: { code, message: error.message },
    });
    return;
  }

  // Unknown — don't leak internals in production
  req.log.error({ err: error, reqId: req.id }, 'Unhandled error');
  errorsTotal.inc({ code: 'INTERNAL_ERROR', status_code: '500' });
  reply.status(500).send({
    error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
  });
}
