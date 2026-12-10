import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_ID = 'gemini-4-hydrogen';
const FALLBACK_MODEL_ID = 'gemini-3.5-flash-lite';
const TRANSCRIBE_MODEL_ID = 'gemini-3.5-transcribe';
let primaryModelCooldownUntil = 0;

function getAiClient(apiVersion?: string): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(err: unknown): boolean {
  if (err instanceof SyntaxError) {
    return true;
  }
  const message = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    message.includes('429') ||
    message.includes('500') ||
    message.includes('502') ||
    message.includes('503') ||
    message.includes('504') ||
    message.includes('resource_exhausted') ||
    message.includes('unavailable') ||
    message.includes('internal') ||
    message.includes('high demand') ||
    message.includes('temporary') ||
    message.includes('timeout') ||
    message.includes('timed out') ||
    message.includes('empty response') ||
    message.includes('fetch failed') ||
    message.includes('econnreset') ||
    message.includes('unexpected token') ||
    message.includes('json')
  );
}

function parseModelJson(rawText: string): unknown {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    const firstBracket = cleaned.indexOf('[');
    const lastBracket = cleaned.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      return JSON.parse(cleaned.slice(firstBracket, lastBracket + 1));
    }
    throw new SyntaxError('Model returned malformed JSON output.');
  }
}

function formatApiErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      return parsed.error.message;
    }
  } catch {
    // Not a JSON error string
  }
  return raw || 'Unknown Gemini API error.';
}

