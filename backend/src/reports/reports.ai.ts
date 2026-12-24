import { config } from '../config.js';
import type { AIAnalytics, AIReportPayload } from './reports.types.js';

const DISABLED: AIAnalytics = {
  enabled: false, model: 'none',
  executiveSentence: '', topOpportunity: '', topRisk: '',
  recommendations: [], rawResponseMs: 0,
};

const SYSTEM = `You are an expert restaurant business analyst. You receive a structured JSON summary of a restaurant's performance data. Return ONLY valid JSON matching the schema given — no markdown, no prose outside the JSON.

Rules:
1. Be specific — reference actual numbers from the input data
2. Every recommendation must be actionable and quantifiable where possible
3. Keep each text field under 120 words
4. Prioritise insights that save money or increase revenue`;

function buildPrompt(payload: AIReportPayload): string {
  return `Analyse this restaurant performance data and return JSON matching the schema exactly.

PERFORMANCE DATA:
${JSON.stringify(payload, null, 2)}

REQUIRED RESPONSE SCHEMA (return exactly this structure, no extra fields):
{
  "executiveSentence": "1-sentence overall assessment referencing key numbers",
  "topOpportunity": "single highest-impact growth opportunity with specific metric",
  "topRisk": "single most critical risk requiring immediate attention with specific metric",
  "recommendations": [
    {
      "category": "revenue|inventory|staffing|operations|risk|supplier",
      "priority": "high|medium|low",
      "title": "5-8 word title",
      "insight": "what the data shows — max 80 words, cite actual numbers",
      "action": "specific step to take — max 60 words",
      "estimatedImpact": "quantified impact if calculable, else null"
    }
  ]
}

Provide exactly 5 recommendations ordered by priority (high first). Recommendations must reference specific metrics from the data.`;
}

function parseAIResponse(text: string): {
  executiveSentence: string; topOpportunity: string; topRisk: string
  recommendations: AIAnalytics['recommendations']
} | null {
  const clean = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  try {
    return JSON.parse(clean);
  } catch {
    console.error('[reports.ai] JSON parse failed. Raw:', text.slice(0, 500));
    return null;
  }
}

// ── Claude (Anthropic) ────────────────────────────────────────────────────────

async function callAnthropic(payload: AIReportPayload): Promise<AIAnalytics> {
  const t0 = Date.now();
  let response: Response;
  try {
    response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.ANTHROPIC_API_KEY!,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 2500,
        system: SYSTEM,
        messages: [{ role: 'user', content: buildPrompt(payload) }],
      }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch (err) {
    console.error('[reports.ai] Anthropic fetch failed:', err);
    return { ...DISABLED };
  }

  if (!response.ok) {
    console.error('[reports.ai] Anthropic error:', response.status, await response.text());
    return { ...DISABLED };
  }

  const json = await response.json() as { model: string; content: { type: string; text: string }[] };
  const parsed = parseAIResponse(json.content?.[0]?.text ?? '');
  if (!parsed) return { ...DISABLED };

  return {
    enabled: true,
    model:   json.model ?? 'claude',
    executiveSentence: parsed.executiveSentence ?? '',
    topOpportunity:    parsed.topOpportunity    ?? '',
    topRisk:           parsed.topRisk           ?? '',
    recommendations:   Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
    rawResponseMs:     Date.now() - t0,
  };
}

// ── Gemini (Google) ───────────────────────────────────────────────────────────

