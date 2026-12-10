import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  Edit3,
  ExternalLink,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  Settings,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  ActiveClaimSession,
  NotificationStatus,
  Stage9NotificationOutput,
} from '../../types/claim';
import {
  buildMailtoFallbackUrl,
  isValidEmail,
} from '../../utils/emailTemplate';
import { STAGE9_COUNTDOWN_SECONDS } from '../../utils/stage9Runner';

interface Stage9NotificationViewProps {
  data: Stage9NotificationOutput | null;
  session: ActiveClaimSession | null;
  supabaseReady: boolean;
  automatedMailReady: boolean;
  onCancelCountdown: () => void;
  onSendNow: () => void;
  onSaveEdits: (patch: {
    recipient: string;
    cc: string | null;
    subject: string;
    plainBody: string;
  }) => void;
  onOpenSettings: () => void;
}

function getStatusMeta(status: NotificationStatus): {
  label: string;
  toneClass: string;
} {
  switch (status) {
    case 'waiting_for_stage8':
      return {
        label: 'Waiting for Stage 8',
        toneClass: 'border-[#FFFFFF]/18 bg-[#1A1A1A] text-[#A3A3A3]',
      };
    case 'drafting':
      return {
        label: 'Drafting',
        toneClass: 'border-[#EDA97E]/50 bg-[#EDA97E]/12 text-[#EDA97E]',
      };
    case 'countdown':
      return {
        label: `Sending in ${STAGE9_COUNTDOWN_SECONDS}s`,
        toneClass: 'border-[#EDA97E]/60 bg-[#EDA97E]/16 text-[#EDA97E]',
      };
    case 'sending':
      return {
        label: 'Sending via Supabase...',
        toneClass: 'border-[#EDA97E]/60 bg-[#EDA97E]/16 text-[#EDA97E]',
      };
    case 'sent':
      return {
        label: 'Sent via Supabase',
        toneClass: 'border-[#8CC4A3]/55 bg-[#8CC4A3]/12 text-[#8CC4A3]',
      };
    case 'cancelled':
      return {
        label: 'Cancelled',
        toneClass: 'border-[#FFFFFF]/24 bg-[#1A1A1A] text-[#FFFFFF]',
      };
    case 'blocked_by_guardrail':
      return {
        label: 'Blocked by guardrail',
        toneClass: 'border-[#F07167]/60 bg-[#F07167]/12 text-[#F07167]',
      };
    case 'failed':
      return {
        label: 'Failed (retry)',
        toneClass: 'border-[#F07167]/60 bg-[#F07167]/12 text-[#F07167]',
      };
    case 'supabase_not_configured':
    case 'gmail_not_connected':
      return {
        label: 'Supabase mail setup needed',
        toneClass: 'border-[#EDA97E]/50 bg-[#EDA97E]/12 text-[#EDA97E]',
      };
  }
}

