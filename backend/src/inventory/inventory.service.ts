import { Decimal } from '@prisma/client/runtime/library';
import { Prisma } from '@prisma/client';
import { prisma } from '../common/utils/prisma.js';
import { Errors } from '../common/errors/AppError.js';
import { writeLedger } from '../common/utils/ledger.js';
import { withSerializableRetry, SERIALIZABLE_TX_OPTIONS } from '../common/utils/withSerializableRetry.js';
import {
  AdjustInventoryInput,
  AuditActionType,
  CreateInventoryItemInput,
  ListLogsQuery,
  ListRawBatchesQuery,
  ProcessInventoryInput,
  PurchaseInventoryInput,
  UpdateInventoryItemInput,
  WastageAnalyticsQuery,
} from './inventory.schema.js';

function isPrismaUniqueViolation(err: unknown, fields?: string | readonly string[]): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== 'P2002') {
    return false;
  }
  if (!fields) return true;
  const expectedFields = typeof fields === 'string' ? [fields] : fields;
  const target = err.meta?.target;
  const targetFields = Array.isArray(target) ? target : typeof target === 'string' ? [target] : [];
  return expectedFields.every((field) =>
    targetFields.some((targetField) => typeof targetField === 'string' && targetField.includes(field)),
  );
}

// Ã¢â€â‚¬Ã¢â€â‚¬ helpers Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

function toDecimal(n: number): Decimal {
  return new Decimal(n.toString());
}

async function writeAudit(
  tx: Prisma.TransactionClient,
  params: {
    restaurantId: string;
    actionType:   AuditActionType;
    entityType:   string;
    entityId:     string;
    performedBy:  string;
    operationId:  string;
    metadata:     Prisma.InputJsonValue;
  },
) {
  return tx.auditLog.create({
    data: {
      restaurantId: params.restaurantId,
      actionType:   params.actionType,
      entityType:   params.entityType,
      entityId:     params.entityId,
      performedBy:  params.performedBy,
      operationId:  params.operationId,
      metadata:     params.metadata,
    },
  });
}

const DRIFT_THRESHOLD = new Decimal('0.0001');

// Ã¢â€â‚¬Ã¢â€â‚¬ Item CRUD Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

