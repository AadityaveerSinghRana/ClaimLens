import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  ActiveClaimSession,
  ClaimPriority,
  ClaimQueueStatus,
  QueueRole,
  RecipientSettings,
  Stage2TriageOutput,
  Stage8EscalationOutput,
  SupabaseClaimRow,
} from '../types/claim';
import { createInitialReviewState } from '../utils/pipeline';
import { createInitialStage9Data } from '../utils/stage9Runner';

let cachedClient: SupabaseClient | null = null;
let configAttempted = false;
let cachedConfigState: { configured: boolean; url: string; anonKey: string } = {
  configured: false,
  url: '',
  anonKey: '',
};

export async function getSupabaseConfig(): Promise<{
  configured: boolean;
  url: string;
  anonKey: string;
}> {
  if (configAttempted) {
    return cachedConfigState;
  }

  configAttempted = true;
  try {
    const res = await fetch('/api/supabase-config');
    if (res.ok) {
      const raw = await res.text();
      if (raw.trim().startsWith('{')) {
        const json = JSON.parse(raw) as {
          configured: boolean;
          url: string;
          anonKey: string;
        };
        if (json.configured && json.url && json.anonKey) {
          cachedConfigState = json;
          return cachedConfigState;
        }
      }
    }
  } catch {
    // Fallback to Vite env vars if available
  }

  const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const envAnon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

  if (envUrl && envAnon) {
    cachedConfigState = { configured: true, url: envUrl, anonKey: envAnon };
  }
  return cachedConfigState;
}

export async function getSupabaseClient(): Promise<SupabaseClient | null> {
  if (cachedClient) return cachedClient;
  const cfg = await getSupabaseConfig();
  if (!cfg.configured || !cfg.url || !cfg.anonKey) {
    return null;
  }
  cachedClient = createClient(cfg.url, cfg.anonKey);
  return cachedClient;
}

export async function saveRecipientSettingsToSupabase(
  settings: RecipientSettings,
): Promise<boolean> {
  try {
    const client = await getSupabaseClient();
    if (!client) return false;
    const { error } = await client
      .from('claimlens_settings')
      .upsert(
        { id: 'notification_recipients', value: settings, updated_at: new Date().toISOString() },
        { onConflict: 'id' },
      );
    return !error;
  } catch {
    return false;
  }
}

export async function loadRecipientSettingsFromSupabase(): Promise<RecipientSettings | null> {
  try {
    const client = await getSupabaseClient();
    if (!client) return null;
    const { data, error } = await client
      .from('claimlens_settings')
      .select('value')
      .eq('id', 'notification_recipients')
      .maybeSingle();
    if (error || !data?.value) return null;
    return data.value as RecipientSettings;
  } catch {
    return null;
  }
}

export function deriveQueueRouting(
  stage8: Stage8EscalationOutput | null,
  stage2: Stage2TriageOutput | null,
): {
  escalationRoute: string;
  assignedRole: QueueRole;
  priority: ClaimPriority;
  deadlineHours: 4 | 24 | 48;
  reviewDeadlineIso: string;
} {
  const route = stage8?.final_route ?? 'Standard officer';
  const r1Sensitive =
    route === 'Empathy-trained specialist + Team Lead sign-off' ||
    stage2?.sensitivity_level === 'high';

  let assignedRole: QueueRole = 'Claim Officer';
  let priority: ClaimPriority = 'normal';
  let deadlineHours: 4 | 24 | 48 = 48;

  if (r1Sensitive) {
    // Sensitive = 4 hours
    assignedRole = 'Specialist';
    priority = 'high';
    deadlineHours = 4;
  } else if (route !== 'Standard officer') {
    // Senior / Legal / Manual = 24 hours
    assignedRole = route === 'Legal team consult' ? 'Specialist' : 'Team Lead';
    priority = 'high';
    deadlineHours = 24;
  } else {
    // Standard = 48 hours
    assignedRole = 'Claim Officer';
    priority = 'normal';
    deadlineHours = 48;
  }

  const reviewDeadlineIso = new Date(
    Date.now() + deadlineHours * 60 * 60 * 1000,
  ).toISOString();

  return {
    escalationRoute: route,
    assignedRole,
    priority,
    deadlineHours,
    reviewDeadlineIso,
  };
}

