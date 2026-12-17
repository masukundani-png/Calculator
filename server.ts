import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  addWorkspaceItem,
  clearHistory,
  createSavedExpression,
  createWorkspace,
  deleteHistoryItem,
  deleteSavedExpression,
  deleteWorkspace,
  deleteWorkspaceItem,
  getOrCreateUser,
  getPreferences,
  insertHistory,
  listHistory,
  listSavedExpressions,
  listWorkspacesWithItems,
  upsertPreferences,
} from './src/db/queries.ts';
import {
  compileRealFunction,
  evaluateExpression,
  expressionToLatex,
  MathEngineError,
  MAX_EXPR_LENGTH,
} from './src/math/decimalEngine.ts';
import { runAlgebraOperation, solveLinearSystem } from './src/math/algebra.ts';
import { computeDerivative, computeIntegral, computeLimit } from './src/math/calculus.ts';
import {
  computeDescriptiveStats,
  evaluateDistribution,
  simpleLinearRegression,
  type DistributionName,
} from './src/math/statistics.ts';
import { getGeminiClient } from './src/lib/gemini.ts';
import type { AiSuggestedExpression, AngleMode, VerifiedToolStep } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;
const isProd = process.env['NODE_ENV'] === 'production';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '100kb' }));

// Simple sliding-window in-memory rate limiter
function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const bucket = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
    if (bucket.length >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    if (hits.size > 5000) hits.clear();
    bucket.push(now);
    hits.set(ip, bucket);
    next();
  };
}

const apiLimiter = createRateLimiter(120, 60_000);
const aiLimiter = createRateLimiter(20, 60_000);
app.use('/api', apiLimiter);

const angleModeSchema = z.enum(['DEG', 'RAD', 'GRAD']);
const uuidSchema = z.string().uuid();

// --- Deterministic Math API ---

const calculateSchema = z.object({
  expression: z.string().min(1).max(MAX_EXPR_LENGTH),
  angleMode: angleModeSchema.optional(),
  precision: z.number().int().min(2).max(20).optional(),
  notation: z.enum(['NORM', 'SCI', 'ENG']).optional(),
  ans: z.string().max(120).optional(),
  variables: z.record(z.string().max(40), z.string().max(120)).optional(),
});

app.post('/api/calculate', (req, res) => {
  const parsed = calculateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid calculation request.' });
    return;
  }
  try {
    const { expression, angleMode = 'DEG', precision = 10, notation = 'NORM', ans, variables } = parsed.data;
    const result = evaluateExpression(expression, { angleMode, precision, notation, ans, variables });
    res.json({
      expression,
      formatted: result.formatted,
      plain: result.plain,
      latex: result.latex,
      exactText: result.exactText,
      exactLatex: result.exactLatex,
      isComplex: result.isComplex,
      isExact: result.isExact,
      expressionLatex: expressionToLatex(expression),
    });
  } catch (err) {
    const msg = err instanceof MathEngineError ? err.message : 'Unable to evaluate expression.';
    res.status(400).json({ error: msg });
  }
});

const algebraSchema = z.object({
  operation: z.enum(['solve', 'simplify', 'expand', 'factor', 'substitute', 'system']).default('solve'),
  expression: z.string().max(400).optional(),
  variable: z.string().max(20).optional(),
  substituteValue: z.string().max(100).optional(),
  angleMode: angleModeSchema.optional(),
  precision: z.number().int().min(2).max(16).optional(),
  matrix: z.array(z.array(z.number().finite()).max(6)).max(6).optional(),
  rhs: z.array(z.number().finite()).max(6).optional(),
});