async function callGemini(payload: AIReportPayload): Promise<AIAnalytics> {
  // Only gemini-2.5-flash has free-tier quota (5 RPM, 250K TPM)
  const MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-preview-05-20'];
  const t0 = Date.now();

  for (const model of MODELS) {
    // v1beta supports systemInstruction; v1 does not — embed system prompt in user message instead
    for (const apiVer of ['v1beta', 'v1']) {
      const url = `https://generativelanguage.googleapis.com/${apiVer}/models/${model}:generateContent`;

      const body = apiVer === 'v1beta'
        ? {
            systemInstruction: { parts: [{ text: SYSTEM }] },
            contents: [{ role: 'user', parts: [{ text: buildPrompt(payload) }] }],
            generationConfig: { maxOutputTokens: 8192, temperature: 0.3 },
          }
        : {
            // v1 doesn't have systemInstruction — prepend to user message
            contents: [{ role: 'user', parts: [{ text: `${SYSTEM}\n\n${buildPrompt(payload)}` }] }],
            generationConfig: { maxOutputTokens: 8192, temperature: 0.3 },
          };

      let response: Response;
      try {
        response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': config.GEMINI_API_KEY!,
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(60_000),
        });
      } catch (err) {
        console.error(`[reports.ai] Gemini ${model} (${apiVer}) fetch failed:`, err);
        continue;
      }

      if (response.status === 404 || response.status === 400) {
        // Model not available on this API version — try next
        const errBody = await response.text();
        console.warn(`[reports.ai] ${model} (${apiVer}) skipped: ${response.status}`, errBody.slice(0, 200));
        continue;
      }

      if (!response.ok) {
        const errBody = await response.text();
        console.error(`[reports.ai] Gemini ${model} (${apiVer}) error:`, response.status, errBody.slice(0, 400));
        continue;
      }

      const json = await response.json() as {
        candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]
        promptFeedback?: { blockReason?: string }
      };

      if (json.promptFeedback?.blockReason) {
        console.error('[reports.ai] Gemini blocked:', json.promptFeedback.blockReason);
        return { ...DISABLED };
      }

      const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      console.log(`[reports.ai] Gemini success: ${model} (${apiVer}), length: ${text.length}, finish: ${json.candidates?.[0]?.finishReason}`);

      const parsed = parseAIResponse(text);
      if (!parsed) return { ...DISABLED };

      return {
        enabled: true,
        model:   `${model} (${apiVer})`,
        executiveSentence: parsed.executiveSentence ?? '',
        topOpportunity:    parsed.topOpportunity    ?? '',
        topRisk:           parsed.topRisk           ?? '',
        recommendations:   Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
        rawResponseMs:     Date.now() - t0,
      };
    }
  }

  console.error('[reports.ai] All Gemini models exhausted — returning disabled');
  return { ...DISABLED };
}

// kept for the original single-model path signature — unused but satisfies TS
async function _callGeminiUnused(payload: AIReportPayload): Promise<AIAnalytics> {
  const model = 'gemini-2.0-flash-lite';
  const url   = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const t0    = Date.now();
  console.log('[reports.ai] calling Gemini model:', model);

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.GEMINI_API_KEY!,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: 'user', parts: [{ text: buildPrompt(payload) }] }],
        generationConfig: {
          maxOutputTokens: 2500,
          temperature:     0.3,
        },
      }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (err) {
    console.error('[reports.ai] Gemini fetch failed:', err);
    return { ...DISABLED };
  }

  if (!response.ok) {
    const errBody = await response.text();
    console.error('[reports.ai] Gemini HTTP error:', response.status, errBody);
    return { ...DISABLED };
  }

  const json = await response.json() as {
    candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]
    promptFeedback?: { blockReason?: string }
  };

  if (json.promptFeedback?.blockReason) {
    console.error('[reports.ai] Gemini blocked:', json.promptFeedback.blockReason);
    return { ...DISABLED };
  }

  const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  console.log('[reports.ai] Gemini response length:', text.length, 'finishReason:', json.candidates?.[0]?.finishReason);

  const parsed = parseAIResponse(text);
  if (!parsed) return { ...DISABLED };

  return {
    enabled: true,
    model:   model,
    executiveSentence: parsed.executiveSentence ?? '',
    topOpportunity:    parsed.topOpportunity    ?? '',
    topRisk:           parsed.topRisk           ?? '',
    recommendations:   Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
    rawResponseMs:     Date.now() - t0,
  };
}

// ── Startup log so you can confirm which provider is active ──────────────────

const _provider = config.GEMINI_API_KEY    ? 'Gemini'
                : config.ANTHROPIC_API_KEY ? 'Anthropic'
                : 'none (AI disabled)';
console.log(`[reports.ai] provider: ${_provider}`);

// ── Public entry point — picks whichever key is configured ───────────────────

export async function callClaude(payload: AIReportPayload): Promise<AIAnalytics> {
  if (config.GEMINI_API_KEY)    return callGemini(payload);
  if (config.ANTHROPIC_API_KEY) return callAnthropic(payload);
  return { ...DISABLED };
}