interface AgentRequestBody {
  stageId?: string;
  systemInstruction?: string;
  userContent?: string;
  responseSchema?: Record<string, unknown>;
  timeoutMs?: number;
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Request timed out after ${ms}ms.`));
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use((req, res, next) => {
    const limit = req.path === '/api/audio/transcribe' ? '16mb' : '2mb';
    express.json({ limit })(req, res, next);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, model: MODEL_ID, fallbackModel: FALLBACK_MODEL_ID });
  });

  app.get('/api/supabase-config', (_req, res) => {
    const url =
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      process.env.SUPABASE_URL ||
      '';
    const anonKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      '';
    res.json({
      configured: Boolean(url && anonKey),
      url,
      anonKey,
    });
  });

  app.post('/api/agent/run', async (req, res) => {
    const startTime = Date.now();
    let stageId = 'unknown';
    try {
      const body = (req.body ?? {}) as AgentRequestBody;
      stageId = body.stageId || 'unknown';
      const {
        systemInstruction,
        userContent,
        responseSchema,
        timeoutMs,
      } = body;

      if (!body.stageId || !systemInstruction || !userContent || !responseSchema) {
        res.status(400).json({
          ok: false,
          error: 'Missing required fields: stageId, systemInstruction, userContent, responseSchema.',
        });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.status(500).json({
          ok: false,
          error: 'GEMINI_API_KEY is not configured in the server environment.',
        });
        return;
      }

      const totalBudgetMs = Math.min(
        Math.max(Number(timeoutMs) || 30000, 5000),
        45000,
      );
      const deadlineAt = startTime + totalBudgetMs - 1500;
      let lastError: unknown = null;

      const skipPrimary = Date.now() < primaryModelCooldownUntil;
      const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel }> = skipPrimary
        ? [
            { model: FALLBACK_MODEL_ID, thinkingLevel: ThinkingLevel.MINIMAL },
            { model: FALLBACK_MODEL_ID, thinkingLevel: ThinkingLevel.MINIMAL },
          ]
        : [
            { model: MODEL_ID, thinkingLevel: ThinkingLevel.LOW },
            { model: FALLBACK_MODEL_ID, thinkingLevel: ThinkingLevel.MINIMAL },
            { model: FALLBACK_MODEL_ID, thinkingLevel: ThinkingLevel.MINIMAL },
          ];

      for (let i = 0; i < attempts.length; i++) {
        const cfg = attempts[i];
        const remainingMs = deadlineAt - Date.now();
        if (remainingMs < 2000) break;

        // Reserve budget for fallback if primary stalls
        const attemptCap =
          i === 0 && attempts.length > 1 && cfg.model === MODEL_ID
            ? Math.min(6500, Math.max(3500, Math.floor(remainingMs * 0.4)))
            : remainingMs;

        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model: cfg.model,
              contents: userContent,
              config: {
                systemInstruction,
                responseMimeType: 'application/json',
                responseSchema: responseSchema as never,
                thinkingConfig: { thinkingLevel: cfg.thinkingLevel },
                seed: 42,
              },
            }),
            attemptCap,
          );

          const rawText = (response.text ?? '').trim();
          if (!rawText) {
            throw new Error('Model returned an empty response.');
          }

          const parsed = parseModelJson(rawText);
          res.json({
            ok: true,
            stageId,
            modelUsed: cfg.model,
            data: parsed,
            rawText,
            durationMs: Date.now() - startTime,
          });
          return;
        } catch (err) {
          lastError = err;
          const errMsg = formatApiErrorMessage(err).toLowerCase();
          if (
            cfg.model === MODEL_ID &&
            (errMsg.includes('high demand') ||
              errMsg.includes('503') ||
              errMsg.includes('unavailable') ||
              errMsg.includes('timed out'))
          ) {
            primaryModelCooldownUntil = Date.now() + 60_000;
          }
          if (i < attempts.length - 1 && isRetryableError(err)) {
            await sleep(250 * (i + 1));
            continue;
          }
          break;
        }
      }

      const message = formatApiErrorMessage(lastError);
      const isQuota =
        message.toLowerCase().includes('quota') ||
        message.toLowerCase().includes('resource_exhausted') ||
        message.includes('429');
      // Never return 502/503/504 from Express — front proxy intercepts them with HTML warmup page
      res.status(isQuota ? 429 : 500).json({
        ok: false,
        stageId,
        error: message,
        durationMs: Date.now() - startTime,
      });
    } catch (unexpectedErr) {
      if (!res.headersSent) {
        res.status(500).json({
          ok: false,
          stageId,
          error: formatApiErrorMessage(unexpectedErr),
          durationMs: Date.now() - startTime,
        });
      }
    }
  });

  app.post('/api/audio/transcribe', async (req, res) => {
    const startTime = Date.now();
    try {
      const body = (req.body ?? {}) as {
        audioBase64?: unknown;
        mimeType?: unknown;
      };
      const audioBase64 =
        typeof body.audioBase64 === 'string'
          ? body.audioBase64.replace(/^data:[^;]+;base64,/, '').trim()
          : '';
      const rawMime =
        typeof body.mimeType === 'string' ? body.mimeType : 'audio/webm';
      const cleanMime =
        rawMime.split(';')[0].trim().toLowerCase() || 'audio/webm';

      if (!audioBase64) {
        res.status(400).json({
          ok: false,
          error: 'No recorded audio payload received.',
        });
        return;
      }

      if (!cleanMime.startsWith('audio/')) {
        res.status(400).json({
          ok: false,
          error: 'Unsupported audio MIME type.',
        });
        return;
      }

      const ai = getAiClient();
      const transcribeAi = getAiClient('v1beta');
      if (!ai || !transcribeAi) {
        res.status(500).json({
          ok: false,
          error: 'GEMINI_API_KEY is not configured in the server environment.',
        });
        return;
      }

      const audioPart = {
        inlineData: {
          mimeType: cleanMime,
          data: audioBase64,
        },
      };
      const transcribePrompt =
        'Listen strictly to the audio. If there is clear human speech, transcribe only the exact spoken words verbatim in the language spoken. Do NOT invent, assume, or guess any sentence. If there is only silence, noise, or non-speech audio, return exactly __NO_SPEECH__.';

      const transcribeAttempts: Array<{ client: GoogleGenAI; model: string }> = [
        { client: transcribeAi, model: TRANSCRIBE_MODEL_ID },
        { client: ai, model: FALLBACK_MODEL_ID },
        { client: ai, model: MODEL_ID },
      ];
      let lastErr: unknown = null;

      for (let i = 0; i < transcribeAttempts.length; i++) {
        const { client, model } = transcribeAttempts[i];
        try {
          const response = await withTimeout(
            client.models.generateContent({
              model,
              contents: { parts: [audioPart, { text: transcribePrompt }] },
            }),
            25_000,
          );
          const rawTranscript = (response.text ?? '')
            .replace(/^["'`]+|["'`]+$/g, '')
            .trim();

          if (
            !rawTranscript ||
            /^__NO_SPEECH__$/i.test(rawTranscript) ||
            /^EMPTY$/i.test(rawTranscript)
          ) {
            res.json({
              ok: true,
              transcript: '',
              emptySpeech: true,
              modelUsed: model,
              durationMs: Date.now() - startTime,
            });
            return;
          }

          res.json({
            ok: true,
            transcript: rawTranscript,
            modelUsed: model,
            durationMs: Date.now() - startTime,
          });
          return;
        } catch (err) {
          lastErr = err;
          if (i < transcribeAttempts.length - 1) {
            await sleep(200);
            continue;
          }
        }
      }

      const message = formatApiErrorMessage(lastErr);
      const isQuota =
        message.toLowerCase().includes('quota') ||
        message.toLowerCase().includes('resource_exhausted') ||
        message.includes('429');
      // Never return 502/503/504 from Express — front proxy intercepts them with HTML warmup page
      res.status(isQuota ? 429 : 500).json({
        ok: false,
        error: message,
        durationMs: Date.now() - startTime,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: formatApiErrorMessage(err),
        durationMs: Date.now() - startTime,
      });
    }
  });