app.post('/api/algebra/solve', (req, res) => {
  const parsed = algebraSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid algebra request.' });
    return;
  }
  try {
    const d = parsed.data;
    if (d.operation === 'system') {
      if (!d.matrix || !d.rhs) {
        res.status(400).json({ error: 'Matrix and right-hand side are required.' });
        return;
      }
      res.json(solveLinearSystem(d.matrix, d.rhs, d.precision ?? 8));
      return;
    }
    if (!d.expression) {
      res.status(400).json({ error: 'Expression is required.' });
      return;
    }
    res.json(
      runAlgebraOperation({
        operation: d.operation,
        expression: d.expression,
        variable: d.variable,
        substituteValue: d.substituteValue,
        angleMode: d.angleMode ?? 'RAD',
        precision: d.precision ?? 8,
      }),
    );
  } catch (err) {
    const msg = err instanceof MathEngineError ? err.message : 'Unable to process algebra request.';
    res.status(400).json({ error: msg });
  }
});

const derivativeSchema = z.object({
  expression: z.string().min(1).max(300),
  variable: z.string().length(1).regex(/[a-zA-Z]/).default('x'),
  order: z.number().int().min(1).max(5).default(1),
  evaluateAt: z.number().finite().optional(),
  angleMode: angleModeSchema.optional(),
  precision: z.number().int().min(2).max(16).optional(),
});

app.post('/api/calculus/derivative', (req, res) => {
  const parsed = derivativeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid derivative request.' });
    return;
  }
  try {
    res.json(computeDerivative(parsed.data));
  } catch (err) {
    res.status(400).json({ error: err instanceof MathEngineError ? err.message : 'Derivative failed.' });
  }
});

const integralSchema = z.object({
  expression: z.string().min(1).max(300),
  lower: z.number().finite().optional(),
  upper: z.number().finite().optional(),
  angleMode: angleModeSchema.optional(),
  precision: z.number().int().min(2).max(16).optional(),
});

app.post('/api/calculus/integral', (req, res) => {
  const parsed = integralSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid integral request.' });
    return;
  }
  try {
    res.json(computeIntegral(parsed.data));
  } catch (err) {
    res.status(400).json({ error: err instanceof MathEngineError ? err.message : 'Integration failed.' });
  }
});

const statsSchema = z.object({
  mode: z.enum(['descriptive', 'distribution', 'regression']).default('descriptive'),
  values: z.array(z.number().finite()).max(5000).optional(),
  sample: z.boolean().optional(),
  percentileRank: z.number().min(0).max(100).optional(),
  distribution: z
    .enum(['normal', 'standard_normal', 'binomial', 'poisson', 'uniform', 'exponential', 't', 'chi_square', 'f'])
    .optional(),
  x: z.number().finite().optional(),
  params: z.record(z.string(), z.number().finite()).optional(),
  pairs: z.array(z.object({ x: z.number().finite(), y: z.number().finite() })).max(2000).optional(),
});

app.post('/api/statistics/analyse', (req, res) => {
  const parsed = statsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid statistics request.' });
    return;
  }
  try {
    const d = parsed.data;
    if (d.mode === 'descriptive') {
      if (!d.values || d.values.length === 0) {
        res.status(400).json({ error: 'Provide numeric values.' });
        return;
      }
      res.json(computeDescriptiveStats(d.values, d.sample ?? true, d.percentileRank ?? 90));
      return;
    }
    if (d.mode === 'distribution') {
      res.json(
        evaluateDistribution((d.distribution ?? 'normal') as DistributionName, d.x ?? 0, d.params ?? {}),
      );
      return;
    }
    if (!d.pairs || d.pairs.length < 2) {
      res.status(400).json({ error: 'Provide at least 2 (x, y) pairs.' });
      return;
    }
    res.json(simpleLinearRegression(d.pairs));
  } catch (err) {
    res.status(400).json({ error: err instanceof MathEngineError ? err.message : 'Statistics analysis failed.' });
  }
});

const graphPlotSchema = z.object({
  expression: z.string().min(1).max(300),
  xMin: z.number().finite().default(-10),
  xMax: z.number().finite().default(10),
  samples: z.number().int().min(20).max(1000).default(200),
  angleMode: angleModeSchema.optional(),
});

