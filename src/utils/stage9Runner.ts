import {
  ActiveClaimSession,
  Stage8EscalationOutput,
  Stage9NotificationOutput,
} from '../types/claim';
import { getSupabaseMailStatus } from '../services/supabaseMail';
import {
  generateClaimEmailOverview,
  buildNotificationEmailContent,
  isValidEmail,
  resolveNotificationRecipients,
  scanEmailForGuardrails,
} from './emailTemplate';
import { loadRecipientSettings } from './storage';

export const STAGE9_COUNTDOWN_SECONDS = 15;

export function createInitialStage9Data(): Stage9NotificationOutput {
  return {
    status: 'waiting_for_stage8',
    recipient: '',
    cc: null,
    route: '',
    subject: '',
    overview: '',
    plainBody: '',
    htmlBody: '',
    forbiddenHits: [],
    countdownRemaining: STAGE9_COUNTDOWN_SECONDS,
    messageId: null,
    provider: null,
    sentAt: null,
    error: null,
    draftedAt: null,
    editedByOfficer: false,
  };
}

export async function draftStage9Notification(params: {
  session: ActiveClaimSession;
  escOutput: Stage8EscalationOutput;
  useLiveGemini: boolean;
  onAudit: (actor: string, action: string, details: string) => void;
}): Promise<{
  stageStatus: 'done' | 'running' | 'needs_attention';
  data: Stage9NotificationOutput;
  durationMs: number;
  attentionReasons: string[];
}> {
  const { session, escOutput, useLiveGemini, onAudit } = params;
  const startedAt = Date.now();

  const overview = await generateClaimEmailOverview(session, useLiveGemini);
  const { subject, plainBody, htmlBody } = buildNotificationEmailContent({
    session,
    overview,
  });

  const settings = loadRecipientSettings();
  const resolved = resolveNotificationRecipients(escOutput, settings);
  const forbiddenHits = scanEmailForGuardrails(subject, plainBody);
  const draftedAt = new Date().toISOString();

  onAudit(
    'Stage 9: Automated Mail (Supabase)',
    'drafted',
    `Drafted summary email for ${resolved.routeLabel}${
      resolved.to ? ` (${resolved.to})` : ' (no recipient email configured)'
    }${resolved.cc ? ` | CC: ${resolved.cc}` : ''}`,
  );

  if (forbiddenHits.length > 0) {
    onAudit(
      'Stage 9: Guardrail Check',
      'blocked',
      `Blocked by Stage 7 forbidden-word check: ${forbiddenHits
        .map((h) => h.term)
        .join(', ')}`,
    );
    return {
      stageStatus: 'needs_attention',
      durationMs: Math.max(1, Date.now() - startedAt),
      attentionReasons: [
        `Blocked by guardrail: ${forbiddenHits.length} forbidden verdict term(s) detected in draft`,
      ],
      data: {
        status: 'blocked_by_guardrail',
        recipient: resolved.to,
        cc: resolved.cc,
        route: resolved.routeLabel,
        subject,
        overview,
        plainBody,
        htmlBody,
        forbiddenHits,
        countdownRemaining: STAGE9_COUNTDOWN_SECONDS,
        messageId: null,
        provider: null,
        sentAt: null,
        error:
          'Draft contains forbidden verdict language and was blocked. Edit the draft below to remove flagged terms before sending.',
        draftedAt,
        editedByOfficer: false,
      },
    };
  }

  const transport = await getSupabaseMailStatus();
  if (!transport.automatedMailReady) {
    const setupMsg =
      'Supabase Automated Mail is not configured. Set VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY (plus RESEND_API_KEY / send-claim-email Edge Function) to auto-dispatch.';
    onAudit('Stage 9: Automated Mail (Supabase)', 'setup needed', setupMsg);
    return {
      stageStatus: 'done',
      durationMs: Math.max(1, Date.now() - startedAt),
      attentionReasons: [],
      data: {
        status: 'supabase_not_configured',
        recipient: resolved.to,
        cc: resolved.cc,
        route: resolved.routeLabel,
        subject,
        overview,
        plainBody,
        htmlBody,
        forbiddenHits: [],
        countdownRemaining: STAGE9_COUNTDOWN_SECONDS,
        messageId: null,
        provider: null,
        sentAt: null,
        error: setupMsg,
        draftedAt,
        editedByOfficer: false,
      },
    };
  }

  let targetTo = resolved.to;
  if (!isValidEmail(targetTo) && session.isDemoRun && transport.demoRecipientEmail) {
    targetTo = transport.demoRecipientEmail;
  }

  if (!isValidEmail(targetTo)) {
    const errMsg =
      'No valid recipient email configured. Set a default recipient email in Recipients Settings to send automatically via Supabase.';
    onAudit('Stage 9: Automated Mail (Supabase)', 'failed', errMsg);
    return {
      stageStatus: 'needs_attention',
      durationMs: Math.max(1, Date.now() - startedAt),
      attentionReasons: ['Recipient email required in Settings'],
      data: {
        status: 'failed',
        recipient: targetTo,
        cc: resolved.cc,
        route: resolved.routeLabel,
        subject,
        overview,
        plainBody,
        htmlBody,
        forbiddenHits: [],
        countdownRemaining: STAGE9_COUNTDOWN_SECONDS,
        messageId: null,
        provider: null,
        sentAt: null,
        error: errMsg,
        draftedAt,
        editedByOfficer: false,
      },
    };
  }

  onAudit(
    'Stage 9: Automated Mail (Supabase)',
    'countdown started',
    `Auto-sending via Supabase to ${targetTo}${resolved.cc ? ` (CC: ${resolved.cc})` : ''} in ${STAGE9_COUNTDOWN_SECONDS}s`,
  );

  return {
    stageStatus: 'running',
    durationMs: Math.max(1, Date.now() - startedAt),
    attentionReasons: [],
    data: {
      status: 'countdown',
      recipient: targetTo,
      cc: resolved.cc,
      route: resolved.routeLabel,
      subject,
      overview,
      plainBody,
      htmlBody,
      forbiddenHits: [],
      countdownRemaining: STAGE9_COUNTDOWN_SECONDS,
      messageId: null,
      provider: null,
      sentAt: null,
      error: null,
      draftedAt,
      editedByOfficer: false,
    },
  };
}
