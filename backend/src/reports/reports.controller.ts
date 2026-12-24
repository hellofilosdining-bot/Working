import { FastifyRequest, FastifyReply } from 'fastify';
import { prisma }         from '../common/utils/prisma.js';
import { Errors }         from '../common/errors/AppError.js';
import { generateReportBodySchema } from './reports.schema.js';
import { buildReport }    from './reports.analytics.js';
import { reportCache }    from './reports.cache.js';
import { callClaude }     from './reports.ai.js';
import type { FullReport } from './reports.types.js';
import {
  reportGenerationDuration,
  reportGenerationsTotal,
} from '../lib/metrics.js';

export const reportsController = {
  // POST /restaurants/:restaurantId/reports/generate
  async generate(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const body = generateReportBodySchema.parse(req.body);
    const { from, to, aiEnabled } = body;
    const performedBy = (req.user as { sub: string }).sub;

    // â”€â”€ Cache hit â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    const cached = await reportCache.get(restaurantId, from, to, aiEnabled);
    if (cached) {
      reportGenerationsTotal.inc({ source: 'cache', ai_enabled: String(aiEnabled) });
      return reply.send({ data: { ...cached, meta: { ...cached.meta, fromCache: true } } });
    }

    // â”€â”€ In-flight coalescing â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    // If another request on this instance is already generating the same report,
    // wait for it rather than running a duplicate expensive DB+AI pipeline.
    // Node.js single-thread: getInFlight + setInFlight below have no awaits
    // between them, making the check-and-set atomic within this process.
    const cacheKey = reportCache.key(restaurantId, from, to, aiEnabled);
    const inflight = reportCache.getInFlight(cacheKey);
    if (inflight) {
      reportGenerationsTotal.inc({ source: 'inflight_coalesce', ai_enabled: String(aiEnabled) });
      const report = await inflight;
      return reply.status(200).send({ data: { ...report, meta: { ...report.meta, fromCache: true } } });
    }

    // â”€â”€ Fetch restaurant metadata â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { name: true, currency: true },
    });
    if (!restaurant) throw Errors.notFound('Restaurant not found');

    // â”€â”€ Start generation (register in-flight before first await) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    const genTimer = reportGenerationDuration.startTimer({ ai_enabled: String(aiEnabled) });
    reportGenerationsTotal.inc({ source: 'generated', ai_enabled: String(aiEnabled) });

    const generationPromise = buildReport(
      restaurantId,
      from, to,
      performedBy,
      restaurant.name,
      restaurant.currency ?? 'INR',
      aiEnabled,
      callClaude,
    );
    reportCache.setInFlight(cacheKey, generationPromise);

    let report: FullReport;
    try {
      report = await generationPromise;
    } finally {
      reportCache.clearInFlight(cacheKey);
      genTimer();
    }

    // â”€â”€ Persist audit entry â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    await prisma.auditLog.create({
      data: {
        restaurantId,
        actionType:  'REPORT_GENERATED',
        entityType:  'report',
        entityId:    report.meta.reportId,
        operationId: report.meta.reportId,
        performedBy,
        metadata: {
          reportId: report.meta.reportId,
          from, to,
          aiEnabled,
          sections: 12,
          anomalyCount: report.sections.riskAnalytics.anomalies.length,
          healthScore:  report.sections.executiveSummary.operationalHealthScore,
        },
      },
    });

    // Only cache if AI either wasn't requested or was successfully delivered.
    // A failed AI call must not block future attempts with an incomplete entry.
    const aiDelivered = !aiEnabled || report.sections.aiAnalytics.enabled;
    if (aiDelivered) await reportCache.set(restaurantId, from, to, aiEnabled, report);

    reply.status(201).send({ data: report });
  },
};