app.post('/api/graph/plot', (req, res) => {
  const parsed = graphPlotSchema.safeParse(req.body);
  if (!parsed.success || parsed.data.xMax <= parsed.data.xMin) {
    res.status(400).json({ error: 'Invalid graph plot parameters.' });
    return;
  }
  try {
    const { expression, xMin, xMax, samples, angleMode = 'RAD' } = parsed.data;
    const f = compileRealFunction(expression, angleMode);
    const dx = (xMax - xMin) / (samples - 1);
    const points = Array.from({ length: samples }, (_, i) => {
      const x = xMin + i * dx;
      const y = f(x);
      return { x, y: Number.isFinite(y) ? y : null };
    });
    res.json({ expression, points });
  } catch (err) {
    res.status(400).json({ error: err instanceof MathEngineError ? err.message : 'Unable to plot expression.' });
  }
});

// --- Grounded AI Mathematics Assistant ---

const aiExplainSchema = z.object({
  message: z.string().min(1).max(2000),
  angleMode: angleModeSchema.optional(),
  precision: z.number().int().min(2).max(16).optional(),
  includeContext: z.boolean().default(false),
  context: z
    .object({
      module: z.string().max(40).optional(),
      expression: z.string().max(400).optional(),
      result: z.string().max(300).optional(),
      details: z.string().max(800).optional(),
    })
    .optional(),
  conversation: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(2000),
      }),
    )
    .max(10)
    .default([]),
});

const AI_SYSTEM_INSTRUCTION = `You are the integrated Mathematics Assistant inside NEXUS Scientific Pro.

Strict accuracy and safety rules:
1. You MUST call the provided deterministic math tools for ALL arithmetic, algebraic solving, differentiation, integration, limits, and statistical numbers. Never invent or mentally compute numerical values when a tool applies.
2. Always report the exact outputs returned by the deterministic tools and explicitly distinguish exact/symbolic results from numerical approximations.
3. If a user's question is ambiguous (for example missing bounds, unclear angle units, or unspecified variable), ask a concise clarifying question rather than guessing.
4. Keep explanations clear, calm, and structured using short step-by-step lists (Step 1, Step 2, ...). Use inline LaTeX like $f'(x) = 9x^2 + 4x - 5$ and display LaTeX like $$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$ where helpful.
5. When converting a plain-language prompt into a formula or suggesting an expression to run or graph, call propose_expression so the application can validate it and present a confirmation button to the user.
6. Never execute arbitrary code or suggest bypassing validation.`;

const AI_TOOLS = [
  {
    type: 'function' as const,
    name: 'evaluate_expression',
    description: 'Evaluate a mathematical expression using the deterministic 50-digit Decimal engine.',
    parameters: {
      type: 'object',
      properties: {
        expression: { type: 'string', description: 'Math expression such as (25 * sin(45)) + log(100) or 0.1 + 0.2.' },
        angleMode: { type: 'string', enum: ['DEG', 'RAD', 'GRAD'] },
      },
      required: ['expression'],
    },
  },
  {
    type: 'function' as const,
    name: 'solve_algebra',
    description: 'Solve an equation, or simplify, expand, or factor an algebraic expression.',
    parameters: {
      type: 'object',
      properties: {
        operation: { type: 'string', enum: ['solve', 'simplify', 'expand', 'factor'] },
        expression: { type: 'string', description: 'Expression or equation such as x^2 - 5x + 6 = 0.' },
      },
      required: ['operation', 'expression'],
    },
  },
  {
    type: 'function' as const,
    name: 'differentiate_function',
    description: 'Compute the symbolic derivative (and optional point evaluation) of f(x).',
    parameters: {
      type: 'object',
      properties: {
        expression: { type: 'string', description: 'Function of x, e.g. 3*x^3 + 2*x^2 - 5*x + 7.' },
        order: { type: 'integer', description: 'Derivative order from 1 to 5.' },
        evaluateAt: { type: 'number', description: 'Optional x value to evaluate the derivative at.' },
      },
      required: ['expression'],
    },
  },
  {
    type: 'function' as const,
    name: 'integrate_function',
    description: 'Compute symbolic antiderivative (when available) and/or definite integral over [lower, upper].',
    parameters: {
      type: 'object',
      properties: {
        expression: { type: 'string' },
        lower: { type: 'number' },
        upper: { type: 'number' },
      },
      required: ['expression'],
    },
  },
  {
    type: 'function' as const,
    name: 'compute_limit',
    description: 'Numerically evaluate the left, right, and two-sided limit of f(x) as x approaches point.',
    parameters: {
      type: 'object',
      properties: {
        expression: { type: 'string' },
        point: { type: 'number' },
      },
      required: ['expression', 'point'],
    },
  },
  {
    type: 'function' as const,
    name: 'analyze_statistics',
    description: 'Compute descriptive statistics (mean, median, SD, quartiles, IQR, CV) for a numeric list.',
    parameters: {
      type: 'object',
      properties: {
        values: { type: 'array', items: { type: 'number' } },
        sample: { type: 'boolean', description: 'True for sample SD (n-1), false for population (n).' },
      },
      required: ['values'],
    },
  },
  {
    type: 'function' as const,
    name: 'propose_expression',
    description: 'Validate and propose an expression button so the user can confirm and insert or plot it.',
    parameters: {
      type: 'object',
      properties: {
        expression: { type: 'string' },
        label: { type: 'string', description: 'Short plain label, e.g. Insert into Calculator or Plot parabola.' },
        target: { type: 'string', enum: ['calculator', 'graphing', 'calculus', 'algebra'] },
      },
      required: ['expression', 'label', 'target'],
    },
  },
];