export async function saveCompletedClaimToSupabase(
  session: ActiveClaimSession,
): Promise<{
  row: SupabaseClaimRow | null;
  configured: boolean;
  error: string | null;
}> {
  const client = await getSupabaseClient();
  if (!client) {
    return {
      row: null,
      configured: false,
      error: 'Supabase environment variables not configured.',
    };
  }

  const routing = deriveQueueRouting(
    session.stages.stage8_escalation.data,
    session.stages.stage2_triage.data,
  );

  const { data, error } = await client
    .from('claims')
    .insert({
      claim_statement: session.statement,
      ai_outputs: session.stages,
      escalation_route: routing.escalationRoute,
      assigned_role: routing.assignedRole,
      status: 'awaiting_review',
      priority: routing.priority,
      review_deadline: routing.reviewDeadlineIso,
    })
    .select()
    .single();

  if (error) {
    return { row: null, configured: true, error: error.message };
  }

  return {
    row: data as SupabaseClaimRow,
    configured: true,
    error: null,
  };
}

export async function updateSupabaseClaimStatus(
  supabaseClaimId: string,
  status: ClaimQueueStatus,
): Promise<{ ok: boolean; error: string | null }> {
  const client = await getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured' };

  const { error } = await client
    .from('claims')
    .update({ status })
    .eq('id', supabaseClaimId);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true, error: null };
}

export async function fetchClaimsForRole(role: QueueRole): Promise<{
  rows: SupabaseClaimRow[];
  configured: boolean;
  error: string | null;
}> {
  const client = await getSupabaseClient();
  if (!client) {
    return { rows: [], configured: false, error: null };
  }

  const { data, error } = await client
    .from('claims')
    .select('*')
    .eq('assigned_role', role)
    .order('review_deadline', { ascending: true });

  if (error) {
    return { rows: [], configured: true, error: error.message };
  }

  return {
    rows: (data ?? []) as SupabaseClaimRow[],
    configured: true,
    error: null,
  };
}

export async function logEmailNotificationToSupabase(params: {
  claimId: string;
  route: string;
  recipient: string;
  cc?: string | null;
  subject: string;
  plainBody: string;
  htmlBody: string;
}): Promise<string | null> {
  try {
    const client = await getSupabaseClient();
    if (!client) return null;
    const { data, error } = await client
      .from('email_notifications')
      .insert({
        claim_id: params.claimId,
        route: params.route || 'Standard officer',
        recipient: params.recipient,
        cc: params.cc || null,
        subject: params.subject,
        plain_body: params.plainBody,
        html_body: params.htmlBody,
        status: 'queued',
      })
      .select('id')
      .single();
    if (error || !data?.id) return null;
    return String(data.id);
  } catch {
    return null;
  }
}

export async function updateEmailNotificationStatus(params: {
  notificationId: string | null;
  status: 'sent' | 'failed';
  provider: string;
  messageId?: string | null;
  errorMessage?: string | null;
}): Promise<void> {
  if (!params.notificationId) return;
  try {
    const client = await getSupabaseClient();
    if (!client) return;
    await client
      .from('email_notifications')
      .update({
        status: params.status,
        provider: params.provider,
        message_id: params.messageId ?? null,
        error_message: params.errorMessage ?? null,
        sent_at: params.status === 'sent' ? new Date().toISOString() : null,
      })
      .eq('id', params.notificationId);
  } catch {
    // Non-blocking audit sync
  }
}

export function hydrateSessionFromClaimRow(
  row: SupabaseClaimRow,
): ActiveClaimSession {
  const existingStages = row.ai_outputs;
  const stage9 = existingStages.stage9_notification ?? {
    id: 'stage9_notification' as const,
    title: 'Stage 9: Automated Mail (Supabase)',
    status: 'queued' as const,
    aiTask: 'Drafts the summary email for the assigned reviewer',
    humanCheck: 'Reviewer reads the email and opens the full report',
    decisionOwner: 'Claim Officer (the email decides nothing)',
    data: createInitialStage9Data(),
    rawJson: null,
    error: null,
    durationMs: null,
    attentionReasons: [],
  };

  return {
    claimId: `CLM-${row.id.slice(0, 8).toUpperCase()}`,
    supabaseClaimId: row.id,
    statement: row.claim_statement,
    startedAt: row.created_at,
    pipelineRunning: false,
    pipelineFinished: true,
    totalAiDurationMs: 0,
    stages: {
      ...existingStages,
      stage9_notification: stage9,
    },
    review: {
      ...createInitialReviewState(),
      reviewStartedAt: Date.now(),
      selectedActionIndices:
        existingStages?.stage6_next_actions?.data?.actions?.map((_, i) => i) ??
        [],
    },
  };
}
