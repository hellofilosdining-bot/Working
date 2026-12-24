import { prisma } from '../common/utils/prisma.js';
import { Errors } from '../common/errors/AppError.js';
import {
  createAuthUser,
  findAuthUserByEmail,
  generateTempPassword,
  updateAuthUserPassword,
} from '../common/utils/supabaseAdmin.js';
import { invalidateMembershipCache } from '../common/middleware/tenantGuard.js';
import { AddUserInput, UpdateUserRoleInput } from './users.schema.js';

export const usersService = {
  async syncMe(supabaseId: string, email: string, name: string) {
    return prisma.user.upsert({
      where:  { id: supabaseId },
      update: { email, name },
      create: { id: supabaseId, email, name },
    });
  },

  async addToRestaurant(restaurantId: string, input: AddUserInput) {
    // ── 1. Resolve userId ───────────────────────────────────────────────────
    let userId: string;
    let tempPassword: string | undefined;
    let isNewAccount = false;
    let updateExistingPassword = false;

    const dbUser = await prisma.user.findUnique({ where: { email: input.email } });

    if (dbUser) {
      userId = dbUser.id;
      await prisma.user.update({ where: { id: userId }, data: { name: input.name } });
      updateExistingPassword = !!input.password;
    } else {
      const initialPassword = input.password ?? generateTempPassword();
      if (!input.password) tempPassword = initialPassword;
      let authUser;
      try {
        authUser = await createAuthUser(input.email, initialPassword, input.name);
        isNewAccount = true;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('already') || msg.toLowerCase().includes('exists')) {
          const found = await findAuthUserByEmail(input.email);
          if (!found) throw Errors.conflict('This email already has an account. Have the user sign in at /login first.');
          authUser = found;
          tempPassword = undefined;
          updateExistingPassword = !!input.password;
        } else {
          throw err;
        }
      }
      userId = authUser.id;
      await prisma.user.upsert({
        where:  { id: userId },
        update: { email: input.email, name: input.name },
        create: { id: userId, email: input.email, name: input.name },
      });
    }

    // ── 2. Add to restaurant ────────────────────────────────────────────────
    const existing = await prisma.restaurantUser.findUnique({
      where: { restaurantId_userId: { restaurantId, userId } },
    });

    if (existing?.isActive) throw Errors.conflict('User is already a member of this restaurant');

    if (updateExistingPassword && input.password) {
      await updateAuthUserPassword(userId, input.password);
    }

    const membership = existing
      ? await prisma.restaurantUser.update({
          where: { id: existing.id },
          data: { role: input.role, isActive: true },
          include: { user: { select: { id: true, email: true, name: true } } },
        })
      : await prisma.restaurantUser.create({
          data: { restaurantId, userId, role: input.role },
          include: { user: { select: { id: true, email: true, name: true } } },
        });

    return {
      membership,
      tempPassword,
      isNewAccount,
      passwordUpdated: updateExistingPassword,
    };
  },

  async updatePassword(
    restaurantId: string,
    targetUserId: string,
    requesterId: string,
    password: string,
  ) {
    if (targetUserId === requesterId) {
      throw Errors.badRequest('Use your account settings to change your own password.');
    }

    const membership = await prisma.restaurantUser.findUnique({
      where: { restaurantId_userId: { restaurantId, userId: targetUserId } },
      select: { role: true, isActive: true },
    });
    if (!membership || !membership.isActive) {
      throw Errors.notFound('Active team member not found');
    }
    if (membership.role === 'owner') {
      throw Errors.forbidden('The owner password cannot be changed from team management.');
    }

    await updateAuthUserPassword(targetUserId, password);
  },

  async listForRestaurant(restaurantId: string) {
    return prisma.restaurantUser.findMany({
      where: { restaurantId, isActive: true },
      include: { user: { select: { id: true, email: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
  },

  async updateRole(restaurantId: string, targetUserId: string, input: UpdateUserRoleInput) {
    const membership = await prisma.restaurantUser.findUnique({
      where: { restaurantId_userId: { restaurantId, userId: targetUserId } },
    });
    if (!membership || !membership.isActive) {
      throw Errors.notFound('User is not a member of this restaurant');
    }
    if (membership.role === 'owner') {
      throw Errors.forbidden('Cannot change the role of the restaurant owner');
    }
    const result = await prisma.restaurantUser.update({
      where: { id: membership.id },
      data: { role: input.role },
    });
    invalidateMembershipCache(targetUserId, restaurantId);
    return result;
  },

  async removeFromRestaurant(restaurantId: string, targetUserId: string, requesterId: string) {
    if (targetUserId === requesterId) {
      throw Errors.badRequest('You cannot remove yourself');
    }
    const membership = await prisma.restaurantUser.findUnique({
      where: { restaurantId_userId: { restaurantId, userId: targetUserId } },
    });
    if (!membership || !membership.isActive) {
      throw Errors.notFound('User is not a member of this restaurant');
    }
    if (membership.role === 'owner') {
      throw Errors.forbidden('Cannot remove the restaurant owner');
    }
    const result = await prisma.restaurantUser.update({
      where: { id: membership.id },
      data: { isActive: false },
    });
    invalidateMembershipCache(targetUserId, restaurantId);
    return result;
  },
};
