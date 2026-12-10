import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Mail,
  Settings,
} from 'lucide-react';
import {
  ActiveClaimSession,
  AuditLogEntry,
  ClaimPhotoAttachment,
  ClaimQualityRecord,
  ClaimQueueStatus,
  DecisionType,
  DemoMode,
  OfficerRole,
  PromptAgentId,
  PromptLibraryState,
  RecipientSettings,
  ScreenId,
  StageId,
} from './types/claim';
import {
  addPromptVersion,
  computeQualityRecord,
  loadAuditLog,
  loadPromptLibrary,
  loadQualityRecords,
  loadRecipientSettings,
  loadTabSessionSnapshot,
  saveAuditLog,
  saveQualityRecords,
  saveRecipientSettings,
  saveTabSessionSnapshot,
} from './utils/storage';
import {
  createInitialClaimSession,
  runPipelineSequence,
} from './utils/pipeline';
import {
  ERROR_COST_DEMO_STATEMENT,
  runDemoPipelineSequence,
} from './utils/demoWorkflow';
import { SAMPLE_CLAIMS } from './data/samples';
import {
  loadRecipientSettingsFromSupabase,
  saveCompletedClaimToSupabase,
  saveRecipientSettingsToSupabase,
  updateSupabaseClaimStatus,
} from './lib/supabase';
import {
  getSupabaseMailStatus,
  sendAutomatedMailViaSupabase,
} from './services/supabaseMail';
import {
  buildHtmlEmailFromPlainText,
  isValidEmail,
  resolveNotificationRecipients,
  scanEmailForGuardrails,
} from './utils/emailTemplate';
import { WorkspaceScreen } from './components/workspace/WorkspaceScreen';
import { StatementFlipModal } from './components/workspace/StatementFlipModal';
import { RecipientSettingsModal } from './components/workspace/RecipientSettingsModal';
import { EscalationChecklistView } from './components/workspace/EscalationChecklistView';
import { ProcessMapScreen } from './components/screens/ProcessMapScreen';
import { QualityDashboardScreen } from './components/screens/QualityDashboardScreen';
import { PromptLibraryScreen } from './components/screens/PromptLibraryScreen';
import { LandingScreen } from './components/screens/LandingScreen';
import { ClaimLensLogoReveal } from './components/screens/ClaimLensLogoReveal';

const NAV_TABS: Array<{ id: ScreenId; label: string }> = [
  { id: 'landing', label: 'Home' },
  { id: 'workspace', label: 'Workspace' },
  { id: 'escalation-checklist', label: 'Rule Checklist' },
  { id: 'process-map', label: 'Process Map' },
  { id: 'quality', label: 'Quality Dashboard' },
  { id: 'prompts', label: 'Prompt Library' },
];