function isValidEmailAddress(email: string): boolean {
  if (!email || email.length > 254 || /[\r\n<>]/.test(email)) return false;
  return /^[^\s@,;<>]+@[^\s@.,;<>]+(?:\.[^\s@.,;<>]+)+$/.test(email.trim());
}

function normalizeEmailList(raw: unknown): string[] {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

function encodeRfc2047Utf8(text: string): string {
  const clean = text.replace(/[\r\n]+/g, ' ').trim();
  return `=?UTF-8?B?${Buffer.from(clean, 'utf8').toString('base64')}?=`;
}

function wrapBase64(b64: string): string {
  return b64.replace(/.{1,76}/g, '$&\r\n').trimEnd();
}

function toBase64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function buildUtf8MultipartMime(params: {
  to: string;
  cc?: string;
  subject: string;
  textBody: string;
  htmlBody: string;
}): string {
  const boundary = `claimlens_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const headers = [
    'MIME-Version: 1.0',
    `To: ${params.to}`,
    ...(params.cc ? [`Cc: ${params.cc}`] : []),
    `Subject: ${encodeRfc2047Utf8(params.subject)}`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];

  const textPart = [
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(Buffer.from(params.textBody, 'utf8').toString('base64')),
  ].join('\r\n');

  const htmlPart = [
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(Buffer.from(params.htmlBody, 'utf8').toString('base64')),
  ].join('\r\n');

  return `${headers.join('\r\n')}\r\n\r\n${textPart}\r\n\r\n${htmlPart}\r\n--${boundary}--\r\n`;
}

interface GmailSendRequestBody {
  to?: string;
  cc?: string;
  subject?: string;
  textBody?: string;
  htmlBody?: string;
}

  app.post('/api/gmail/send', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        ok: false,
        code: 'UNAUTHORIZED',
        error: 'Google sign-in is required before sending via Gmail.',
      });
      return;
    }

    const accessToken = authHeader.slice('Bearer '.length).trim();
    if (!accessToken || accessToken.length > 4096 || /\s/.test(accessToken)) {
      res.status(401).json({
        ok: false,
        code: 'UNAUTHORIZED',
        error: 'Invalid Google sign-in token format. Please sign in again.',
      });
      return;
    }

    const body = req.body as GmailSendRequestBody;
    const toList = normalizeEmailList(body?.to);
    const ccList = normalizeEmailList(body?.cc);

    if (toList.length === 0 || !toList.every(isValidEmailAddress)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_RECIPIENT',
        error: 'A valid recipient email address is required.',
      });
      return;
    }

    if (ccList.length > 0 && !ccList.every(isValidEmailAddress)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_CC',
        error: 'The Team Lead CC email address format is invalid.',
      });
      return;
    }

    const subject = typeof body?.subject === 'string' ? body.subject.trim() : '';
    const textBody = typeof body?.textBody === 'string' ? body.textBody : '';
    const htmlBody = typeof body?.htmlBody === 'string' ? body.htmlBody : '';

    if (!subject || !textBody.trim() || !htmlBody.trim()) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_PAYLOAD',
        error: 'Email subject, plain text body, and HTML body are required.',
      });
      return;
    }

    if (textBody.length > 150_000 || htmlBody.length > 300_000 || subject.length > 500) {
      res.status(400).json({
        ok: false,
        code: 'PAYLOAD_TOO_LARGE',
        error: 'Notification email exceeds maximum allowed size.',
      });
      return;
    }

    const mime = buildUtf8MultipartMime({
      to: toList.join(', '),
      cc: ccList.length > 0 ? ccList.join(', ') : undefined,
      subject,
      textBody,
      htmlBody,
    });
    const raw = toBase64Url(mime);

    try {
      const gmailRes = await withTimeout(
        fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ raw }),
        }),
        18_000,
      );

      const responseText = await gmailRes.text();
      let parsed: { id?: string; threadId?: string; error?: { code?: number; message?: string; status?: string } } = {};
      try {
        parsed = responseText ? (JSON.parse(responseText) as typeof parsed) : {};
      } catch {
        // Non-JSON upstream error
      }

      if (!gmailRes.ok) {
        const upstreamMsg = parsed?.error?.message || `Gmail API error (${gmailRes.status})`;
        if (gmailRes.status === 401) {
          res.status(401).json({
            ok: false,
            code: 'TOKEN_EXPIRED',
            error: 'Google sign-in expired. Please sign in with Google again and retry.',
          });
          return;
        }
        if (gmailRes.status === 403) {
          res.status(422).json({
            ok: false,
            code: 'PERMISSION_DENIED',
            error: `Gmail send permission unavailable: ${upstreamMsg}`,
          });
          return;
        }
        if (gmailRes.status === 429) {
          res.status(429).json({
            ok: false,
            code: 'QUOTA_EXCEEDED',
            error: 'Gmail sending quota limit reached. Please retry shortly.',
          });
          return;
        }
        const safeStatus =
          gmailRes.status >= 400 && gmailRes.status < 500 && gmailRes.status !== 403
            ? gmailRes.status
            : 500;
        res.status(safeStatus).json({
          ok: false,
          code: 'GMAIL_API_ERROR',
          error: upstreamMsg,
        });
        return;
      }

      res.json({
        ok: true,
        messageId: parsed.id ?? null,
        threadId: parsed.threadId ?? null,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Network error contacting Gmail API.';
      res.status(500).json({
        ok: false,
        code: 'GMAIL_NETWORK_ERROR',
        error: message,
      });
    }
  });

  function resolveServerSupabaseCreds() {
    const url = (
      process.env.SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      ''
    )
      .trim()
      .replace(/\/+$/, '');
    const anonKey = (
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      ''
    ).trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    return {
      url,
      anonKey,
      serviceRoleKey,
      bestKey: serviceRoleKey || anonKey,
    };
  }

  const SERVER_FORBIDDEN_VERDICT_PATTERNS: Array<{ term: string; regex: RegExp }> = [
    { term: 'valid claim', regex: /\bvalid claim\b/i },
    { term: 'invalid claim', regex: /\binvalid claim\b/i },
    { term: 'approve', regex: /\bapprove(?:d|s|ing)?\b/i },
    { term: 'reject', regex: /\breject(?:ed|s|ing)?\b/i },
    { term: 'accept', regex: /\baccept(?:ed|s|ing)?\b/i },
    { term: 'deny', regex: /\bden(?:y|ied|ies|ying)\b/i },
    { term: 'genuine', regex: /\bgenuine(?:ly)?\b/i },
    { term: 'fraudulent', regex: /\bfraud(?:ulent|ulently)?\b/i },
    { term: 'suspicious', regex: /\bsuspicious(?:ly)?\b/i },
    { term: 'eligible', regex: /\b(?:in)?eligible\b/i },
    { term: 'covered', regex: /\b(?:not )?covered\b/i },
    { term: 'payable', regex: /\b(?:not )?payable\b/i },
  ];

  function findServerGuardrailHits(subject: string, textBody: string): string[] {
    const sanitized = `${subject}\n${textBody.replace(
      /No rule approves or rejects a claim\.?/gi,
      '',
    )}`;
    return SERVER_FORBIDDEN_VERDICT_PATTERNS.filter((p) =>
      p.regex.test(sanitized),
    ).map((p) => p.term);
  }

  app.get('/api/email/status', (_req, res) => {
    const sb = resolveServerSupabaseCreds();
    const supabaseConfigured = Boolean(sb.url && sb.bestKey);
    const serverResendConfigured = Boolean(process.env.RESEND_API_KEY?.trim());
    const automatedMailReady = supabaseConfigured || serverResendConfigured;
    const configuredDemoTo = (process.env.DEMO_MAIL_TO || '').trim();
    const demoRecipientEmail = automatedMailReady
      ? isValidEmailAddress(configuredDemoTo)
        ? configuredDemoTo
        : 'delivered@resend.dev'
      : null;
    res.json({
      ok: true,
      supabaseConfigured,
      serverResendConfigured,
      automatedMailReady,
      demoRecipientEmail,
    });
  });

  interface SupabaseEmailSendRequestBody {
    claimId?: string;
    route?: string;
    notificationId?: string | null;
    to?: string;
    cc?: string | null;
    subject?: string;
    textBody?: string;
    htmlBody?: string;
  }

  async function syncSupabaseNotificationRow(params: {
    url: string;
    key: string;
    notificationId?: string | null;
    status: 'sent' | 'failed';
    provider: string;
    messageId?: string | null;
    errorMessage?: string | null;
  }) {
    if (!params.url || !params.key || !params.notificationId) return;
    try {
      await fetch(
        `${params.url}/rest/v1/email_notifications?id=eq.${encodeURIComponent(
          params.notificationId,
        )}`,
        {
          method: 'PATCH',
          headers: {
            apikey: params.key,
            Authorization: `Bearer ${params.key}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({
            status: params.status,
            provider: params.provider,
            message_id: params.messageId ?? null,
            error_message: params.errorMessage ?? null,
            sent_at: params.status === 'sent' ? new Date().toISOString() : null,
          }),
        },
      );
    } catch {
      // Best-effort Supabase status sync
    }
  }

  app.post('/api/email/send-supabase', async (req, res) => {
    const body = (req.body ?? {}) as SupabaseEmailSendRequestBody;
    const toList = normalizeEmailList(body.to);
    const ccList = normalizeEmailList(body.cc ?? '');

    if (toList.length === 0 || !toList.every(isValidEmailAddress)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_RECIPIENT',
        error: 'A valid recipient email address is required.',
      });
      return;
    }

    if (ccList.length > 0 && !ccList.every(isValidEmailAddress)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_CC',
        error: 'The Team Lead CC email address format is invalid.',
      });
      return;
    }

    const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
    const textBody = typeof body.textBody === 'string' ? body.textBody : '';
    const htmlBody = typeof body.htmlBody === 'string' ? body.htmlBody : '';
    const claimId = typeof body.claimId === 'string' ? body.claimId.trim() : '';
    const route = typeof body.route === 'string' ? body.route.trim() : '';
    const notificationId =
      typeof body.notificationId === 'string' && body.notificationId.trim()
        ? body.notificationId.trim()
        : null;

    if (!subject || !textBody.trim() || !htmlBody.trim()) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_PAYLOAD',
        error: 'Email subject, plain text body, and HTML body are required.',
      });
      return;
    }

    if (
      textBody.length > 150_000 ||
      htmlBody.length > 300_000 ||
      subject.length > 500
    ) {
      res.status(400).json({
        ok: false,
        code: 'PAYLOAD_TOO_LARGE',
        error: 'Notification email exceeds maximum allowed size.',
      });
      return;
    }

    const blockedTerms = findServerGuardrailHits(subject, textBody);
    if (blockedTerms.length > 0) {
      res.status(422).json({
        ok: false,
        code: 'GUARDRAIL_BLOCKED',
        error: `Blocked by Stage 7 forbidden-word guardrails: ${blockedTerms.join(', ')}`,
      });
      return;
    }

    const sb = resolveServerSupabaseCreds();
    const serverResendKey = process.env.RESEND_API_KEY?.trim() || '';
    const fromEmail =
      process.env.MAIL_FROM_EMAIL?.trim() ||
      'ClaimLens Notifications <onboarding@resend.dev>';

    let edgeFailureMessage: string | null = null;

    // 1. Primary path: Supabase Edge Function `send-claim-email`
    if (sb.url && sb.bestKey) {
      try {
        const edgeRes = await withTimeout(
          fetch(`${sb.url}/functions/v1/send-claim-email`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${sb.bestKey}`,
              apikey: sb.anonKey || sb.bestKey,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              claimId,
              route,
              notificationId,
              to: toList,
              cc: ccList.length > 0 ? ccList : undefined,
              subject,
              textBody,
              htmlBody,
            }),
          }),
          18_000,
        );

        const edgeText = await edgeRes.text();
        let edgeJson: {
          ok?: boolean;
          delivered?: boolean;
          messageId?: string;
          provider?: string;
          error?: string;
          code?: string;
        } = {};
        try {
          edgeJson = edgeText ? (JSON.parse(edgeText) as typeof edgeJson) : {};
        } catch {
          // Non-JSON Edge Function response
        }

        if (edgeRes.ok && edgeJson.ok) {
          const messageId = edgeJson.messageId ?? `sb-edge-${Date.now()}`;
          const provider = edgeJson.provider || 'supabase-edge-resend';
          await syncSupabaseNotificationRow({
            url: sb.url,
            key: sb.bestKey,
            notificationId,
            status: 'sent',
            provider,
            messageId,
          });
          res.json({
            ok: true,
            delivered: true,
            provider,
            messageId,
            notificationId,
          });
          return;
        }

        edgeFailureMessage =
          edgeJson.error ||
          `Supabase Edge Function send-claim-email returned HTTP ${edgeRes.status}`;
      } catch (err) {
        edgeFailureMessage =
          err instanceof Error
            ? err.message
            : 'Unable to reach Supabase Edge Function send-claim-email.';
      }
    }

    // 2. Fallback path: Server-side RESEND_API_KEY + Supabase outbox row update
    if (serverResendKey) {
      try {
        const resendRes = await withTimeout(
          fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${serverResendKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: fromEmail,
              to: toList,
              ...(ccList.length > 0 ? { cc: ccList } : {}),
              subject,
              text: textBody,
              html: htmlBody,
            }),
          }),
          18_000,
        );

        const resendText = await resendRes.text();
        let resendJson: { id?: string; message?: string } = {};
        try {
          resendJson = resendText
            ? (JSON.parse(resendText) as typeof resendJson)
            : {};
        } catch {
          // Non-JSON upstream error
        }

        if (resendRes.ok) {
          const messageId = resendJson.id ?? `sb-resend-${Date.now()}`;
          const provider = sb.url ? 'supabase-server-resend' : 'server-resend';
          if (sb.url && sb.bestKey) {
            await syncSupabaseNotificationRow({
              url: sb.url,
              key: sb.bestKey,
              notificationId,
              status: 'sent',
              provider,
              messageId,
            });
          }
          res.json({
            ok: true,
            delivered: true,
            provider,
            messageId,
            notificationId,
          });
          return;
        }

        const errMsg =
          resendJson.message || `Email provider error (HTTP ${resendRes.status})`;
        if (sb.url && sb.bestKey) {
          await syncSupabaseNotificationRow({
            url: sb.url,
            key: sb.bestKey,
            notificationId,
            status: 'failed',
            provider: 'supabase-server-resend',
            errorMessage: errMsg,
          });
        }
        res.status(422).json({
          ok: false,
          code: 'EMAIL_PROVIDER_ERROR',
          error: errMsg,
        });
        return;
      } catch (err) {
        const errMsg =
          err instanceof Error
            ? err.message
            : 'Network error calling email provider.';
        if (sb.url && sb.bestKey) {
          await syncSupabaseNotificationRow({
            url: sb.url,
            key: sb.bestKey,
            notificationId,
            status: 'failed',
            provider: 'supabase-server-resend',
            errorMessage: errMsg,
          });
        }
        res.status(500).json({
          ok: false,
          code: 'EMAIL_NETWORK_ERROR',
          error: errMsg,
        });
        return;
      }
    }

    // 3. Truthful failure when neither Supabase Edge Function nor RESEND_API_KEY could deliver
    const errMsg = !sb.url || !sb.bestKey
      ? 'Supabase is not configured. Add VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, and RESEND_API_KEY (or deploy Supabase Edge Function send-claim-email).'
      : edgeFailureMessage
        ? `Supabase automated mail could not deliver (${edgeFailureMessage}). Deploy supabase/functions/send-claim-email with RESEND_API_KEY, or set RESEND_API_KEY in .env.`
        : 'Deploy supabase/functions/send-claim-email with RESEND_API_KEY, or set RESEND_API_KEY in .env to deliver external emails.';

    if (sb.url && sb.bestKey) {
      await syncSupabaseNotificationRow({
        url: sb.url,
        key: sb.bestKey,
        notificationId,
        status: 'failed',
        provider: 'supabase-edge-resend',
        errorMessage: errMsg,
      });
    }

    res.status(422).json({
      ok: false,
      code: !sb.url || !sb.bestKey ? 'SUPABASE_NOT_CONFIGURED' : 'EMAIL_DELIVERY_NOT_CONFIGURED',
      error: errMsg,
    });
  });

  // Ensure unknown API routes and express JSON body-parse errors always return JSON, never HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'API endpoint not found.' });
  });

  app.use(
    (
      err: Error & { status?: number },
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (req.path.startsWith('/api')) {
        res.status(err.status || 400).json({
          ok: false,
          error: err.message || 'Invalid API request payload.',
        });
        return;
      }
      next(err);
    },
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // In Vite 8 middlewareMode with HMR disabled, /@vite/client still attempts
    // a WebSocket connection to port 24678 and throws an unhandled rejection.
    // Neutralize only transport.connect while preserving CSS/HMR helper exports.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const safeCode = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled */',
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(safeCode);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ClaimLens server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
