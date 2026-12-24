import { prisma } from '../common/utils/prisma.js';
import { Errors } from '../common/errors/AppError.js';
import { CreateTableInput, UpdateTableInput } from './tables.schema.js';
import { Prisma } from '@prisma/client';

export const tablesService = {
  async list(restaurantId: string) {
    return prisma.table.findMany({
      where: { restaurantId },
      orderBy: { createdAt: 'asc' },
    });
  },

  async create(restaurantId: string, data: CreateTableInput) {
    try {
      return await prisma.$transaction(async (tx) => {
        if (data.isOwnerTable) {
          await tx.table.updateMany({
            where: { restaurantId, isOwnerTable: true },
            data: { isOwnerTable: false },
          });
        }

        return tx.table.create({
          data: {
            restaurantId,
            ...data,
          },
        });
      });
    } catch (err: unknown) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw Errors.badRequest('A table with this name already exists.');
      }
      throw err;
    }
  },

  async update(restaurantId: string, tableId: string, data: UpdateTableInput) {
    try {
      return await prisma.$transaction(async (tx) => {
        if (data.isOwnerTable) {
          await tx.table.updateMany({
            where: { restaurantId, isOwnerTable: true, id: { not: tableId } },
            data: { isOwnerTable: false },
          });
        }

        return tx.table.update({
          where: { id: tableId, restaurantId },
          data,
        });
      });
    } catch (err: unknown) {
      if (err instanceof Prisma.PrismaClientKnownRequestError) {
        if (err.code === 'P2025') throw Errors.notFound('Table not found');
        if (err.code === 'P2002') throw Errors.badRequest('A table with this name already exists.');
      }
      throw err;
    }
  },

  async delete(restaurantId: string, tableId: string) {
    try {
      await prisma.table.delete({
        where: { id: tableId, restaurantId },
      });
    } catch (err: unknown) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw Errors.notFound('Table not found');
      }
      // Depending on restrictions, we might want to prevent deletion if there are orders,
      // but right now orders only store tableNumber string so deletion is safe.
      throw err;
    }
  },
};
