import { FastifyRequest, FastifyReply } from 'fastify';
import { staffService } from './staff.service.js';
import {
  createStaffSchema,
  updateStaffSchema,
  listStaffQuerySchema,
  generateSalarySchema,
  addAdjustmentSchema,
  markPaidSchema,
  listSalaryQuerySchema,
} from './staff.schema.js';

export const staffController = {

  // POST /restaurants/:restaurantId/staff
  async createStaff(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const body = createStaffSchema.parse(req.body);
    const staff = await staffService.createStaff(restaurantId, body);
    reply.status(201).send({ data: staff });
  },

  // GET /restaurants/:restaurantId/staff
  async listStaff(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const query = listStaffQuerySchema.parse(req.query);
    const staff = await staffService.listStaff(restaurantId, query);
    reply.send({ data: staff });
  },

  // GET /restaurants/:restaurantId/staff/:staffId
  async getStaff(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, staffId } = req.params as { restaurantId: string; staffId: string };
    const staff = await staffService.getStaff(restaurantId, staffId);
    reply.send({ data: staff });
  },

  // PATCH /restaurants/:restaurantId/staff/:staffId
  async updateStaff(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, staffId } = req.params as { restaurantId: string; staffId: string };
    const body = updateStaffSchema.parse(req.body);
    const staff = await staffService.updateStaff(restaurantId, staffId, body);
    reply.send({ data: staff });
  },

  // PATCH /restaurants/:restaurantId/staff/:staffId/deactivate
  async deactivateStaff(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, staffId } = req.params as { restaurantId: string; staffId: string };
    const staff = await staffService.deactivateStaff(restaurantId, staffId);
    reply.send({ data: staff });
  },

  // POST /restaurants/:restaurantId/salary/generate
  async generateSalary(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const body = generateSalarySchema.parse(req.body);
    const result = await staffService.generateSalaryRecords(restaurantId, body);
    reply.status(201).send({ data: result });
  },

  // GET /restaurants/:restaurantId/salary
  async listSalary(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const query = listSalaryQuerySchema.parse(req.query);
    const result = await staffService.listSalaryRecords(restaurantId, query);
    reply.send({ data: result });
  },

  // GET /restaurants/:restaurantId/salary/:recordId
  async getSalary(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, recordId } = req.params as { restaurantId: string; recordId: string };
    const record = await staffService.getSalaryRecord(restaurantId, recordId);
    reply.send({ data: record });
  },

  // POST /restaurants/:restaurantId/salary/:recordId/adjustments
  async addAdjustment(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, recordId } = req.params as { restaurantId: string; recordId: string };
    const body = addAdjustmentSchema.parse(req.body);
    const record = await staffService.addAdjustment(restaurantId, recordId, body);
    reply.status(201).send({ data: record });
  },

  // DELETE /restaurants/:restaurantId/salary/:recordId/adjustments/:index
  async removeAdjustment(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, recordId, index } = req.params as {
      restaurantId: string; recordId: string; index: string;
    };
    const record = await staffService.removeAdjustment(restaurantId, recordId, parseInt(index, 10));
    reply.send({ data: record });
  },

  // PATCH /restaurants/:restaurantId/salary/:recordId/pay
  async markPaid(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, recordId } = req.params as { restaurantId: string; recordId: string };
    const body = markPaidSchema.parse(req.body);
    const record = await staffService.markPaid(restaurantId, recordId, req.user.sub, body);
    reply.send({ data: record });
  },
};
