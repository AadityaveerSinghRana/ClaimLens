import {
  getSupabaseConfig,
  logEmailNotificationToSupabase,
  updateEmailNotificationStatus,
} from '../lib/supabase';

export interface EmailTransportStatus {
  supabaseConfigured: boolean;
  serverResendConfigured: boolean;
  automatedMailReady: boolean;
  demoRecipientEmail: string | null;
}

export interface SendSupabaseMailResult {
  ok: boolean;
  messageId?: string | null;
  provider?: string | null;
  notificationId?: string | null;
  code?: string;
  error?: string;
}

export async function getSupabaseMailStatus(): Promise<EmailTransportStatus> {
  try {
    const res = await fetch('/api/email/status', { cache: 'no-store' });
    if (res.ok) {
      const json = (await res.json()) as {
        ok?: boolean;
        supabaseConfigured?: boolean;
        serverResendConfigured?: boolean;
        automatedMailReady?: boolean;
        demoRecipientEmail?: string | null;
      };
      if (json?.ok) {
        return {
          supabaseConfigured: Boolean(json.supabaseConfigured),
          serverResendConfigured: Boolean(json.serverResendConfigured),
          automatedMailReady: Boolean(json.automatedMailReady),
          demoRecipientEmail: json.demoRecipientEmail ?? null,
        };
      }
    }
  } catch {
    // Fallback to client Supabase detection below
  }

  const sb = await getSupabaseConfig();
  return {
    supabaseConfigured: sb.configured,
    serverResendConfigured: false,
    automatedMailReady: sb.configured,
    demoRecipientEmail: sb.configured ? 'delivered@resend.dev' : null,
  };
}

export async function sendAutomatedMailViaSupabase(params: {
  claimId: string;
  route: string;
  to: string;
  cc?: string | null;
  subject: string;
  textBody: string;
  htmlBody: string;
}): Promise<SendSupabaseMailResult> {
  // Record outbound attempt in Supabase public.email_notifications when configured
  const notificationId = await logEmailNotificationToSupabase({
    claimId: params.claimId,
    route: params.route,
    recipient: params.to,
    cc: params.cc,
    subject: params.subject,
    plainBody: params.textBody,
    htmlBody: params.htmlBody,
  });

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 20_000);

  try {
    const res = await fetch('/api/email/send-supabase', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        claimId: params.claimId,
        route: params.route,
        notificationId,
        to: params.to,
        cc: params.cc ?? undefined,
        subject: params.subject,
        textBody: params.textBody,
        htmlBody: params.htmlBody,
      }),
    });

    const raw = await res.text();
    let parsed: SendSupabaseMailResult = { ok: false };
    try {
      parsed = raw ? (JSON.parse(raw) as SendSupabaseMailResult) : { ok: false };
    } catch {
      const msg = `Server returned non-JSON response (HTTP ${res.status}).`;
      await updateEmailNotificationStatus({
        notificationId,
        status: 'failed',
        provider: 'supabase-edge-resend',
        errorMessage: msg,
      });
      return {
        ok: false,
        notificationId,
        code: `HTTP_${res.status}`,
        error: msg,
      };
    }

    if (!res.ok || !parsed.ok) {
      const msg = parsed.error || `Automated mail error (HTTP ${res.status}).`;
      await updateEmailNotificationStatus({
        notificationId,
        status: 'failed',
        provider: parsed.provider || 'supabase-edge-resend',
        errorMessage: msg,
      });
      return {
        ok: false,
        notificationId,
        code: parsed.code ?? `HTTP_${res.status}`,
        error: msg,
      };
    }

    await updateEmailNotificationStatus({
      notificationId,
      status: 'sent',
      provider: parsed.provider || 'supabase-edge-resend',
      messageId: parsed.messageId ?? null,
    });

    return {
      ok: true,
      notificationId,
      provider: parsed.provider || 'supabase-edge-resend',
      messageId: parsed.messageId ?? null,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const msg = isAbort
      ? 'Email request timed out after 20 seconds. Please retry.'
      : err instanceof Error
        ? err.message
        : 'Network error dispatching automated mail via Supabase.';
    await updateEmailNotificationStatus({
      notificationId,
      status: 'failed',
      provider: 'supabase-edge-resend',
      errorMessage: msg,
    });
    return {
      ok: false,
      notificationId,
      code: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
      error: msg,
    };
  } finally {
    window.clearTimeout(timer);
  }
}