app.post('/api/ai/explain', aiLimiter, async (req, res) => {
  const parsed = aiExplainSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid assistant request.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AI assistant is not configured on this server. All calculator tools remain fully available.',
    });
    return;
  }

  const { message, angleMode = 'DEG', precision = 10, includeContext, context, conversation } = parsed.data;
  const toolSteps: VerifiedToolStep[] = [];
  const suggestions: AiSuggestedExpression[] = [];

  let userPrompt = message;
  if (includeContext && context && (context.expression || context.result || context.details)) {
    const lines = [`Active workspace: ${context.module ?? 'calculator'} (${angleMode}, precision ${precision})`];
    if (context.expression) lines.push(`Expression: ${context.expression}`);
    if (context.result) lines.push(`Result: ${context.result}`);
    if (context.details) lines.push(`Details: ${context.details}`);
    userPrompt = `[User-shared workspace context]\n${lines.join('\n')}\n\nUser request: ${message}`;
  } else {
    userPrompt = `[Settings: angleMode=${angleMode}, precision=${precision}]\n\n${message}`;
  }

  const executeTool = (name: string, rawArgs: Record<string, unknown>) => {
    try {
      if (name === 'evaluate_expression') {
        const expr = String(rawArgs['expression'] ?? '');
        const mode = (['DEG', 'RAD', 'GRAD'].includes(String(rawArgs['angleMode']))
          ? String(rawArgs['angleMode'])
          : angleMode) as AngleMode;
        const r = evaluateExpression(expr, { angleMode: mode, precision });
        const summary = r.exactText ? `${r.exactText} (decimal: ${r.formatted})` : r.formatted;
        toolSteps.push({ tool: 'Evaluate', input: `${expr} (${mode})`, output: summary, isSymbolic: r.isExact });
        return { formatted: r.formatted, exact: r.exactText ?? null, isComplex: r.isComplex, isExact: r.isExact, angleMode: mode };
      }
      if (name === 'solve_algebra') {
        const op = String(rawArgs['operation'] ?? 'solve') as 'solve' | 'simplify' | 'expand' | 'factor';
        const expr = String(rawArgs['expression'] ?? '');
        const r = runAlgebraOperation({ operation: op, expression: expr, angleMode, precision });
        toolSteps.push({ tool: `Algebra (${op})`, input: expr, output: r.output, isSymbolic: r.isSymbolic });
        return { output: r.output, isSymbolic: r.isSymbolic, classification: r.classification, steps: r.steps };
      }
      if (name === 'differentiate_function') {
        const expr = String(rawArgs['expression'] ?? '');
        const order = typeof rawArgs['order'] === 'number' ? rawArgs['order'] : 1;
        const evaluateAt = typeof rawArgs['evaluateAt'] === 'number' ? rawArgs['evaluateAt'] : undefined;
        const r = computeDerivative({ expression: expr, order, evaluateAt, angleMode: 'RAD', precision });
        const out = r.evaluatedAt ? `${r.symbolic}; at x=${r.evaluatedAt.x}: ${r.evaluatedAt.value}` : r.symbolic;
        toolSteps.push({ tool: `Derivative (order ${r.order})`, input: expr, output: out, isSymbolic: r.isSymbolic });
        return { symbolic: r.symbolic, isSymbolic: r.isSymbolic, evaluatedAt: r.evaluatedAt ?? null, steps: r.steps };
      }
      if (name === 'integrate_function') {
        const expr = String(rawArgs['expression'] ?? '');
        const lower = typeof rawArgs['lower'] === 'number' ? rawArgs['lower'] : undefined;
        const upper = typeof rawArgs['upper'] === 'number' ? rawArgs['upper'] : undefined;
        const r = computeIntegral({ expression: expr, lower, upper, angleMode: 'RAD', precision });
        const out = r.value !== undefined ? (r.exact ? `${r.exact} (≈ ${r.value})` : r.value) : r.antiderivative ?? '';
        toolSteps.push({
          tool: lower !== undefined && upper !== undefined ? `Integral [${lower}, ${upper}]` : 'Antiderivative',
          input: expr,
          output: out,
          isSymbolic: r.isSymbolic,
        });
        return { value: r.value ?? null, exact: r.exact ?? null, antiderivative: r.antiderivative ?? null, isSymbolic: r.isSymbolic };
      }
      if (name === 'compute_limit') {
        const expr = String(rawArgs['expression'] ?? '');
        const point = Number(rawArgs['point'] ?? 0);
        const r = computeLimit({ expression: expr, point, angleMode: 'RAD', precision });
        toolSteps.push({ tool: `Limit x→${point}`, input: expr, output: r.twoSided, isSymbolic: false });
        return { left: r.leftLimit, right: r.rightLimit, twoSided: r.twoSided, exists: r.exists };
      }
      if (name === 'analyze_statistics') {
        const vals = Array.isArray(rawArgs['values']) ? rawArgs['values'].map(Number).filter(Number.isFinite) : [];
        const sample = rawArgs['sample'] !== false;
        const s = computeDescriptiveStats(vals, sample);
        toolSteps.push({
          tool: 'Statistics',
          input: `n = ${s.count} (${sample ? 'sample' : 'population'})`,
          output: `mean = ${s.mean.toFixed(6)}, SD = ${s.stdDev.toFixed(6)}, median = ${s.median.toFixed(6)}`,
          isSymbolic: false,
        });
        return {
          count: s.count,
          mean: s.mean,
          median: s.median,
          modes: s.modes,
          stdDev: s.stdDev,
          variance: s.variance,
          q1: s.q1,
          q3: s.q3,
          iqr: s.iqr,
          min: s.min,
          max: s.max,
          cvPercent: s.cv,
        };
      }
      if (name === 'propose_expression') {
        const expr = String(rawArgs['expression'] ?? '').trim().slice(0, 300);
        const label = String(rawArgs['label'] ?? 'Insert expression').trim().slice(0, 60);
        const target = (['calculator', 'graphing', 'calculus', 'algebra'].includes(String(rawArgs['target']))
          ? String(rawArgs['target'])
          : 'calculator') as AiSuggestedExpression['target'];
        let valid = false;
        let preview: string | undefined;
        try {
          if (target === 'calculator') {
            const ev = evaluateExpression(expr, { angleMode, precision });
            valid = true;
            preview = ev.formatted;
          } else {
            compileRealFunction(expr.split('=')[0], angleMode);
            valid = true;
          }
        } catch {
          valid = false;
        }
        if (valid && expr) {
          suggestions.push({ expression: expr, label, valid, preview, target });
        }
        return { accepted: valid, expression: expr, preview: preview ?? null };
      }
      return { error: `Unknown tool: ${name}` };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Tool execution failed.' };
    }
  };

  try {
    type InputItem = Record<string, unknown>;
    const historyItems: InputItem[] = conversation.map((turn) =>
      turn.role === 'user'
        ? { type: 'user_input', content: [{ type: 'text', text: turn.content }] }
        : { type: 'model_output', content: [{ type: 'text', text: turn.content }] },
    );
    const turnInput: InputItem[] = [
      ...historyItems,
      { type: 'user_input', content: [{ type: 'text', text: userPrompt }] },
    ];

    let replyText = '';
    for (let round = 0; round < 4; round++) {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: turnInput as never,
        system_instruction: AI_SYSTEM_INSTRUCTION,
        tools: AI_TOOLS,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const steps = (interaction.steps ?? []) as Array<Record<string, unknown>>;
      const calls = steps.filter((s) => s['type'] === 'function_call');

      if (calls.length === 0) {
        replyText = interaction.output_text ?? '';
        break;
      }

      const resultSteps: InputItem[] = calls.map((call) => {
        const callName = String(call['name'] ?? '');
        const callId = String(call['id'] ?? '');
        const rawArgs = (call['arguments'] && typeof call['arguments'] === 'object'
          ? call['arguments']
          : {}) as Record<string, unknown>;
        const output = executeTool(callName, rawArgs);
        return {
          type: 'function_result',
          call_id: callId,
          name: callName,
          result: JSON.stringify(output),
        };
      });

      turnInput.push(...steps, ...resultSteps);
    }

    if (!replyText.trim()) {
      replyText = 'I could not generate a complete explanation for that prompt. Please rephrase or check the expression.';
    }

    res.json({ reply: replyText, toolSteps, suggestions });
  } catch (err: unknown) {
    console.error('AI assistant request failed:', err);
    const status = typeof err === 'object' && err !== null && 'status' in err ? Number((err as { status: unknown }).status) : 500;
    if (status === 429) {
      res.status(429).json({ error: 'AI rate limit or quota reached. You can check billing in Settings > Secrets or continue using the calculator offline.' });
      return;
    }
    if (status === 400 || status === 401 || status === 403) {
      res.status(502).json({ error: 'AI service rejected the request. Please verify the API key in Settings > Secrets.' });
      return;
    }
    res.status(502).json({ error: 'The AI assistant is temporarily unavailable. All calculator features continue to work normally.' });
  }
});