export const Stage9NotificationView: React.FC<Stage9NotificationViewProps> = ({
  data,
  session,
  supabaseReady,
  automatedMailReady,
  onCancelCountdown,
  onSendNow,
  onSaveEdits,
  onOpenSettings,
}) => {
  const status: NotificationStatus = data?.status ?? 'waiting_for_stage8';
  const [editing, setEditing] = useState(false);
  const [draftRecipient, setDraftRecipient] = useState(data?.recipient ?? '');
  const [draftCc, setDraftCc] = useState(data?.cc ?? '');
  const [draftSubject, setDraftSubject] = useState(data?.subject ?? '');
  const [draftBody, setDraftBody] = useState(data?.plainBody ?? '');
  const [previewExpanded, setPreviewExpanded] = useState(false);

  useEffect(() => {
    setDraftRecipient(data?.recipient ?? '');
    setDraftCc(data?.cc ?? '');
    setDraftSubject(data?.subject ?? '');
    setDraftBody(data?.plainBody ?? '');
  }, [
    session?.claimId,
    data?.recipient,
    data?.cc,
    data?.subject,
    data?.plainBody,
  ]);

  useEffect(() => {
    if (status === 'blocked_by_guardrail') {
      setEditing(true);
    }
  }, [status]);

  const statusMeta = getStatusMeta(status);
  const dynamicStatusLabel =
    status === 'countdown'
      ? `Sending in ${data?.countdownRemaining ?? STAGE9_COUNTDOWN_SECONDS}s`
      : statusMeta.label;

  const canSendNow =
    automatedMailReady &&
    isValidEmail(data?.recipient) &&
    status !== 'sent' &&
    status !== 'sending' &&
    status !== 'blocked_by_guardrail' &&
    status !== 'waiting_for_stage8' &&
    status !== 'drafting';

  const fallbackMailtoUrl =
    data?.subject && data?.plainBody && isValidEmail(data?.recipient)
      ? buildMailtoFallbackUrl({
          to: data.recipient,
          cc: data.cc,
          subject: data.subject,
          plainBody: data.plainBody,
        })
      : null;

  const handleOpenEdit = () => {
    if (status === 'countdown') {
      onCancelCountdown();
    }
    setEditing(true);
  };

  const handleSaveEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveEdits({
      recipient: draftRecipient.trim(),
      cc: draftCc.trim() ? draftCc.trim() : null,
      subject: draftSubject.trim(),
      plainBody: draftBody,
    });
    setEditing(false);
  };

  return (
    <div className="space-y-4 text-xs text-[#FFFFFF]">
      {/* Stage 9 Governance & Status Header */}
      <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Mail className="w-4 h-4 text-[#EDA97E] shrink-0" />
            <span className="font-serif text-sm font-semibold text-[#FFFFFF]">
              Supabase Automated Mail
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusMeta.toneClass}`}
            >
              {(status === 'drafting' || status === 'sending') && (
                <Loader2 className="w-3 h-3 animate-spin" />
              )}
              {status === 'countdown' && <Clock className="w-3 h-3" />}
              {status === 'sent' && <CheckCircle2 className="w-3 h-3" />}
              {(status === 'blocked_by_guardrail' || status === 'failed') && (
                <AlertTriangle className="w-3 h-3" />
              )}
              {dynamicStatusLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#FFFFFF]/18 bg-[#161614] px-3 h-7 text-[11px] font-medium text-[#FFFFFF] hover:bg-[#FFFFFF]/10 transition-colors"
          >
            <Settings className="w-3 h-3" />
            Recipient Settings
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2.5 border-t border-[#FFFFFF]/12 text-[11px]">
          <div className="rounded-lg bg-[#111111] border border-[#FFFFFF]/12 px-2.5 py-1.5">
            <span className="text-[#A3A3A3] block uppercase tracking-[0.14em] text-[10px]">
              Delivery transport
            </span>
            <span className="text-[#FFFFFF] flex items-center gap-1.5 mt-0.5">
              <Database className="w-3 h-3 text-[#8CC4A3]" />
              {supabaseReady
                ? 'Supabase Edge Function + Outbox'
                : automatedMailReady
                  ? 'Server Mail Relay'
                  : 'Setup required'}
            </span>
          </div>
          <div className="rounded-lg bg-[#111111] border border-[#FFFFFF]/12 px-2.5 py-1.5">
            <span className="text-[#A3A3A3] block uppercase tracking-[0.14em] text-[10px]">
              Human check
            </span>
            <span className="text-[#FFFFFF]">
              Reviewer reads email &amp; opens full report
            </span>
          </div>
          <div className="rounded-lg bg-[#111111] border border-[#FFFFFF]/12 px-2.5 py-1.5">
            <span className="text-[#A3A3A3] block uppercase tracking-[0.14em] text-[10px]">
              Decision owner
            </span>
            <span className="text-[#FFFFFF]">
              Claim Officer (the email decides nothing)
            </span>
          </div>
        </div>
      </div>

      {/* Waiting for Stage 8 */}
      {status === 'waiting_for_stage8' && (
        <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-4 text-[#A3A3A3] flex items-center gap-2.5">
          <Clock className="w-4 h-4 text-[#A3A3A3] shrink-0" />
          <span>
            Waiting for Stage 8 (Deterministic Escalation Engine) to finish selecting the human review route.
          </span>
        </div>
      )}

      {/* Drafting */}
      {status === 'drafting' && (
        <div className="rounded-xl border border-[#EDA97E]/50 bg-[#0B0B0B] p-4 text-[#FFFFFF] flex items-center gap-2.5">
          <Loader2 className="w-4 h-4 animate-spin text-[#EDA97E] shrink-0" />
          <span>
            Drafting neutral reviewer notification email and scanning with Stage 7 guardrails...
          </span>
        </div>
      )}

      {/* Live 15-second countdown */}
      {status === 'countdown' && data && (
        <div className="rounded-xl border border-[#EDA97E]/55 bg-[#0B0B0B] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-[#EDA97E]">
                Auto-sending via Supabase to {data.recipient} in {data.countdownRemaining}s
              </div>
              {data.cc && (
                <div className="text-[11px] text-[#A3A3A3] mt-0.5">
                  CC (Team Lead sign-off): {data.cc}
                </div>
              )}
              <p className="text-[11px] text-[#A3A3A3] mt-1">
                No popups required — dispatched automatically via Supabase after countdown. Never sent to claimants.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onCancelCountdown}
                className="inline-flex items-center gap-1 rounded-full border border-[#FFFFFF]/18 bg-[#161614] px-3 h-8 text-xs font-medium text-[#FFFFFF] hover:bg-[#FFFFFF]/10"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
              <button
                type="button"
                onClick={handleOpenEdit}
                className="inline-flex items-center gap-1 rounded-full border border-[#FFFFFF]/18 bg-[#161614] px-3 h-8 text-xs font-medium text-[#FFFFFF] hover:bg-[#FFFFFF]/10"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit
              </button>
              <button
                type="button"
                onClick={onSendNow}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFFFF] text-[#080808] px-3.5 h-8 text-xs font-semibold hover:bg-[#FFFFFF]/90"
              >
                <Send className="w-3.5 h-3.5" />
                Send now
              </button>
            </div>
          </div>

          <div className="h-1.5 w-full rounded-full bg-[#FFFFFF]/14 overflow-hidden">
            <div
              className="h-full bg-[#EDA97E] transition-all duration-700"
              style={{
                width: `${Math.max(0, Math.min(100, (data.countdownRemaining / STAGE9_COUNTDOWN_SECONDS) * 100))}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Sending in progress */}
      {status === 'sending' && data && (
        <div className="rounded-xl border border-[#EDA97E]/50 bg-[#0B0B0B] p-4 flex items-center gap-2.5 text-[#FFFFFF]">
          <Loader2 className="w-4 h-4 animate-spin text-[#EDA97E] shrink-0" />
          <span>
            Dispatching UTF-8 summary email via Supabase to {data.recipient}...
          </span>
        </div>
      )}

      {/* Sent */}
      {status === 'sent' && data && (
        <div className="rounded-xl border border-[#8CC4A3]/50 bg-[#0B0B0B] p-4 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#8CC4A3] font-semibold text-sm">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Reviewer notification sent via Supabase Automated Mail</span>
            </div>
            {data.sentAt && (
              <span className="font-mono text-[11px] text-[#8CC4A3] tabular-nums">
                {new Date(data.sentAt).toLocaleString('en-IN')}
              </span>
            )}
          </div>
          <div className="text-[#FFFFFF] space-y-0.5">
            <div>
              <span className="text-[#A3A3A3]">Recipient:</span> {data.recipient}
              {data.cc ? ` (CC: ${data.cc})` : ''}
            </div>
            {(data.messageId || data.provider) && (
              <div className="font-mono text-[11px] text-[#8CC4A3]">
                {data.provider ? `Provider: ${data.provider}` : 'Delivered'}
                {data.messageId ? ` · Message ID: ${data.messageId}` : ''}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Blocked by Guardrail */}
      {status === 'blocked_by_guardrail' && data && (
        <div className="rounded-xl border border-[#F07167]/60 bg-[#0B0B0B] p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-[#F07167] font-semibold text-sm">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>Blocked by guardrail — forbidden verdict language found</span>
          </div>
          <p className="text-[#FFFFFF]/85">
            Stage 7 guardrails prevented automatic sending. Edit the draft below to remove flagged terms before sending manually.
          </p>
          {data.forbiddenHits.length > 0 && (
            <ul className="space-y-1 bg-[#111111] border border-[#F07167]/40 rounded-lg p-2.5 text-[11px]">
              {data.forbiddenHits.map((hit, idx) => (
                <li key={idx} className="text-[#FFFFFF]">
                  <span className="font-semibold text-[#F07167]">
                    Term &ldquo;{hit.term}&rdquo;:
                  </span>{' '}
                  {hit.snippet}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Supabase not configured */}
      {(status === 'supabase_not_configured' || status === 'gmail_not_connected') && (
        <div className="rounded-xl border border-[#EDA97E]/50 bg-[#0B0B0B] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 max-w-xl">
              <div className="text-sm font-semibold text-[#EDA97E]">
                Supabase Automated Mail Setup Required
              </div>
              <p className="text-[#A3A3A3] leading-relaxed">
                Configure{' '}
                <code className="text-[#FFFFFF]">VITE_SUPABASE_URL</code> and{' '}
                <code className="text-[#FFFFFF]">VITE_SUPABASE_ANON_KEY</code>{' '}
                (plus deploy{' '}
                <code className="text-[#FFFFFF]">supabase/functions/send-claim-email</code>{' '}
                with <code className="text-[#FFFFFF]">RESEND_API_KEY</code>) to
                send automated notifications with no sign-in popups.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFFFF] text-[#080808] px-3.5 h-8 text-xs font-semibold hover:bg-[#FFFFFF]/90"
              >
                <Settings className="w-3.5 h-3.5" />
                Configure Recipients
              </button>
              {fallbackMailtoUrl && (
                <a
                  href={fallbackMailtoUrl}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#FFFFFF]/18 bg-[#161614] px-3.5 h-8 text-xs font-medium text-[#FFFFFF] hover:bg-[#FFFFFF]/10"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open in Email App
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Cancelled or Failed */}
      {(status === 'cancelled' || status === 'failed') && data && (
        <div
          className={`rounded-xl border p-4 space-y-3 bg-[#0B0B0B] ${
            status === 'failed'
              ? 'border-[#F07167]/60'
              : 'border-[#FFFFFF]/16'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 max-w-xl">
              <div
                className={`text-sm font-semibold ${
                  status === 'failed' ? 'text-[#F07167]' : 'text-[#FFFFFF]'
                }`}
              >
                {status === 'failed'
                  ? 'Automated mail delivery failed — action needed'
                  : 'Auto-send cancelled by officer'}
              </div>
              <p className="text-[#A3A3A3]">
                {data.error ||
                  'No email was delivered externally. Verify recipients, Edge Function / RESEND_API_KEY configuration, or send manually.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canSendNow && (
                <button
                  type="button"
                  onClick={onSendNow}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFFFF] text-[#080808] px-3.5 h-8 text-xs font-semibold hover:bg-[#FFFFFF]/90"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Send via Supabase
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenEdit}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#FFFFFF]/18 bg-[#161614] px-3 h-8 text-xs font-medium text-[#FFFFFF] hover:bg-[#FFFFFF]/10"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit Draft
              </button>
              {fallbackMailtoUrl && (
                <a
                  href={fallbackMailtoUrl}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#FFFFFF]/18 bg-[#161614] px-3 h-8 text-xs font-medium text-[#FFFFFF] hover:bg-[#FFFFFF]/10"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open in Email App
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Editable Draft Form */}
      {editing && data && (
        <form
          onSubmit={handleSaveEditSubmit}
          className="rounded-xl border border-[#EDA97E]/50 bg-[#0B0B0B] p-4 space-y-3"
        >
          <div className="flex items-center justify-between border-b border-[#FFFFFF]/12 pb-2">
            <span className="font-serif text-sm font-semibold text-[#FFFFFF]">
              Edit Reviewer Notification Draft
            </span>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="text-[#A3A3A3] hover:text-[#FFFFFF]"
              aria-label="Close draft editor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="stage9-edit-to"
                className="block text-[11px] font-medium text-[#FFFFFF] mb-1"
              >
                Recipient Email (To)
              </label>
              <input
                id="stage9-edit-to"
                type="email"
                required
                value={draftRecipient}
                onChange={(e) => setDraftRecipient(e.target.value)}
                placeholder="reviewer@insurer.example"
                className="w-full rounded-lg border border-[#FFFFFF]/18 bg-[#111111] px-3 h-9 text-xs text-[#FFFFFF] focus:border-[#FFFFFF]/55 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="stage9-edit-cc"
                className="block text-[11px] font-medium text-[#FFFFFF] mb-1"
              >
                CC Email (Team Lead, optional)
              </label>
              <input
                id="stage9-edit-cc"
                type="email"
                value={draftCc}
                onChange={(e) => setDraftCc(e.target.value)}
                placeholder="lead@insurer.example"
                className="w-full rounded-lg border border-[#FFFFFF]/18 bg-[#111111] px-3 h-9 text-xs text-[#FFFFFF] focus:border-[#FFFFFF]/55 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="stage9-edit-subject"
              className="block text-[11px] font-medium text-[#FFFFFF] mb-1"
            >
              Subject
            </label>
            <input
              id="stage9-edit-subject"
              type="text"
              required
              value={draftSubject}
              onChange={(e) => setDraftSubject(e.target.value)}
              className="w-full rounded-lg border border-[#FFFFFF]/18 bg-[#111111] px-3 h-9 text-xs text-[#FFFFFF] focus:border-[#FFFFFF]/55 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="stage9-edit-body"
              className="block text-[11px] font-medium text-[#FFFFFF] mb-1"
            >
              Email Body (re-checked against Stage 7 forbidden-word guardrails on save)
            </label>
            <textarea
              id="stage9-edit-body"
              rows={10}
              required
              value={draftBody}
              onChange={(e) => setDraftBody(e.target.value)}
              className="w-full rounded-lg border border-[#FFFFFF]/18 bg-[#111111] p-3 font-mono text-[11px] text-[#FFFFFF] leading-relaxed focus:border-[#FFFFFF]/55 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-full border border-[#FFFFFF]/18 bg-[#161614] px-3.5 h-8 text-xs font-medium text-[#FFFFFF] hover:bg-[#FFFFFF]/10"
            >
              Cancel Edit
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#FFFFFF] text-[#080808] px-4 h-8 text-xs font-semibold hover:bg-[#FFFFFF]/90"
            >
              Save &amp; Run Guardrail Check
            </button>
          </div>
        </form>
      )}

      {/* Email Metadata & Preview Card */}
      {data && data.subject && (
        <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FFFFFF]/12 pb-2.5">
            <div className="space-y-0.5 min-w-0">
              <div className="text-[11px] font-sans uppercase tracking-[0.14em] text-[#A3A3A3]">
                Email Summary Preview · Supabase Automated Mail
              </div>
              <div className="font-semibold text-[#FFFFFF] truncate">{data.subject}</div>
              <div className="text-[11px] text-[#A3A3A3]">
                To: {data.recipient || 'Not configured (open Settings)'}
                {data.cc ? ` · CC: ${data.cc}` : ''}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!editing && status !== 'sent' && (
                <button
                  type="button"
                  onClick={handleOpenEdit}
                  className="inline-flex items-center gap-1 rounded-full border border-[#FFFFFF]/18 bg-[#161614] px-3 h-7 text-[11px] font-medium text-[#FFFFFF] hover:bg-[#FFFFFF]/10"
                >
                  <Edit3 className="w-3 h-3" />
                  Edit
                </button>
              )}
              <button
                type="button"
                onClick={() => setPreviewExpanded((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full border border-[#FFFFFF]/18 bg-[#161614] px-3 h-7 text-[11px] font-medium text-[#FFFFFF] hover:bg-[#FFFFFF]/10"
              >
                {previewExpanded ? 'Hide Full Body' : 'View Full Body'}
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-[#FFFFFF]/12 bg-[#111111] p-3">
            <div className="text-[10px] uppercase tracking-[0.14em] font-semibold text-[#EDA97E] mb-1">
              AI-generated summary. Verify before use. The AI has not recommended any outcome.
            </div>
            <p className="text-[#FFFFFF] leading-relaxed">{data.overview}</p>
          </div>

          {previewExpanded && (
            <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg border border-[#FFFFFF]/12 bg-[#111111] p-3 font-sans text-xs text-[#FFFFFF] leading-relaxed">
              {data.plainBody}
            </pre>
          )}
        </div>
      )}
    </div>
  );
};