export const inventoryService = {
  async createItem(restaurantId: string, input: CreateInventoryItemInput) {
    const activeName = await prisma.inventoryItem.findFirst({
      where: { restaurantId, name: input.name, unit: input.unit, isActive: true },
      select: { id: true },
    });
    if (activeName) {
      throw Errors.conflict(`Item "${input.name}" with unit "${input.unit}" already exists`);
    }

    const existing = await prisma.inventoryItem.findUnique({
      where: { restaurantId_name_unit: { restaurantId, name: input.name, unit: input.unit } },
      select: { id: true, isActive: true, unit: true },
    });
    if (existing) {
      return prisma.inventoryItem.update({
        where: { id: existing.id },
        data: { isActive: true, requiresProcessing: input.requiresProcessing },
      });
    }

    try {
      return await prisma.$transaction(async (tx) => {
        const item = await tx.inventoryItem.create({
          data: { restaurantId, ...input },
        });

        // Pre-create the usable inventory row at zero so locks always find a row.
        await tx.netInventory.create({
          data: { restaurantId, itemId: item.id, quantityAvailable: new Decimal(0) },
        });

        return item;
      });
    } catch (err) {
      if (isPrismaUniqueViolation(err, ['restaurant_id', 'name', 'unit'])) {
        throw Errors.conflict(`Item "${input.name}" with unit "${input.unit}" already exists`);
      }
      throw err;
    }
  },

  async updateItem(restaurantId: string, itemId: string, input: UpdateInventoryItemInput) {
    const item = await prisma.inventoryItem.findFirst({
      where: { id: itemId, restaurantId, isActive: true },
      select: {
        id: true,
        name: true,
        unit: true,
        _count: {
          select: {
            rawBatches: true,
            processingLogsAsInput: true,
            wastageLogs: true,
            adjustments: true,
            recipes: true,
            dailyClosings: true,
            orderUsages: true,
          },
        },
      },
    });
    if (!item) throw Errors.notFound('Inventory item not found');

    if (input.unit && input.unit !== item.unit && Object.values(item._count).some((count) => count > 0)) {
      throw Errors.badRequest(
        'Unit cannot be changed after this item has been used. Create a new inventory item with the correct unit instead.',
      );
    }

    if (input.name) {
      const duplicate = await prisma.inventoryItem.findFirst({
        where: {
          restaurantId,
          name: input.name,
          unit: input.unit ?? item.unit,
          isActive: true,
          id: { not: itemId },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw Errors.conflict(
          `Item "${input.name}" with unit "${input.unit ?? item.unit}" already exists`,
        );
      }
    }

    try {
      return await prisma.inventoryItem.update({
        where: { id: itemId },
        data: input,
      });
    } catch (err) {
      if (isPrismaUniqueViolation(err, ['restaurant_id', 'name', 'unit'])) {
        throw Errors.conflict(
          `Item "${input.name ?? item.name}" with unit "${input.unit ?? item.unit}" already exists`,
        );
      }
      throw err;
    }
  },

  async deactivateItem(restaurantId: string, itemId: string) {
    const item = await prisma.inventoryItem.findFirst({
      where: { id: itemId, restaurantId, isActive: true },
      select: {
        id: true,
        _count: { select: { recipes: true } },
        netInventory: { select: { quantityAvailable: true } },
        rawBatches: {
          where: { quantityRemaining: { gt: new Decimal(0) } },
          select: { id: true },
          take: 1,
        },
      },
    });
    if (!item) throw Errors.notFound('Inventory item not found');
    if (item._count.recipes > 0) {
      throw Errors.badRequest('Remove this ingredient from its menu recipes before removing it from inventory');
    }
    if (
      item.netInventory.some((row) => !row.quantityAvailable.isZero()) ||
      item.rawBatches.length > 0
    ) {
      throw Errors.badRequest('Use or adjust the remaining stock before removing this item from inventory');
    }

    return prisma.inventoryItem.update({
      where: { id: itemId },
      data: { isActive: false },
    });
  },

  async listItems(restaurantId: string) {
    return prisma.inventoryItem.findMany({
      where: { restaurantId, isActive: true },
      orderBy: { name: 'asc' },
    });
  },

  // Ã¢â€â‚¬Ã¢â€â‚¬ Purchase Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
  // Creates a raw_inventory_batch with quantityRemaining = quantityPurchased.
  // Raw stock is NOT usable until processed Ã¢â‚¬â€ no touch to usable_inventory.

  async purchase(restaurantId: string, performedBy: string, input: PurchaseInventoryInput) {
    const item = await prisma.inventoryItem.findFirst({
      where: { id: input.itemId, restaurantId, isActive: true },
      select: { id: true, name: true, unit: true, requiresProcessing: true },
    });
    if (!item) throw Errors.notFound('Inventory item not found');

    const operationId  = input.idempotencyKey ?? crypto.randomUUID();
    const quantity     = toDecimal(input.quantity);
    const pricePerUnit = input.purchasePricePerUnit === undefined
      ? null
      : toDecimal(input.purchasePricePerUnit);
    const totalCost    = pricePerUnit
      ? quantity.mul(pricePerUnit).toDecimalPlaces(2)
      : new Decimal(0);
    const purchaseDate = input.purchaseDate ? new Date(input.purchaseDate) : new Date();

    try {
      return await withSerializableRetry(() =>
        prisma.$transaction(
          async (tx) => {
            // Idempotency check inside tx Ã¢â‚¬â€ atomic with the write
            if (input.idempotencyKey) {
              const existing = await tx.inventoryBatch.findUnique({
                where: { idempotencyKey: input.idempotencyKey },
              });
              if (existing) return { batch: existing };

              const existingDirectPurchase = await tx.auditLog.findFirst({
                where: {
                  restaurantId,
                  actionType: 'PURCHASE',
                  operationId: input.idempotencyKey,
                },
              });
              if (existingDirectPurchase) {
                const inventory = await tx.netInventory.findUnique({
                  where: { restaurantId_itemId: { restaurantId, itemId: input.itemId } },
                });
                if (!inventory) throw Errors.internal('Purchased inventory record not found');
                return { inventory };
              }
            }

            if (!item.requiresProcessing) {
              const inventory = await tx.netInventory.upsert({
                where: { restaurantId_itemId: { restaurantId, itemId: input.itemId } },
                create: {
                  restaurantId,
                  itemId: input.itemId,
                  quantityAvailable: quantity,
                },
                update: { quantityAvailable: { increment: quantity } },
              });

              await writeAudit(tx, {
                restaurantId,
                actionType: 'PURCHASE',
                entityType: 'usable_inventory',
                entityId: item.id,
                performedBy,
                operationId,
                metadata: {
                  itemId: item.id,
                  itemName: item.name,
                  unit: item.unit,
                  quantityPurchased: quantity.toNumber(),
                  quantityAvailable: inventory.quantityAvailable.toNumber(),
                  purchasePricePerUnit: pricePerUnit?.toNumber() ?? null,
                  totalCost: totalCost.toNumber(),
                  supplierName: input.supplierName ?? null,
                  purchaseDate: purchaseDate.toISOString(),
                },
              });

              if (pricePerUnit) {
                await writeLedger(tx, {
                  restaurantId,
                  type: 'INVENTORY_PURCHASE',
                  direction: 'OUT',
                  amount: totalCost,
                  description: `Purchase: ${item.name}${input.supplierName ? ` from ${input.supplierName}` : ''}`,
                  referenceId: operationId,
                  referenceType: 'usable_inventory_purchase',
                  performedBy,
                  metadata: {
                    itemId: item.id,
                    itemName: item.name,
                    unit: item.unit,
                    quantity: quantity.toNumber(),
                    purchasePricePerUnit: pricePerUnit.toNumber(),
                    supplierName: input.supplierName ?? null,
                    purchaseDate: purchaseDate.toISOString(),
                  },
                });
              }

              return { inventory };
            }

            const batch = await tx.inventoryBatch.create({
              data: {
                restaurantId,
                item:                 { connect: { id: input.itemId } },
                quantityPurchased:    quantity,
                quantityRemaining:    quantity,   // fully available on purchase
                purchasePricePerUnit: pricePerUnit,
                totalCost,
                supplierName:         input.supplierName,
                purchaseDate,
                ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
              },
            });

            await writeAudit(tx, {
              restaurantId,
              actionType: 'RAW_INVENTORY_ADDED',
              entityType: 'raw_inventory_batch',
              entityId:   batch.id,
              performedBy,
              operationId,
              metadata: {
                batchId:              batch.id,
                itemId:               item.id,
                itemName:             item.name,
                unit:                 item.unit,
                quantityPurchased:    quantity.toNumber(),
                quantityRemaining:    quantity.toNumber(),
                purchasePricePerUnit: pricePerUnit?.toNumber() ?? null,
                totalCost:            totalCost.toNumber(),
                supplierName:         input.supplierName ?? null,
                purchaseDate:         purchaseDate.toISOString(),
              },
            });

            if (pricePerUnit) {
              await writeLedger(tx, {
                restaurantId,
                type:          'INVENTORY_PURCHASE',
                direction:     'OUT',
                amount:        totalCost,
                description:   `Purchase: ${item.name}${input.supplierName ? ` from ${input.supplierName}` : ''}`,
                referenceId:   batch.id,
                referenceType: 'raw_inventory_batch',
                performedBy,
                metadata: {
                  itemId:               item.id,
                  itemName:             item.name,
                  unit:                 item.unit,
                  quantity:             quantity.toNumber(),
                  purchasePricePerUnit: pricePerUnit.toNumber(),
                  supplierName:         input.supplierName ?? null,
                  purchaseDate:         purchaseDate.toISOString(),
                },
              });
            }

            return { batch };
          },
          SERIALIZABLE_TX_OPTIONS,
        ),
      );
    } catch (err) {
      if (isPrismaUniqueViolation(err, 'idempotency_key')) {
        const existing = await prisma.inventoryBatch.findUnique({
          where: { idempotencyKey: input.idempotencyKey! },
        });
        if (!existing) throw Errors.internal('Idempotency conflict but original record not found');
        return { batch: existing };
      }
      throw err;
    }
  },

  // Ã¢â€â‚¬Ã¢â€â‚¬ Process (raw batch Ã¢â€ â€™ usable inventory) Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
  //
  // Concurrency safety:
  //   - on the specific raw batch prevents two concurrent process
  //     calls from both reading the same quantityRemaining and both approving.
  //   - on net_inventory prevents concurrent order/adjust races.
  //   - Serializable isolation + automatic retry handles phantom reads.

  async process(restaurantId: string, performedBy: string, input: ProcessInventoryInput) {
    const inputQty  = toDecimal(input.inputQty);
    const usableQty = toDecimal(input.usableQty);

    if (usableQty.greaterThan(inputQty)) {
      throw Errors.badRequest('usableQty must be Ã¢â€°Â¤ inputQty');
    }

    // Resolve the batch and its item before entering the transaction
    const batch = await prisma.inventoryBatch.findFirst({
      where: { id: input.rawBatchId, restaurantId },
      include: { item: { select: { id: true, name: true, unit: true } } },
    });
    if (!batch) throw Errors.notFound('Raw inventory batch not found');

    const item       = batch.item;
    const operationId = crypto.randomUUID();

    try {
      return await withSerializableRetry(() =>
        prisma.$transaction(
          async (tx) => {
            // Idempotency check inside tx Ã¢â‚¬â€ atomic with the write
            if (input.idempotencyKey) {
              const existing = await tx.processingLog.findUnique({
                where: { idempotencyKey: input.idempotencyKey },
              });
              if (existing) {
                const net = await tx.netInventory.findUnique({
                  where: { restaurantId_itemId: { restaurantId, itemId: existing.inputItemId } },
                });
                return { processingLog: existing, usableInventory: net };
              }
            }

            // Lock the raw batch row Ã¢â‚¬â€ prevents two concurrent process calls for the
            // same batch from both reading the same quantityRemaining and approving.
            await tx.$queryRaw`
              SELECT id FROM raw_inventory_batches
              WHERE id = ${input.rawBatchId}
              FOR UPDATE
            `;

            // Lock the usable inventory row Ã¢â‚¬â€ prevents concurrent order/adjust races.
            await tx.$queryRaw`
              SELECT id FROM net_inventory
              WHERE restaurant_id = ${restaurantId} AND item_id = ${item.id}
              FOR UPDATE
            `;

            // Re-read remaining after lock
            const lockedBatch = await tx.inventoryBatch.findUnique({
              where:  { id: input.rawBatchId },
              select: { quantityRemaining: true },
            });
            const remaining = lockedBatch?.quantityRemaining ?? new Decimal(0);

            if (inputQty.greaterThan(remaining)) {
              throw Errors.badRequest(
                `inputQty exceeds batch remaining. Available: ${remaining.toFixed(4)}, requested: ${inputQty.toFixed(4)}`,
              );
            }

            const wastageQty = inputQty.minus(usableQty);
            const yieldPct   = usableQty.div(inputQty).mul(100).toDecimalPlaces(2);

            const processingLog = await tx.processingLog.create({
              data: {
                restaurantId,
                inputItemId:     item.id,
                inputQuantity:   inputQty,
                outputQuantity:  usableQty,
                wastageQuantity: wastageQty,
                yieldPercentage: yieldPct,
                processedBy:     performedBy,
                ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
              },
            });

            // Deduct inputQty from the specific raw batch
            await tx.inventoryBatch.update({
              where: { id: input.rawBatchId },
              data:  { quantityRemaining: { decrement: inputQty } },
            });

            // Credit usableQty to the usable (net) inventory
            const netBefore = await tx.netInventory.findUnique({
              where:  { restaurantId_itemId: { restaurantId, itemId: item.id } },
              select: { quantityAvailable: true },
            });

            const net = await tx.netInventory.upsert({
              where:  { restaurantId_itemId: { restaurantId, itemId: item.id } },
              update: { quantityAvailable: { increment: usableQty } },
              create: { restaurantId, itemId: item.id, quantityAvailable: usableQty },
            });

            if (wastageQty.greaterThan(0)) {
              await tx.wastageLog.create({
                data: {
                  restaurantId,
                  itemId:      item.id,
                  quantity:    wastageQty,
                  reason:      input.actionType === 'spoilage' ? 'spoilage' : 'processing_loss',
                  referenceId: processingLog.id,
                },
              });
            }

            await writeAudit(tx, {
              restaurantId,
              actionType: input.actionType === 'spoilage' ? 'INVENTORY_SPOILAGE' : 'INVENTORY_PROCESSING',
              entityType: 'processing_log',
              entityId:   processingLog.id,
              performedBy,
              operationId,
              metadata: {
                rawBatchId:           input.rawBatchId,
                supplierName:         batch.supplierName ?? null,
                itemId:               item.id,
                itemName:             item.name,
                unit:                 item.unit,
                inputQty:             inputQty.toNumber(),
                usableQty:            usableQty.toNumber(),
                wastageQty:           wastageQty.toNumber(),
                yieldPercent:         yieldPct.toNumber(),
                reason:               input.actionType,
                processedBy:          performedBy,
                batchRemainingBefore: remaining.toNumber(),
                batchRemainingAfter:  remaining.minus(inputQty).toNumber(),
                usableInventoryBefore: (netBefore?.quantityAvailable ?? new Decimal(0)).toNumber(),
                usableInventoryAfter:  net.quantityAvailable.toNumber(),
              },
            });

            return { processingLog, usableInventory: net };
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30_000, maxWait: 10_000 },
        ),
      );
    } catch (err) {
      if (isPrismaUniqueViolation(err, 'idempotency_key')) {
        const existing = await prisma.processingLog.findUnique({
          where: { idempotencyKey: input.idempotencyKey! },
        });
        if (!existing) throw Errors.internal('Idempotency conflict but original record not found');
        const net = await prisma.netInventory.findUnique({
          where: { restaurantId_itemId: { restaurantId, itemId: existing.inputItemId } },
        });
        return { processingLog: existing, usableInventory: net };
      }
      throw err;
    }
  },

  // Ã¢â€â‚¬Ã¢â€â‚¬ Raw batch listing Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

  async listRawBatches(restaurantId: string, query: ListRawBatchesQuery) {
    return prisma.inventoryBatch.findMany({
      where: {
        restaurantId,
        ...(query.itemId ? { itemId: query.itemId } : {}),
        ...(!query.includeEmpty ? { quantityRemaining: { gt: new Decimal(0) } } : {}),
      },
      include: { item: { select: { name: true, unit: true } } },
      orderBy: [{ purchaseDate: 'asc' }, { createdAt: 'asc' }],  // FIFO order
    });
  },

  // Ã¢â€â‚¬Ã¢â€â‚¬ Usable inventory Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

  async listNet(restaurantId: string) {
    return prisma.netInventory.findMany({
      where:   { restaurantId },
      include: { item: { select: { name: true, unit: true, isActive: true } } },
      orderBy: { item: { name: 'asc' } },
    });
  },

  // Ã¢â€â‚¬Ã¢â€â‚¬ Adjustment Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

  async adjust(restaurantId: string, performedBy: string, input: AdjustInventoryInput) {
    const item = await prisma.inventoryItem.findFirst({
      where: { id: input.itemId, restaurantId, isActive: true },
      select: { id: true, name: true, unit: true },
    });
    if (!item) throw Errors.notFound('Inventory item not found');

    const delta       = toDecimal(input.adjustmentQuantity);
    const operationId = crypto.randomUUID();

    try {
      return await withSerializableRetry(() =>
        prisma.$transaction(
          async (tx) => {
            if (input.idempotencyKey) {
              const existing = await tx.inventoryAdjustment.findUnique({
                where: { idempotencyKey: input.idempotencyKey },
              });
              if (existing) {
                const net = await tx.netInventory.findUnique({
                  where: { restaurantId_itemId: { restaurantId, itemId: existing.itemId } },
                });
                return { adjustment: existing, netInventory: net };
              }
            }

            await tx.$queryRaw`
              SELECT id FROM net_inventory
              WHERE restaurant_id = ${restaurantId} AND item_id = ${item.id}
              FOR UPDATE
            `;

            const net = await tx.netInventory.findUnique({
              where: { restaurantId_itemId: { restaurantId, itemId: item.id } },
            });
            if (!net) throw Errors.notFound('Usable inventory record not found for this item');

            const newQty = net.quantityAvailable.add(delta);
            if (newQty.lessThan(0)) {
              throw Errors.badRequest(
                `Adjustment would result in negative stock. Current: ${net.quantityAvailable.toFixed(4)}, delta: ${delta.toFixed(4)}`,
              );
            }

            const updatedNet = await tx.netInventory.update({
              where: { id: net.id },
              data:  { quantityAvailable: newQty },
            });

            const adjustment = await tx.inventoryAdjustment.create({
              data: {
                restaurantId,
                itemId:             item.id,
                adjustmentQuantity: delta,
                reason:             input.reason,
                performedBy,
                ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
              },
            });

            if (delta.isNegative()) {
              await tx.wastageLog.create({
                data: {
                  restaurantId,
                  itemId:      item.id,
                  quantity:    delta.abs(),
                  reason:      input.reason === 'spoilage' ? 'spoilage' : 'manual',
                  referenceId: adjustment.id,
                },
              });
            }

            await writeAudit(tx, {
              restaurantId,
              actionType: 'ADJUSTMENT',
              entityType: 'inventory_adjustment',
              entityId:   adjustment.id,
              performedBy,
              operationId,
              metadata: {
                itemId:             item.id,
                itemName:           item.name,
                unit:               item.unit,
                adjustmentQuantity: delta.toNumber(),
                reason:             input.reason,
                usableInventoryBefore: net.quantityAvailable.toString(),
                usableInventoryAfter:  updatedNet.quantityAvailable.toString(),
              },
            });

            return { adjustment, netInventory: updatedNet };
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30_000, maxWait: 10_000 },
        ),
      );
    } catch (err) {
      if (isPrismaUniqueViolation(err, 'idempotency_key')) {
        const existing = await prisma.inventoryAdjustment.findUnique({
          where: { idempotencyKey: input.idempotencyKey! },
        });
        if (!existing) throw Errors.internal('Idempotency conflict but original record not found');
        const net = await prisma.netInventory.findUnique({
          where: { restaurantId_itemId: { restaurantId, itemId: existing.itemId } },
        });
        return { adjustment: existing, netInventory: net };
      }
      throw err;
    }
  },

  // Ã¢â€â‚¬Ã¢â€â‚¬ Inventory invariant check + drift detection Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
  //
  // Raw layer:
  //   actualRaw     = SUM(batch.quantityRemaining) per item
  //   expectedRaw   = totalPurchased - totalProcessedInput
  //
  // Usable layer:
  //   actualUsable  = net_inventory.quantityAvailable
  //   expectedUsable = totalProcessedOutput - totalOrderDeductions + totalAdjustments
  //
  // REPEATABLE READ: all reads see same snapshot, no writes needed here.

  async validateInventory(restaurantId: string, itemId: string) {
    return prisma.$transaction(
      async (tx) => {
        const [
          purchaseAgg,
          batchRemainingAgg,
          processedInputAgg,
          processedOutputAgg,
          adjustmentAgg,
          orderUsageAgg,
          netRow,
        ] = await Promise.all([
          tx.inventoryBatch.aggregate({
            where: { restaurantId, itemId },
            _sum:  { quantityPurchased: true },
          }),
          tx.inventoryBatch.aggregate({
            where: { restaurantId, itemId },
            _sum:  { quantityRemaining: true },
          }),
          tx.processingLog.aggregate({
            where: { restaurantId, inputItemId: itemId },
            _sum:  { inputQuantity: true },
          }),
          tx.processingLog.aggregate({
            where: { restaurantId, inputItemId: itemId },
            _sum:  { outputQuantity: true },
          }),
          tx.inventoryAdjustment.aggregate({
            where: { restaurantId, itemId },
            _sum:  { adjustmentQuantity: true },
          }),
          tx.orderInventoryUsage.aggregate({
            where: {
              restaurantId,
              inventoryItemId: itemId,
              order: { status: { not: 'cancelled' } },
            },
            _sum: { quantityUsed: true },
          }),
          tx.netInventory.findUnique({
            where:  { restaurantId_itemId: { restaurantId, itemId } },
            select: { quantityAvailable: true },
          }),
        ]);

        const totalPurchased   = new Decimal(purchaseAgg._sum.quantityPurchased?.toString()       ?? '0');
        const totalRawRemaining = new Decimal(batchRemainingAgg._sum.quantityRemaining?.toString() ?? '0');
        const totalInputUsed   = new Decimal(processedInputAgg._sum.inputQuantity?.toString()     ?? '0');
        const totalOutputAdded = new Decimal(processedOutputAgg._sum.outputQuantity?.toString()   ?? '0');
        const totalAdjusted    = new Decimal(adjustmentAgg._sum.adjustmentQuantity?.toString()    ?? '0');
        const totalDeducted    = new Decimal(orderUsageAgg._sum.quantityUsed?.toString()          ?? '0');

        const expectedRaw    = totalPurchased.minus(totalInputUsed);
        const expectedUsable = totalOutputAdded.minus(totalDeducted).add(totalAdjusted);

        const actualRaw    = totalRawRemaining;
        const actualUsable = netRow?.quantityAvailable ?? new Decimal(0);

        const rawDiff    = actualRaw.minus(expectedRaw);
        const usableDiff = actualUsable.minus(expectedUsable);

        return {
          itemId,
          raw: {
            expected:      expectedRaw.toNumber(),
            actual:        actualRaw.toNumber(),
            difference:    rawDiff.toNumber(),
            driftDetected: rawDiff.abs().greaterThan(DRIFT_THRESHOLD),
          },
          usable: {
            expected:      expectedUsable.toNumber(),
            actual:        actualUsable.toNumber(),
            difference:    usableDiff.toNumber(),
            driftDetected: usableDiff.abs().greaterThan(DRIFT_THRESHOLD),
          },
          components: {
            totalPurchased:    totalPurchased.toNumber(),
            totalInputUsed:    totalInputUsed.toNumber(),
            totalOutputAdded:  totalOutputAdded.toNumber(),
            totalDeducted:     totalDeducted.toNumber(),
            totalAdjusted:     totalAdjusted.toNumber(),
          },
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30_000, maxWait: 10_000 },
    );
  },

  // Ã¢â€â‚¬Ã¢â€â‚¬ Wastage analytics Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

  async wastageAnalytics(restaurantId: string, query: WastageAnalyticsQuery) {
    const { groupBy, startDate, endDate, itemId } = query;

    const where: Prisma.ProcessingLogWhereInput = {
      restaurantId,
      ...(itemId    ? { inputItemId: itemId }                      : {}),
      ...(startDate || endDate ? {
        createdAt: {
          ...(startDate ? { gte: new Date(startDate) } : {}),
          ...(endDate   ? { lte: new Date(endDate)   } : {}),
        },
      } : {}),
    };

    if (groupBy === 'staff') {
      const rows = await prisma.processingLog.groupBy({
        by:      ['processedBy'],
        where,
        _sum:    { wastageQuantity: true, inputQuantity: true, outputQuantity: true },
        _count:  { _all: true },
        _avg:    { yieldPercentage: true },
        orderBy: { _sum: { wastageQuantity: 'desc' } },
      });
      return {
        groupBy: 'staff' as const,
        data: rows.map((r) => ({
          processedBy:  r.processedBy,
          totalWastage: r._sum.wastageQuantity?.toNumber()  ?? 0,
          totalInput:   r._sum.inputQuantity?.toNumber()    ?? 0,
          totalUsable:  r._sum.outputQuantity?.toNumber()   ?? 0,
          avgYield:     r._avg.yieldPercentage?.toNumber()  ?? 0,
          runCount:     r._count._all,
        })),
      };
    }

    if (groupBy === 'supplier') {
      const rows = await prisma.processingLog.groupBy({
        by:      ['supplierName'],
        where,
        _sum:    { wastageQuantity: true, inputQuantity: true, outputQuantity: true },
        _count:  { _all: true },
        _avg:    { yieldPercentage: true },
        orderBy: { _sum: { wastageQuantity: 'desc' } },
      });
      return {
        groupBy: 'supplier' as const,
        data: rows.map((r) => ({
          supplierName: r.supplierName ?? 'Unknown',
          totalWastage: r._sum.wastageQuantity?.toNumber() ?? 0,
          totalInput:   r._sum.inputQuantity?.toNumber()   ?? 0,
          totalUsable:  r._sum.outputQuantity?.toNumber()  ?? 0,
          avgYield:     r._avg.yieldPercentage?.toNumber() ?? 0,
          runCount:     r._count._all,
        })),
      };
    }

    // groupBy === 'time' Ã¢â‚¬â€ daily aggregation via raw SQL for DATE truncation
    const conditions: Prisma.Sql[] = [
      Prisma.sql`restaurant_id = ${restaurantId}`,
    ];
    if (itemId)    conditions.push(Prisma.sql`input_item_id = ${itemId}`);
    if (startDate) conditions.push(Prisma.sql`created_at >= ${new Date(startDate)}`);
    if (endDate)   conditions.push(Prisma.sql`created_at <= ${new Date(endDate)}`);

    const whereClause = Prisma.join(conditions, ' AND ');

    const rows = await prisma.$queryRaw<Array<{
      date:          Date;
      total_wastage: Decimal;
      total_input:   Decimal;
      run_count:     bigint;
    }>>`
      SELECT
        DATE(created_at AT TIME ZONE 'UTC')   AS date,
        SUM(wastage_quantity)                  AS total_wastage,
        SUM(input_quantity)                    AS total_input,
        COUNT(*)                               AS run_count
      FROM processing_logs
      WHERE ${whereClause}
      GROUP BY DATE(created_at AT TIME ZONE 'UTC')
      ORDER BY date ASC
    `;

    return {
      groupBy: 'time' as const,
      data: rows.map((r) => ({
        date:         r.date.toISOString().split('T')[0],
        totalWastage: Number(r.total_wastage),
        totalInput:   Number(r.total_input),
        runCount:     Number(r.run_count),
      })),
    };
  },

  // Ã¢â€â‚¬Ã¢â€â‚¬ Logs Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

  async listLogs(restaurantId: string, query: ListLogsQuery) {
    const { type, itemId, limit, offset } = query;

    const itemFilter = itemId ? { itemId } : {};

    const [processingLogs, adjustments] = await Promise.all([
      (type === 'processing' || type === 'all')
        ? prisma.processingLog.findMany({
            where:   { restaurantId, inputItemId: itemId ?? undefined },
            include: {
              inputItem: { select: { name: true, unit: true } },
            },
            orderBy: { createdAt: 'desc' },
            take:    limit,
            skip:    offset,
          })
        : [],
      (type === 'adjustments' || type === 'all')
        ? prisma.inventoryAdjustment.findMany({
            where:   { restaurantId, ...itemFilter },
            include: { item: { select: { name: true, unit: true } } },
            orderBy: { createdAt: 'desc' },
            take:    limit,
            skip:    offset,
          })
        : [],
    ]);

    return {
      processingLogs,
      adjustments,
      paginationMode: 'per-table' as const,
      note: 'limit/offset apply independently per log type',
    };
  },
};