// --- Authenticated Persistence Endpoints ---

async function resolveUser(req: AuthRequest) {
  const uid = req.user!.uid;
  const email = req.user!.email ?? '';
  const name = typeof req.user!.name === 'string' ? req.user!.name : '';
  return getOrCreateUser(uid, email, name);
}

app.get('/api/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const rows = await listHistory(user.id, 150);
    res.json({ items: rows });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load history.' });
  }
});

const historyCreateSchema = z.object({
  expression: z.string().min(1).max(MAX_EXPR_LENGTH),
  result: z.string().min(1).max(400),
  calculationType: z.string().min(1).max(40).default('scientific'),
  precision: z.number().int().min(2).max(20).default(10),
  angleMode: angleModeSchema.default('DEG'),
});

app.post('/api/history', requireAuth, async (req: AuthRequest, res) => {
  const parsed = historyCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid history payload.' });
    return;
  }
  try {
    const user = await resolveUser(req);
    const item = await insertHistory({ userId: user.id, ...parsed.data });
    res.status(201).json({ item });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save history.' });
  }
});

app.delete('/api/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    await clearHistory(user.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to clear history.' });
  }
});

app.delete('/api/history/:id', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidSchema.safeParse(req.params['id']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid history ID.' });
    return;
  }
  try {
    const user = await resolveUser(req);
    const deleted = await deleteHistoryItem(user.id, idCheck.data);
    if (!deleted) {
      res.status(404).json({ error: 'History item not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete history item.' });
  }
});

