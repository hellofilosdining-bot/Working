/**
 * Lightweight distributed tracing wrapper.
 *
 * Activates only when OTEL_EXPORTER_OTLP_ENDPOINT is set AND the optional
 * @opentelemetry packages are installed. Otherwise all calls are synchronous
 * no-ops — the application runs identically without OTel packages present.
 *
 * To enable full tracing install:
 *   npm install @opentelemetry/sdk-node \
 *               @opentelemetry/exporter-trace-otlp-http \
 *               @opentelemetry/auto-instrumentations-node
 *
 * Then set:
 *   OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4318
 *   OTEL_SERVICE_NAME=restaurant-os
 *
 * The auto-instrumentation covers HTTP, Fastify, Prisma, and ioredis spans
 * automatically. Manual spans can be added via getTracer().startSpan().
 */

export interface Span {
  setAttribute(key: string, value: string | number | boolean): this;
  recordException(err: Error): void;
  end(): void;
}

export interface Tracer {
  startSpan(name: string, attributes?: Record<string, string | number | boolean>): Span;
}

const noopSpan: Span = {
  setAttribute() { return this; },
  recordException() {},
  end() {},
};

const noopTracer: Tracer = {
  startSpan() { return noopSpan; },
};

let _tracer: Tracer = noopTracer;
let _initialized = false;
let _sdkShutdown: (() => Promise<void>) | null = null;

export async function initTelemetry(serviceName: string): Promise<void> {
  if (_initialized) return;
  _initialized = true;

  const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
  if (!endpoint) {
    console.info('[telemetry] OTEL_EXPORTER_OTLP_ENDPOINT not set — tracing disabled (no-op)');
    return;
  }

  try {
    // Dynamic require allows the app to start even if OTel packages are absent.
    // TypeScript sees these as 'any' which is intentional for optional deps.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { NodeSDK } = require('@opentelemetry/sdk-node');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { OTLPTraceExporter } = require('@opentelemetry/exporter-trace-otlp-http');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Resource } = require('@opentelemetry/resources');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getNodeAutoInstrumentations } = require('@opentelemetry/auto-instrumentations-node');

    const sdk = new NodeSDK({
      resource: new Resource({
        'service.name': serviceName,
        'service.version': process.env.npm_package_version ?? '1.0.0',
      }),
      traceExporter: new OTLPTraceExporter({ url: `${endpoint}/v1/traces` }),
      instrumentations: [
        getNodeAutoInstrumentations({
          // fs instrumentation is extremely noisy — disable it
          '@opentelemetry/instrumentation-fs': { enabled: false },
        }),
      ],
    });

    await sdk.start();
    _sdkShutdown = () => sdk.shutdown();

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { trace } = require('@opentelemetry/api');
    const otelTracer = trace.getTracer(serviceName);

    _tracer = {
      startSpan(name: string, attributes?: Record<string, string | number | boolean>) {
        const span = otelTracer.startSpan(name);
        if (attributes) {
          for (const [k, v] of Object.entries(attributes)) span.setAttribute(k, v);
        }
        return {
          setAttribute(k: string, v: string | number | boolean) {
            span.setAttribute(k, v);
            return this;
          },
          recordException(e: Error) { span.recordException(e); },
          end() { span.end(); },
        };
      },
    };

    console.info(`[telemetry] OpenTelemetry tracing active → ${endpoint}`);
  } catch (err) {
    // OTel packages not installed — silently degrade to no-op
    console.warn(
      '[telemetry] OTel init skipped (install @opentelemetry/sdk-node to enable):',
      (err as Error).message,
    );
    _tracer = noopTracer;
  }
}

export async function shutdownTelemetry(): Promise<void> {
  if (_sdkShutdown) {
    await _sdkShutdown().catch(err =>
      console.error('[telemetry] SDK shutdown error:', err)
    );
  }
}

export function getTracer(): Tracer {
  return _tracer;
}