function EscalationWorkflowTabView({
  claimIdParam,
}: {
  claimIdParam: string | null;
}) {
  const [snapshot, setSnapshot] = useState<ActiveClaimSession | null>(() =>
    loadTabSessionSnapshot(claimIdParam),
  );

  useEffect(() => {
    const onStorage = () => {
      setSnapshot(loadTabSessionSnapshot(claimIdParam));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [claimIdParam]);

  const escStage = snapshot?.stages.stage8_escalation ?? null;
  const escData = escStage?.data ?? null;

  const returnUrl = snapshot
    ? `/?claimId=${encodeURIComponent(snapshot.claimId)}&stage=stage8_escalation`
    : '/';

  const revertToOriginalPage = useCallback(() => {
    try {
      window.close();
    } catch {
      // Browsers may ignore window.close() when opened via <a target="_blank" rel="noopener noreferrer">
    }
    window.location.replace(returnUrl);
  }, [returnUrl]);

  return (
    <div className="min-h-screen bg-[#080808] text-[#FFFFFF] px-4 sm:px-6 lg:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#FFFFFF]/14 pb-4">
          <div className="text-[11px] font-sans uppercase tracking-[0.2em] text-[#A3A3A3]">
            ClaimLens · 8-Rule Deterministic Checklist
          </div>
          <a
            href={returnUrl}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#FFFFFF]/20 bg-[#111111] px-4 h-9 text-xs font-medium text-[#FFFFFF] hover:bg-[#1E1E1E] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Return to Stage 8
          </a>
        </div>

        {!snapshot || !escData ? (
          <div className="rounded-2xl border border-[#FFFFFF]/14 bg-[#111111] p-8 text-center space-y-3">
            <p className="text-sm text-[#FFFFFF]/85">
              No Stage 7/8 escalation snapshot found for this claim yet. Run a claim pipeline in ClaimLens to view the 8-Rule Checklist.
            </p>
            <a
              href="/"
              className="inline-flex items-center gap-2 rounded-full bg-[#FFFFFF] text-[#080808] px-5 h-9 text-xs font-semibold hover:bg-[#EAEAEA] transition-colors"
            >
              Return to ClaimLens Workspace
            </a>
          </div>
        ) : (
          <EscalationChecklistView
            data={escData}
            session={snapshot}
            durationMs={escStage?.durationMs ?? null}
            onAnchorToStage8={revertToOriginalPage}
            anchorButtonLabel="Go to Stage 8 (R8) in Workspace"
          />
        )}
      </div>
    </div>
  );
}

export default function App() {
  const initialParams =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search)
      : new URLSearchParams();
  const initialViewParam = initialParams.get('view');
  const initialClaimIdParam = initialParams.get('claimId');
  const initialStageParam = initialParams.get('stage') as StageId | null;

  if (initialViewParam === 'escalation-workflow') {
    return <EscalationWorkflowTabView claimIdParam={initialClaimIdParam} />;
  }

  return (
    <ClaimLensWorkspaceApp
      initialClaimIdParam={initialClaimIdParam}
      initialStageParam={initialStageParam}
    />
  );
}

function ClaimLensWorkspaceApp({
  initialClaimIdParam,
  initialStageParam,
}: {
  initialClaimIdParam: string | null;
  initialStageParam: StageId | null;
}) {
  const [activeScreen, setActiveScreen] = useState<ScreenId>(() =>
    initialClaimIdParam || window.location.hash === '#claim-statement-input'
      ? 'workspace'
      : 'logo-reveal',
  );
  const [statementInput, setStatementInput] = useState('');
  const [attachedPhotos, setAttachedPhotos] = useState<ClaimPhotoAttachment[]>(
    [],
  );
  const [role, setRole] = useState<OfficerRole>('Claim Officer');
  const [session, setSession] = useState<ActiveClaimSession | null>(() => {
    if (!initialClaimIdParam) return null;
    return loadTabSessionSnapshot(initialClaimIdParam);
  });
  const [qualityRecords, setQualityRecords] = useState<ClaimQualityRecord[]>(
    () => loadQualityRecords(),
  );
  const [promptLibrary, setPromptLibrary] = useState<PromptLibraryState>(() =>
    loadPromptLibrary(),
  );

  // Stage 9 Recipient Settings + Supabase Automated Mail state
  const [recipientSettings, setRecipientSettings] = useState<RecipientSettings>(
    () => loadRecipientSettings(),
  );
  const [recipientModalOpen, setRecipientModalOpen] = useState(false);
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [automatedMailReady, setAutomatedMailReady] = useState(false);

  const activeClaimIdRef = useRef<string>('GLOBAL');
  const activeRunTokenRef = useRef<number>(0);
  const lastAutoShownStatementRef = useRef<string>('');
  const humanGateResolversRef = useRef<
    Partial<Record<StageId, (proceed: boolean) => void>>
  >({});
  const checklistGateResolverRef = useRef<((proceed: boolean) => void) | null>(
    null,
  );
  const [workspaceAnchorTarget, setWorkspaceAnchorTarget] = useState<{
    stageId: StageId;
    nonce: number;
  } | null>(null);
  const [statementModalOpen, setStatementModalOpen] = useState(false);

  const sessionRef = useRef<ActiveClaimSession | null>(session);
  sessionRef.current = session;
  const sentClaimsRef = useRef<Set<string>>(new Set());
  const inFlightSendRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (session?.statement && initialClaimIdParam) {
      setStatementInput(session.statement);
      activeClaimIdRef.current = session.claimId;
      lastAutoShownStatementRef.current = session.statement.trim();
    }
    // run once on mount for deep-link claim restoration
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void getSupabaseMailStatus().then((status) => {
      setSupabaseConfigured(status.supabaseConfigured);
      setAutomatedMailReady(status.automatedMailReady);
    });
    void loadRecipientSettingsFromSupabase().then((remote) => {
      if (remote) {
        saveRecipientSettings(remote);
        setRecipientSettings(remote);
      }
    });
  }, []);

  const cancelPendingHumanGates = useCallback(() => {
    const resolvers = humanGateResolversRef.current;
    humanGateResolversRef.current = {};
    (Object.values(resolvers) as Array<((proceed: boolean) => void) | undefined>).forEach(
      (resolve) => resolve?.(false),
    );
    if (checklistGateResolverRef.current) {
      const resolveChecklist = checklistGateResolverRef.current;
      checklistGateResolverRef.current = null;
      resolveChecklist(false);
    }
  }, []);

  const waitForHumanStage = useCallback(
    (stageId: StageId, runToken: number): Promise<boolean> => {
      if (activeRunTokenRef.current !== runToken) {
        return Promise.resolve(false);
      }
      return new Promise<boolean>((resolve) => {
        humanGateResolversRef.current[stageId] = (proceed: boolean) => {
          delete humanGateResolversRef.current[stageId];
          resolve(proceed && activeRunTokenRef.current === runToken);
        };
      });
    },
    [],
  );

  const enterEscalationChecklist = useCallback(
    (runToken: number): Promise<boolean> => {
      if (activeRunTokenRef.current !== runToken) {
        return Promise.resolve(false);
      }
      setActiveScreen('escalation-checklist');
      window.scrollTo({ top: 0, behavior: 'auto' });

      return new Promise<boolean>((resolve) => {
        checklistGateResolverRef.current = (proceed: boolean) => {
          checklistGateResolverRef.current = null;
          resolve(proceed && activeRunTokenRef.current === runToken);
        };
      });
    },
    [],
  );

  const handleAnchorFromChecklistToStage8 = useCallback(() => {
    setActiveScreen('workspace');
    setWorkspaceAnchorTarget((prev) => ({
      stageId: 'stage8_escalation',
      nonce: (prev?.nonce ?? 0) + 1,
    }));
    if (checklistGateResolverRef.current) {
      checklistGateResolverRef.current(true);
    }
  }, []);

  const handleCompleteHumanStage = useCallback((stageId: StageId) => {
    setSession((prev) =>
      prev && prev.waitingForHumanStageId === stageId
        ? { ...prev, waitingForHumanStageId: null }
        : prev,
    );
    const resolve = humanGateResolversRef.current[stageId];
    if (resolve) {
      resolve(true);
    }
  }, []);

  const appendAudit = useCallback(
    (actor: string, action: string, details: string, claimIdOverride?: string) => {
      const entry: AuditLogEntry = {
        id: `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        claimId: claimIdOverride ?? activeClaimIdRef.current,
        timestamp: new Date().toISOString(),
        actor,
        action,
        details,
      };
      saveAuditLog([entry, ...loadAuditLog()]);
    },
    [],
  );

  // Send Stage 9 summary email automatically via Supabase (enforces at-most-once per claim once sent)
  const handleSendStage9Email = useCallback(
    async (targetSession: ActiveClaimSession | null) => {
      if (!targetSession) return;
      const claimId = targetSession.claimId;
      const stage9Data = targetSession.stages.stage9_notification?.data;
      if (!stage9Data) return;
      if (
        sentClaimsRef.current.has(claimId) ||
        stage9Data.status === 'sent' ||
        inFlightSendRef.current.has(claimId)
      ) {
        return;
      }

      const hits = scanEmailForGuardrails(
        stage9Data.subject,
        stage9Data.plainBody,
      );
      if (hits.length > 0) {
        appendAudit(
          'Stage 9: Guardrail Check',
          'blocked',
          `Blocked send: ${hits.map((h) => h.term).join(', ')}`,
          claimId,
        );
        setSession((prev) => {
          if (!prev || prev.claimId !== claimId) return prev;
          const updated: ActiveClaimSession = {
            ...prev,
            stages: {
              ...prev.stages,
              stage9_notification: {
                ...prev.stages.stage9_notification,
                status: 'needs_attention',
                attentionReasons: [
                  `Blocked by guardrail: ${hits.length} forbidden verdict term(s) found`,
                ],
                data: prev.stages.stage9_notification.data
                  ? {
                      ...prev.stages.stage9_notification.data,
                      status: 'blocked_by_guardrail',
                      forbiddenHits: hits,
                      error:
                        'Draft contains forbidden verdict language and was blocked. Edit the draft below to remove flagged terms.',
                    }
                  : null,
              },
            },
          };
          saveTabSessionSnapshot(updated);
          return updated;
        });
        return;
      }

      if (!isValidEmail(stage9Data.recipient)) {
        const msg =
          'No valid recipient email configured. Open Recipients Settings to add one.';
        appendAudit('Stage 9: Automated Mail (Supabase)', 'failed', msg, claimId);
        setSession((prev) => {
          if (!prev || prev.claimId !== claimId) return prev;
          return {
            ...prev,
            stages: {
              ...prev.stages,
              stage9_notification: {
                ...prev.stages.stage9_notification,
                status: 'needs_attention',
                attentionReasons: ['Recipient email required in Settings'],
                data: prev.stages.stage9_notification.data
                  ? {
                      ...prev.stages.stage9_notification.data,
                      status: 'failed',
                      error: msg,
                    }
                  : null,
              },
            },
          };
        });
        return;
      }

      inFlightSendRef.current.add(claimId);
      setSession((prev) => {
        if (!prev || prev.claimId !== claimId) return prev;
        return {
          ...prev,
          stages: {
            ...prev.stages,
            stage9_notification: {
              ...prev.stages.stage9_notification,
              status: 'running',
              error: null,
              attentionReasons: [],
              data: prev.stages.stage9_notification.data
                ? {
                    ...prev.stages.stage9_notification.data,
                    status: 'sending',
                    error: null,
                  }
                : null,
            },
          },
        };
      });

      const res = await sendAutomatedMailViaSupabase({
        claimId,
        route: stage9Data.route,
        to: stage9Data.recipient,
        cc: stage9Data.cc,
        subject: stage9Data.subject,
        textBody: stage9Data.plainBody,
        htmlBody: stage9Data.htmlBody,
      });

      inFlightSendRef.current.delete(claimId);

      if (res.ok) {
        sentClaimsRef.current.add(claimId);
        const sentAt = new Date().toISOString();
        const messageId = res.messageId ?? 'sent';
        const provider = res.provider ?? 'supabase-edge-resend';
        appendAudit(
          'Stage 9: Automated Mail (Supabase)',
          'sent',
          `Provider: ${provider} | Message ID: ${messageId} | Recipient: ${stage9Data.recipient}${
            stage9Data.cc ? ` | CC: ${stage9Data.cc}` : ''
          }`,
          claimId,
        );
        setSession((prev) => {
          if (!prev || prev.claimId !== claimId) return prev;
          const updated: ActiveClaimSession = {
            ...prev,
            stages: {
              ...prev.stages,
              stage9_notification: {
                ...prev.stages.stage9_notification,
                status: 'done',
                attentionReasons: [],
                data: prev.stages.stage9_notification.data
                  ? {
                      ...prev.stages.stage9_notification.data,
                      status: 'sent',
                      messageId,
                      provider,
                      sentAt,
                      countdownRemaining: 0,
                      error: null,
                    }
                  : null,
              },
            },
          };
          saveTabSessionSnapshot(updated);
          return updated;
        });
      } else {
        const errMsg = res.error || 'Supabase automated mail delivery failed.';
        appendAudit(
          'Stage 9: Automated Mail (Supabase)',
          'failed',
          errMsg,
          claimId,
        );
        setSession((prev) => {
          if (!prev || prev.claimId !== claimId) return prev;
          const updated: ActiveClaimSession = {
            ...prev,
            stages: {
              ...prev.stages,
              stage9_notification: {
                ...prev.stages.stage9_notification,
                status: 'needs_attention',
                attentionReasons: ['Supabase mail delivery failed — retry available'],
                data: prev.stages.stage9_notification.data
                  ? {
                      ...prev.stages.stage9_notification.data,
                      status:
                        res.code === 'SUPABASE_NOT_CONFIGURED'
                          ? 'supabase_not_configured'
                          : 'failed',
                      error: errMsg,
                    }
                  : null,
              },
            },
          };
          saveTabSessionSnapshot(updated);
          return updated;
        });
      }
    },
    [appendAudit],
  );

  // Live 15-second Stage 9 countdown ticker
  const stage9Status = session?.stages.stage9_notification?.data?.status;
  useEffect(() => {
    if (!session || stage9Status !== 'countdown') return;

    const timer = window.setInterval(() => {
      const latest = sessionRef.current;
      const d = latest?.stages.stage9_notification?.data;
      if (!latest || !d || d.status !== 'countdown') return;

      const nextCount = d.countdownRemaining - 1;
      if (nextCount <= 0) {
        window.clearInterval(timer);
        void handleSendStage9Email(latest);
        return;
      }

      setSession((prev) => {
        if (
          !prev ||
          prev.claimId !== latest.claimId ||
          prev.stages.stage9_notification?.data?.status !== 'countdown'
        ) {
          return prev;
        }
        return {
          ...prev,
          stages: {
            ...prev.stages,
            stage9_notification: {
              ...prev.stages.stage9_notification,
              data: {
                ...prev.stages.stage9_notification.data,
                countdownRemaining: nextCount,
              },
            },
          },
        };
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [session?.claimId, stage9Status, handleSendStage9Email]);

  const handleCancelStage9Countdown = useCallback(() => {
    const current = sessionRef.current;
    if (!current?.stages.stage9_notification?.data) return;
    appendAudit(
      role,
      'cancelled',
      `Cancelled auto-send to ${current.stages.stage9_notification.data.recipient}`,
      current.claimId,
    );
    setSession((prev) => {
      if (!prev || prev.claimId !== current.claimId) return prev;
      return {
        ...prev,
        stages: {
          ...prev.stages,
          stage9_notification: {
            ...prev.stages.stage9_notification,
            status: 'done',
            data: prev.stages.stage9_notification.data
              ? {
                  ...prev.stages.stage9_notification.data,
                  status: 'cancelled',
                  error: null,
                }
              : null,
          },
        },
      };
    });
  }, [appendAudit, role]);

  const handleSaveStage9Edits = useCallback(
    (patch: {
      recipient: string;
      cc: string | null;
      subject: string;
      plainBody: string;
    }) => {
      const current = sessionRef.current;
      if (!current) return;
      const htmlBody = buildHtmlEmailFromPlainText({
        session: current,
        plainBody: patch.plainBody,
      });
      const hits = scanEmailForGuardrails(patch.subject, patch.plainBody);

      appendAudit(
        role,
        'edited',
        `Updated Stage 9 draft (To: ${patch.recipient}${
          patch.cc ? `, CC: ${patch.cc}` : ''
        })`,
        current.claimId,
      );

      if (hits.length > 0) {
        appendAudit(
          'Stage 9: Guardrail Check',
          'blocked',
          `Edited draft blocked by Stage 7 forbidden-word check: ${hits
            .map((h) => h.term)
            .join(', ')}`,
          current.claimId,
        );
      }

      setSession((prev) => {
        if (!prev || prev.claimId !== current.claimId) return prev;
        const existing = prev.stages.stage9_notification.data;
        if (!existing) return prev;

        const nextStatus =
          hits.length > 0
            ? 'blocked_by_guardrail'
            : !isValidEmail(patch.recipient)
              ? 'failed'
              : !automatedMailReady
                ? 'supabase_not_configured'
                : 'cancelled';

        const updated: ActiveClaimSession = {
          ...prev,
          stages: {
            ...prev.stages,
            stage9_notification: {
              ...prev.stages.stage9_notification,
              status:
                hits.length > 0 || !isValidEmail(patch.recipient)
                  ? 'needs_attention'
                  : 'done',
              attentionReasons:
                hits.length > 0
                  ? [
                      `Blocked by guardrail: ${hits.length} forbidden verdict term(s) remain`,
                    ]
                  : [],
              data: {
                ...existing,
                recipient: patch.recipient,
                cc: patch.cc,
                subject: patch.subject,
                plainBody: patch.plainBody,
                htmlBody,
                forbiddenHits: hits,
                editedByOfficer: true,
                status: nextStatus,
                error:
                  hits.length > 0
                    ? 'Forbidden verdict terms remain in draft. Remove them before sending.'
                    : !isValidEmail(patch.recipient)
                      ? 'Please enter a valid recipient email address.'
                      : automatedMailReady
                        ? 'Draft saved and passed guardrail checks. Click Send via Supabase when ready to deliver.'
                        : 'Configure Supabase Automated Mail (.env + Edge Function / RESEND_API_KEY), or send via email app.',
              },
            },
          },
        };
        saveTabSessionSnapshot(updated);
        return updated;
      });
    },
    [appendAudit, automatedMailReady, role],
  );

  const handleSaveRecipientSettings = useCallback(
    (next: RecipientSettings) => {
      setRecipientSettings(next);
      saveRecipientSettings(next);
      void saveRecipientSettingsToSupabase(next);

      // Update current unsent Stage 9 draft recipients automatically
      const current = sessionRef.current;
      const existingS9 = current?.stages.stage9_notification?.data;
      if (
        current &&
        existingS9 &&
        existingS9.status !== 'sent' &&
        existingS9.status !== 'sending'
      ) {
        const resolved = resolveNotificationRecipients(
          current.stages.stage8_escalation.data,
          next,
        );
        setSession((prev) => {
          if (!prev || prev.claimId !== current.claimId) return prev;
          const prevData = prev.stages.stage9_notification.data;
          if (!prevData) return prev;
          const recoverFromMissingEmail =
            prevData.status === 'failed' && isValidEmail(resolved.to);
          return {
            ...prev,
            stages: {
              ...prev.stages,
              stage9_notification: {
                ...prev.stages.stage9_notification,
                status: recoverFromMissingEmail
                  ? 'done'
                  : prev.stages.stage9_notification.status,
                attentionReasons: recoverFromMissingEmail
                  ? []
                  : prev.stages.stage9_notification.attentionReasons,
                data: {
                  ...prevData,
                  recipient: resolved.to,
                  cc: resolved.cc,
                  status: recoverFromMissingEmail
                    ? automatedMailReady
                      ? 'cancelled'
                      : 'supabase_not_configured'
                    : prevData.status,
                  error: recoverFromMissingEmail
                    ? automatedMailReady
                      ? 'Recipient configured. Click Send via Supabase to deliver notification.'
                      : null
                    : prevData.error,
                },
              },
            },
          };
        });
      }
    },
    [automatedMailReady],
  );

  useEffect(() => {
    const trimmed = statementInput.trim();
    if (!trimmed || trimmed.length < 8 || session?.pipelineRunning) {
      return;
    }
    if (trimmed === lastAutoShownStatementRef.current) {
      return;
    }

    const timer = window.setTimeout(() => {
      lastAutoShownStatementRef.current = trimmed;
      setStatementModalOpen(true);
    }, 1100);

    return () => window.clearTimeout(timer);
  }, [statementInput, session?.pipelineRunning]);

  const handleRunAnalysis = async (statementOverride?: string) => {
    const trimmed = (statementOverride ?? statementInput).trim();
    const hasPhotos = attachedPhotos.length > 0;
    if (!trimmed && !hasPhotos) return;

    const effectiveStatement =
      trimmed ||
      `Claimant attached ${attachedPhotos.length} photo evidence file(s) without accompanying written text.`;

    lastAutoShownStatementRef.current = trimmed;
    setStatementModalOpen(false);
    activeRunTokenRef.current += 1;
    const runToken = activeRunTokenRef.current;
    cancelPendingHumanGates();

    const newSession = createInitialClaimSession(effectiveStatement, {
      attachedPhotos,
    });
    activeClaimIdRef.current = newSession.claimId;
    setSession(newSession);
    setActiveScreen('workspace');

    appendAudit(
      role,
      'Submitted claim statement for AI pipeline analysis',
      `Length: ${effectiveStatement.length} characters${
        hasPhotos ? ` | Attached photos: ${attachedPhotos.length}` : ''
      }`,
      newSession.claimId,
    );

    const finalSession = await runPipelineSequence({
      session: newSession,
      promptLibrary,
      onSessionUpdate: (updater) => {
        if (activeRunTokenRef.current !== runToken) return;
        setSession((prev) => (prev ? updater(prev) : prev));
      },
      onAudit: (actor, action, details) => {
        appendAudit(actor, action, details, newSession.claimId);
      },
      waitForHumanStage: (stageId) => waitForHumanStage(stageId, runToken),
      onEnterEscalationChecklist: () => enterEscalationChecklist(runToken),
    });

    if (activeRunTokenRef.current !== runToken) return;

    const saveRes = await saveCompletedClaimToSupabase(finalSession);
    if (activeRunTokenRef.current !== runToken) return;

    if (saveRes.row) {
      const savedRow = saveRes.row;
      setSession((prev) =>
        prev ? { ...prev, supabaseClaimId: savedRow.id } : prev,
      );
      appendAudit(
        'Auto-Routing Queue',
        'Saved claim to Supabase Review Queue',
        `Assigned role: ${savedRow.assigned_role} | Priority: ${savedRow.priority} | Deadline: ${new Date(
          savedRow.review_deadline,
        ).toLocaleString('en-IN')}`,
        newSession.claimId,
      );
    } else if (saveRes.configured && saveRes.error) {
      appendAudit(
        'Auto-Routing Queue',
        'Supabase save failed (continuing locally)',
        saveRes.error,
        newSession.claimId,
      );
    }
  };

  const handleRunDemo = async (
    statementOverride?: string,
    demoVariant: DemoMode = 'standard',
  ) => {
    const chosen =
      demoVariant === 'weighted_error'
        ? statementOverride?.trim() || ERROR_COST_DEMO_STATEMENT
        : (statementOverride ?? statementInput).trim() || SAMPLE_CLAIMS[0].statement;

    if (
      demoVariant === 'weighted_error' ||
      !statementInput.trim() ||
      statementOverride
    ) {
      setStatementInput(chosen);
    }

    lastAutoShownStatementRef.current = chosen;
    setStatementModalOpen(false);
    activeRunTokenRef.current += 1;
    const runToken = activeRunTokenRef.current;
    cancelPendingHumanGates();

    const demoSession = createInitialClaimSession(chosen, {
      isDemoRun: true,
      demoVariant,
      attachedPhotos,
    });
    activeClaimIdRef.current = demoSession.claimId;
    setSession(demoSession);
    setActiveScreen('workspace');

    appendAudit(
      role,
      demoVariant === 'weighted_error'
        ? 'Started Demo 2: Error Cost Audit (Weighted Error Cost showcase)'
        : 'Started Demo 1: Standard Workflow (≤ 2m target)',
      `Length: ${chosen.length} characters${
        attachedPhotos.length > 0
          ? ` | Attached photos: ${attachedPhotos.length}`
          : ''
      }`,
      demoSession.claimId,
    );

    await runDemoPipelineSequence({
      session: demoSession,
      onSessionUpdate: (updater) => {
        if (activeRunTokenRef.current !== runToken) return;
        setSession((prev) => (prev ? updater(prev) : prev));
      },
      onAudit: (actor, action, details) => {
        appendAudit(actor, action, details, demoSession.claimId);
      },
      waitForHumanStage: (stageId) => waitForHumanStage(stageId, runToken),
      onEnterEscalationChecklist: () => enterEscalationChecklist(runToken),
    });
  };

  const handleSyncQueueStatus = useCallback(
    (supabaseClaimId: string, status: ClaimQueueStatus) => {
      void updateSupabaseClaimStatus(supabaseClaimId, status);
    },
    [],
  );

  const handleResetWorkspace = () => {
    if (session?.pipelineRunning && !session?.waitingForHumanStageId) return;
    activeRunTokenRef.current += 1;
    cancelPendingHumanGates();
    lastAutoShownStatementRef.current = '';
    setStatementModalOpen(false);
    setWorkspaceAnchorTarget(null);
    setSession(null);
    setStatementInput('');
    setAttachedPhotos([]);
    activeClaimIdRef.current = 'GLOBAL';
    setActiveScreen('workspace');
  };

  const handleRecordCompletedClaim = useCallback(
    (completedSession: ActiveClaimSession, decisionType: DecisionType) => {
      const record = computeQualityRecord(completedSession, decisionType);
      setQualityRecords((prev) => {
        const filtered = prev.filter((r) => r.claimId !== record.claimId);
        const next = [...filtered, record];
        saveQualityRecords(next);
        return next;
      });
    },
    [],
  );

  // Keep already-recorded quality record in sync if the officer edits fact/flag/missed-issue tags afterwards
  useEffect(() => {
    if (!session) return;
    setQualityRecords((prev) => {
      const existing = prev.find((r) => r.claimId === session.claimId);
      if (!existing) return prev;
      const updatedRecord = computeQualityRecord(session, existing.decisionType);
      if (
        updatedRecord.weightedErrorCost === existing.weightedErrorCost &&
        updatedRecord.wrongFacts === existing.wrongFacts &&
        updatedRecord.editedFacts === existing.editedFacts &&
        updatedRecord.falseFlags === existing.falseFlags &&
        updatedRecord.missedFactsCount === existing.missedFactsCount &&
        updatedRecord.missedInconsistenciesCount === existing.missedInconsistenciesCount &&
        updatedRecord.missedSensitivityCount === existing.missedSensitivityCount
      ) {
        return prev;
      }
      const next = prev.map((r) => (r.claimId === session.claimId ? updatedRecord : r));
      saveQualityRecords(next);
      return next;
    });
  }, [session]);

  const handleSavePromptVersion = (
    agentId: PromptAgentId,
    newPrompt: string,
    issueObserved: string,
    changeMade: string,
    result: string,
  ) => {
    setPromptLibrary((prev) =>
      addPromptVersion(
        prev,
        agentId,
        newPrompt,
        issueObserved,
        changeMade,
        result,
      ),
    );
  };

  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const focusStatementBox = () => {
    setActiveScreen('workspace');
    window.setTimeout(() => {
      const el = document.getElementById('claim-statement-input');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus({ preventScroll: true });
    }, 80);
  };

  const handleLeftStatementButtonClick = () => {
    if (statementInput.trim()) {
      lastAutoShownStatementRef.current = statementInput.trim();
      setStatementModalOpen(true);
      return;
    }
    focusStatementBox();
  };

  const missingDefaultEmail = !isValidEmail(recipientSettings.defaultEmail);

  const navigateToScreen = useCallback(
    (nextScreen: ScreenId) => {
      if (nextScreen === 'workspace' && checklistGateResolverRef.current) {
        handleAnchorFromChecklistToStage8();
        return;
      }
      setActiveScreen(nextScreen);
      if (
        nextScreen !== 'workspace' &&
        window.location.hash === '#claim-statement-input'
      ) {
        window.history.replaceState(
          null,
          '',
          window.location.pathname + window.location.search,
        );
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [handleAnchorFromChecklistToStage8],
  );

  const handleAnchorToStatement = useCallback(() => {
    setActiveScreen('workspace');
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${window.location.search}#claim-statement-input`,
    );
    window.setTimeout(() => {
      const statementEl = document.getElementById('claim-statement-input');
      const intakeSection = document.getElementById('intake-showcase');
      if (statementEl) {
        statementEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        statementEl.focus({ preventScroll: true });
      } else {
        intakeSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 120);
  }, []);

  const isLanding = activeScreen === 'landing';
  const isLogoReveal = activeScreen === 'logo-reveal';
  const hideChrome = isLanding || isLogoReveal;

  return (
    <div className="min-h-screen flex flex-col bg-[#080808] text-[#FFFFFF]">
      {/* Prisma Obsidian Top Navigation Bar (hidden on Landing Hero & Logo Reveal) */}
      {!hideChrome && (
        <header className="no-print sticky top-0 z-30 h-14 bg-[#080808]/90 backdrop-blur-md border-b border-[#FFFFFF]/12">
          <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 h-full flex items-center justify-between gap-4">
            {/* Zone 1: Wordmark */}
            <a
              href="#home"
              onClick={(e) => {
                e.preventDefault();
                navigateToScreen('landing');
              }}
              className="font-sans text-base font-medium tracking-[-0.04em] text-[#FFFFFF] whitespace-nowrap shrink-0"
            >
              ClaimLens<sup className="text-[10px] opacity-75 ml-0.5">*</sup>
            </a>

            {/* Zone 2: Centered Obsidian Dock Navigation */}
            <nav
              aria-label="Primary"
              className="flex items-center gap-1 sm:gap-2 rounded-full bg-black border border-[#FFFFFF]/14 px-2 py-1 overflow-x-auto no-scrollbar"
            >
              {NAV_TABS.map((tab) => {
                const active = activeScreen === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => navigateToScreen(tab.id)}
                    className={`rounded-full px-3.5 py-1 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]/45 ${
                      active
                        ? 'bg-[#FFFFFF] text-[#080808] font-semibold'
                        : 'text-[#FFFFFF]/72 hover:text-[#FFFFFF]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>

              {/* Zone 3: Recipient Settings, Supabase Mail Status & Officer Role */}
            <div className="relative flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setRecipientModalOpen(true)}
                title="Configure Stage 9 reviewer email recipients"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#FFFFFF]/18 bg-[#111111] px-3 sm:px-3.5 h-8 text-xs font-medium text-[#FFFFFF] hover:border-[#FFFFFF]/45 hover:bg-[#1A1A1A] transition-colors whitespace-nowrap shrink-0"
              >
                <Settings className="w-3.5 h-3.5 text-[#A3A3A3]" />
                <span className="hidden md:inline">Recipients</span>
                {missingDefaultEmail && (
                  <span
                    aria-label="Default recipient email not set"
                    className="size-1.5 rounded-full bg-[#EDA97E]"
                  />
                )}
              </button>

              {automatedMailReady && (
                <div
                  title="Stage 9 automated mail powered by Supabase"
                  className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-[#8CC4A3]/40 bg-[#8CC4A3]/10 px-3 h-8 text-xs font-medium text-[#8CC4A3] whitespace-nowrap"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#8CC4A3] shrink-0" />
                  <span>Supabase Mail</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setAccountMenuOpen((o) => !o)}
                aria-expanded={accountMenuOpen}
                className="hidden sm:inline-flex items-center gap-2 rounded-full border border-[#FFFFFF]/18 bg-[#111111] px-3.5 h-8 text-xs font-medium text-[#FFFFFF] hover:border-[#FFFFFF]/45 hover:bg-[#1A1A1A] transition-colors duration-150 whitespace-nowrap shrink-0"
              >
                <span>{role}</span>
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 top-10 z-40 w-64 rounded-2xl border border-[#FFFFFF]/18 bg-[#111111] p-2 shadow-2xl">
                  <div className="px-2.5 py-1.5 text-[11px] font-sans uppercase tracking-[0.22em] text-[#A3A3A3]">
                    Active Officer Role
                  </div>
                  {(['Claim Officer', 'Team Lead'] as OfficerRole[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        setRole(r);
                        setAccountMenuOpen(false);
                      }}
                      className={`w-full text-left rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                        role === r
                          ? 'bg-[#FFFFFF] text-[#080808] font-semibold'
                          : 'text-[#FFFFFF]/80 hover:bg-[#1E1E1E] hover:text-[#FFFFFF]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                  <div className="mt-1.5 border-t border-[#FFFFFF]/12 pt-1.5 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setRecipientModalOpen(true);
                      }}
                      className="w-full text-left rounded-lg px-2.5 py-2 text-xs font-medium text-[#FFFFFF] hover:bg-[#1E1E1E] flex items-center gap-2"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#EDA97E]" />
                      Notification Recipients
                    </button>
                  </div>
                  {session && (
                    <div className="mt-1.5 border-t border-[#FFFFFF]/12 pt-1.5">
                      <button
                        type="button"
                        disabled={Boolean(
                          session.pipelineRunning && !session.waitingForHumanStageId,
                        )}
                        onClick={() => {
                          setAccountMenuOpen(false);
                          handleResetWorkspace();
                        }}
                        className="w-full text-left rounded-lg px-2.5 py-2 text-xs font-medium text-[#A3A3A3] hover:bg-[#1E1E1E] hover:text-[#FFFFFF] disabled:opacity-40"
                      >
                        Clear current dossier
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>
      )}

      {/* Single Left-Side Problem Statement Button */}
      {!hideChrome && (
        <button
          type="button"
          onClick={handleLeftStatementButtonClick}
          className="no-print fixed left-4 bottom-4 2xl:bottom-auto 2xl:top-20 z-30 inline-flex items-center gap-2 rounded-full border border-[#FFFFFF]/20 bg-[#111111]/95 backdrop-blur-md px-3.5 h-9 text-xs font-medium text-[#FFFFFF] shadow-2xl hover:bg-[#FFFFFF] hover:border-[#FFFFFF] hover:text-[#080808] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]/50 group"
        >
          <FileText className="size-3.5 text-[#EDA97E] group-hover:text-[#080808] shrink-0 transition-colors" />
          <span>Problem Statement</span>
        </button>
      )}

      {/* Main Content */}
      {isLogoReveal ? (
        <main className="flex-1 w-full bg-black">
          <ClaimLensLogoReveal
            durationSeconds={10}
            onComplete={() => navigateToScreen('landing')}
            onSkip={() => navigateToScreen('landing')}
          />
        </main>
      ) : isLanding ? (
        <main className="flex-1 w-full">
          <LandingScreen
            onOpenWorkspace={() => navigateToScreen('workspace')}
            onAnchorToStatement={handleAnchorToStatement}
            onLaunchDemo={() => {
              void handleRunDemo(SAMPLE_CLAIMS[0].statement, 'standard');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            onLaunchErrorCostDemo={() => {
              void handleRunDemo(ERROR_COST_DEMO_STATEMENT, 'weighted_error');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            onSelectSample={(statement) => {
              lastAutoShownStatementRef.current = statement.trim();
              setStatementInput(statement);
              handleAnchorToStatement();
            }}
            onNavigateScreen={navigateToScreen}
          />
        </main>
      ) : (
        <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-9">
          {activeScreen === 'workspace' && (
            <WorkspaceScreen
              statementInput={statementInput}
              onStatementChange={setStatementInput}
              attachedPhotos={attachedPhotos}
              onAttachedPhotosChange={setAttachedPhotos}
              session={session}
              role={role}
              onRoleChange={setRole}
              promptLibrary={promptLibrary}
              onRunAnalysis={handleRunAnalysis}
              onRunDemo={(variant) =>
                void handleRunDemo(
                  variant === 'weighted_error' ? ERROR_COST_DEMO_STATEMENT : undefined,
                  variant ?? 'standard',
                )
              }
              onResetWorkspace={handleResetWorkspace}
              onUpdateSession={(updater) =>
                setSession((prev) => (prev ? updater(prev) : prev))
              }
              onAudit={(actor, action, details) => appendAudit(actor, action, details)}
              onRecordCompletedClaim={handleRecordCompletedClaim}
              onSyncQueueStatus={handleSyncQueueStatus}
              onCompleteHumanStage={handleCompleteHumanStage}
              supabaseReady={supabaseConfigured}
              automatedMailReady={automatedMailReady}
              onCancelStage9Countdown={handleCancelStage9Countdown}
              onSendStage9Now={() => void handleSendStage9Email(sessionRef.current)}
              onSaveStage9Edits={handleSaveStage9Edits}
              onOpenRecipientSettings={() => setRecipientModalOpen(true)}
              initialStageId={initialStageParam}
              anchorTarget={workspaceAnchorTarget}
            />
          )}

          {activeScreen === 'escalation-checklist' && (
            <div className="max-w-5xl mx-auto">
              {session?.stages.stage8_escalation?.data ? (
                <EscalationChecklistView
                  data={session.stages.stage8_escalation.data}
                  session={session}
                  durationMs={session.stages.stage8_escalation.durationMs ?? null}
                  onAnchorToStage8={handleAnchorFromChecklistToStage8}
                  anchorButtonLabel="Go to Stage 8 (R8) in Workspace"
                />
              ) : (
                <div className="rounded-2xl border border-[#FFFFFF]/14 bg-[#111111] p-8 text-center space-y-3">
                  <div className="text-[11px] font-sans uppercase tracking-[0.22em] text-[#A3A3A3]">
                    8-Rule Escalation Checklist
                  </div>
                  <h2 className="font-serif text-2xl font-normal text-[#FFFFFF]">
                    No active claim rules evaluated yet
                  </h2>
                  <p className="text-sm text-[#A3A3A3] max-w-md mx-auto">
                    Submit a claimant statement or run the demo in Workspace. After Stage 7 finishes, this tab opens automatically to tick all 8 rules before anchoring back to Stage 8.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateToScreen('workspace')}
                    className="inline-flex items-center gap-2 rounded-full bg-[#FFFFFF] text-[#080808] px-5 h-9 text-xs font-semibold hover:bg-[#EAEAEA] transition-colors"
                  >
                    Go to Workspace
                  </button>
                </div>
              )}
            </div>
          )}

          {activeScreen === 'process-map' && <ProcessMapScreen />}

          {activeScreen === 'quality' && (
            <QualityDashboardScreen
              records={qualityRecords}
              activeSession={session}
              onGoToWorkspace={() => navigateToScreen('workspace')}
              onRunErrorCostDemo={() => {
                void handleRunDemo(ERROR_COST_DEMO_STATEMENT, 'weighted_error');
                window.scrollTo({ top: 0, behavior: 'auto' });
              }}
              onClearMetrics={() => {
                setQualityRecords([]);
                saveQualityRecords([]);
              }}
            />
          )}

          {activeScreen === 'prompts' && (
            <PromptLibraryScreen
              promptLibrary={promptLibrary}
              onSaveNewVersion={handleSavePromptVersion}
              onAudit={(actor, action, details) =>
                appendAudit(actor, action, details, 'PROMPT_LIBRARY')
              }
            />
          )}
        </main>
      )}

      {/* Prisma Obsidian Footer */}
      {!isLogoReveal && (
        <footer className="no-print border-t border-[#FFFFFF]/12 bg-[#050505]">
          <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-sm font-medium tracking-[-0.03em] text-[#FFFFFF]">
                ClaimLens<sup className="text-[10px] opacity-75 ml-0.5">*</sup>
              </div>
              <p className="text-xs text-[#A3A3A3]">
                Demo with fictional data only. AI structures evidence; human officers retain sole decision authority.
              </p>
            </div>
            <nav
              aria-label="Footer"
              className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#A3A3A3]"
            >
              {NAV_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigateToScreen(tab.id)}
                  className="hover:text-[#FFFFFF] transition-colors whitespace-nowrap"
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>
        </footer>
      )}

      {/* Pipeline-Inspired Flip Card Statement Popup */}
      <StatementFlipModal
        open={statementModalOpen}
        statement={statementInput}
        photoCount={attachedPhotos.length}
        isRunning={session?.pipelineRunning ?? false}
        onClose={() => setStatementModalOpen(false)}
        onContinueAi={() => {
          void handleRunAnalysis();
        }}
        onContinueDemo={() => {
          void handleRunDemo(undefined, 'standard');
        }}
        onContinueErrorCostDemo={() => {
          void handleRunDemo(statementInput.trim() || ERROR_COST_DEMO_STATEMENT, 'weighted_error');
        }}
        onEditStatement={() => {
          setStatementModalOpen(false);
          focusStatementBox();
        }}
      />

      {/* Stage 9 Recipient Settings Modal */}
      <RecipientSettingsModal
        open={recipientModalOpen}
        settings={recipientSettings}
        supabaseConnected={supabaseConfigured}
        onClose={() => setRecipientModalOpen(false)}
        onSave={handleSaveRecipientSettings}
      />
    </div>
  );
}