app.get('/api/saved', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const items = await listSavedExpressions(user.id);
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load saved expressions.' });
  }
});

const savedCreateSchema = z.object({
  title: z.string().min(1).max(120),
  expression: z.string().min(1).max(MAX_EXPR_LENGTH),
  description: z.string().max(400).default(''),
  category: z.string().min(1).max(40).default('General'),
});

app.post('/api/saved', requireAuth, async (req: AuthRequest, res) => {
  const parsed = savedCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid saved expression payload.' });
    return;
  }
  try {
    const user = await resolveUser(req);
    const item = await createSavedExpression({ userId: user.id, ...parsed.data });
    res.status(201).json({ item });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save expression.' });
  }
});

app.delete('/api/saved/:id', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidSchema.safeParse(req.params['id']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid ID.' });
    return;
  }
  try {
    const user = await resolveUser(req);
    const ok = await deleteSavedExpression(user.id, idCheck.data);
    if (!ok) {
      res.status(404).json({ error: 'Saved expression not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete saved expression.' });
  }
});

app.get('/api/workspaces', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const items = await listWorkspacesWithItems(user.id);
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load workspaces.' });
  }
});

const workspaceCreateSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(400).default(''),
});

app.post('/api/workspaces', requireAuth, async (req: AuthRequest, res) => {
  const parsed = workspaceCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid workspace payload.' });
    return;
  }
  try {
    const user = await resolveUser(req);
    const item = await createWorkspace(user.id, parsed.data.name, parsed.data.description);
    res.status(201).json({ item });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create workspace.' });
  }
});

