// Supabase Edge Function: send-claim-email
// Deploy with: supabase functions deploy send-claim-email
// Required secrets in Supabase Dashboard / CLI:
//   supabase secrets set RESEND_API_KEY=re_... MAIL_FROM_EMAIL="ClaimLens <notifications@yourdomain.com>"

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve: (handler: (req: Request) => Response | Promise<Response>) => void;
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const FORBIDDEN_VERDICT_PATTERNS: Array<{ term: string; regex: RegExp }> = [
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

function isValidEmail(email: string): boolean {
  if (!email || email.length > 254 || /[\r\n<>]/.test(email)) return false;
  return /^[^\s@,;<>]+@[^\s@.,;<>]+(?:\.[^\s@.,;<>]+)+$/.test(email.trim());
}

function normalizeEmails(input: unknown): string[] {
  if (Array.isArray(input)) {
    return input
      .filter((v): v is string => typeof v === 'string')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (typeof input === 'string') {
    return input
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function scanGuardrails(subject: string, plainBody: string): string[] {
  const sanitized = `${subject}\n${plainBody.replace(
    /No rule approves or rejects a claim\.?/gi,
    '',
  )}`;
  return FORBIDDEN_VERDICT_PATTERNS.filter((p) => p.regex.test(sanitized)).map(
    (p) => p.term,
  );
}

async function updateOutboxRow(params: {
  notificationId?: string;
  status: 'sent' | 'failed';
  provider: string;
  messageId?: string | null;
  errorMessage?: string | null;
}) {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey || !params.notificationId) return;

  try {
    await fetch(
      `${supabaseUrl.replace(/\/+$/, '')}/rest/v1/email_notifications?id=eq.${encodeURIComponent(
        params.notificationId,
      )}`,
      {
        method: 'PATCH',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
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
    // Best-effort status sync
  }
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed.' }, 405);
  }

  let payload: Record<string, unknown>;
  try {
    payload = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON request body.' }, 400);
  }

  const toList = normalizeEmails(payload.to);
  const ccList = normalizeEmails(payload.cc);
  const subject = typeof payload.subject === 'string' ? payload.subject.trim() : '';
  const textBody = typeof payload.textBody === 'string' ? payload.textBody : '';
  const htmlBody = typeof payload.htmlBody === 'string' ? payload.htmlBody : '';
  const notificationId =
    typeof payload.notificationId === 'string' ? payload.notificationId.trim() : undefined;

  if (toList.length === 0 || !toList.every(isValidEmail)) {
    return jsonResponse(
      { ok: false, code: 'INVALID_RECIPIENT', error: 'A valid recipient email address is required.' },
      400,
    );
  }
  if (ccList.length > 0 && !ccList.every(isValidEmail)) {
    return jsonResponse(
      { ok: false, code: 'INVALID_CC', error: 'Invalid CC email address.' },
      400,
    );
  }
  if (!subject || !textBody.trim() || !htmlBody.trim()) {
    return jsonResponse(
      { ok: false, code: 'INVALID_PAYLOAD', error: 'Subject, textBody, and htmlBody are required.' },
      400,
    );
  }
  if (subject.length > 500 || textBody.length > 150_000 || htmlBody.length > 300_000) {
    return jsonResponse(
      { ok: false, code: 'PAYLOAD_TOO_LARGE', error: 'Email payload exceeds size limits.' },
      400,
    );
  }

  const blockedTerms = scanGuardrails(subject, textBody);
  if (blockedTerms.length > 0) {
    return jsonResponse(
      {
        ok: false,
        code: 'GUARDRAIL_BLOCKED',
        error: `Blocked by Stage 7 guardrails (${blockedTerms.join(', ')}).`,
      },
      422,
    );
  }

  const resendApiKey = Deno.env.get('RESEND_API_KEY')?.trim();
  const fromEmail =
    Deno.env.get('MAIL_FROM_EMAIL')?.trim() ||
    'ClaimLens Notifications <onboarding@resend.dev>';

  if (!resendApiKey) {
    const errMsg =
      'RESEND_API_KEY is not configured in Supabase Edge Function secrets.';
    await updateOutboxRow({
      notificationId,
      status: 'failed',
      provider: 'supabase-edge-resend',
      errorMessage: errMsg,
    });
    return jsonResponse(
      {
        ok: false,
        code: 'EDGE_EMAIL_PROVIDER_NOT_CONFIGURED',
        error: errMsg,
      },
      422,
    );
  }

  try {
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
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
    });

    const resData = (await resendRes.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
      name?: string;
    };

    if (!resendRes.ok) {
      const errMsg =
        resData?.message || `Email provider error (HTTP ${resendRes.status})`;
      await updateOutboxRow({
        notificationId,
        status: 'failed',
        provider: 'supabase-edge-resend',
        errorMessage: errMsg,
      });
      return jsonResponse(
        {
          ok: false,
          code: 'EMAIL_PROVIDER_ERROR',
          error: errMsg,
        },
        resendRes.status >= 400 && resendRes.status < 500 ? 422 : 500,
      );
    }

    const messageId = resData.id ?? `sb-edge-${Date.now()}`;
    await updateOutboxRow({
      notificationId,
      status: 'sent',
      provider: 'supabase-edge-resend',
      messageId,
    });

    return jsonResponse({
      ok: true,
      delivered: true,
      provider: 'supabase-edge-resend',
      messageId,
      notificationId: notificationId ?? null,
    });
  } catch (err) {
    const errMsg =
      err instanceof Error ? err.message : 'Unexpected Edge Function error.';
    await updateOutboxRow({
      notificationId,
      status: 'failed',
      provider: 'supabase-edge-resend',
      errorMessage: errMsg,
    });
    return jsonResponse(
      { ok: false, code: 'EDGE_NETWORK_ERROR', error: errMsg },
      500,
    );
  }
});