app.delete('/api/workspaces/:id', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidSchema.safeParse(req.params['id']);
  if (!idCheck.success) {
    res.status(400).json({ error: 'Invalid workspace ID.' });
    return;
  }
  try {
    const user = await resolveUser(req);
    const ok = await deleteWorkspace(user.id, idCheck.data);
    if (!ok) {
      res.status(404).json({ error: 'Workspace not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete workspace.' });
  }
});

const workspaceItemSchema = z.object({
  itemType: z.string().min(1).max(40),
  contentJson: z.record(z.string(), z.unknown()),
});

app.post('/api/workspaces/:id/items', requireAuth, async (req: AuthRequest, res) => {
  const idCheck = uuidSchema.safeParse(req.params['id']);
  const bodyCheck = workspaceItemSchema.safeParse(req.body);
  if (!idCheck.success || !bodyCheck.success) {
    res.status(400).json({ error: 'Invalid workspace item payload.' });
    return;
  }
  try {
    const user = await resolveUser(req);
    const item = await addWorkspaceItem(user.id, idCheck.data, bodyCheck.data.itemType, bodyCheck.data.contentJson);
    if (!item) {
      res.status(404).json({ error: 'Workspace not found.' });
      return;
    }
    res.status(201).json({ item });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to add workspace item.' });
  }
});

app.delete('/api/workspaces/:id/items/:itemId', requireAuth, async (req: AuthRequest, res) => {
  const wsId = uuidSchema.safeParse(req.params['id']);
  const itemId = uuidSchema.safeParse(req.params['itemId']);
  if (!wsId.success || !itemId.success) {
    res.status(400).json({ error: 'Invalid ID.' });
    return;
  }
  try {
    const user = await resolveUser(req);
    const ok = await deleteWorkspaceItem(user.id, wsId.data, itemId.data);
    if (!ok) {
      res.status(404).json({ error: 'Item not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to remove item.' });
  }
});

app.get('/api/preferences', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const prefs = await getPreferences(user.id);
    res.json({ preferences: prefs });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load preferences.' });
  }
});

const prefsSchema = z.object({
  theme: z.enum(['light', 'dark']),
  angleMode: angleModeSchema,
  decimalPrecision: z.number().int().min(2).max(20),
  scientificNotation: z.boolean(),
  aiEnabled: z.boolean(),
});

app.put('/api/preferences', requireAuth, async (req: AuthRequest, res) => {
  const parsed = prefsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid preferences payload.' });
    return;
  }
  try {
    const user = await resolveUser(req);
    const prefs = await upsertPreferences(user.id, parsed.data);
    res.json({ preferences: prefs });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save preferences.' });
  }
});

// Unknown API routes return clean JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NEXUS Scientific Pro listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
