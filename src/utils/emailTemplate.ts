import {
  ActiveClaimSession,
  RecipientSettings,
  Stage8EscalationOutput,
} from '../types/claim';
import { scanForbiddenTermsInText } from './guardrails';

export function isValidEmail(value: string | null | undefined): boolean {
  if (!value) return false;
  const clean = value.trim();
  if (!clean || clean.length > 254 || /[\r\n<>]/.test(clean)) return false;
  return /^[^\s@,;<>]+@[^\s@.,;<>]+(?:\.[^\s@.,;<>]+)+$/.test(clean);
}

export function resolveNotificationRecipients(
  escalation: Stage8EscalationOutput | null,
  settings: RecipientSettings,
): { to: string; cc: string | null; routeLabel: string } {
  const route = escalation?.final_route ?? 'Standard officer';
  const defaultEmail = settings.defaultEmail.trim();

  let routeEmail = '';
  switch (route) {
    case 'Standard officer':
      routeEmail = settings.routeEmails.standardOfficer.trim();
      break;
    case 'Senior officer':
      routeEmail = settings.routeEmails.seniorOfficer.trim();
      break;
    case 'Empathy-trained specialist + Team Lead sign-off':
      routeEmail = settings.routeEmails.specialist.trim();
      break;
    case 'Legal team consult':
      routeEmail = settings.routeEmails.legalTeam.trim();
      break;
    case 'Manual processing (AI summary hidden)':
      routeEmail = defaultEmail;
      break;
  }

  const resolvedTo = routeEmail || defaultEmail;
  const teamLeadEmail = settings.routeEmails.teamLead.trim();
  const shouldCcLead = Boolean(
    escalation?.requires_team_lead_signoff &&
      teamLeadEmail &&
      teamLeadEmail.toLowerCase() !== resolvedTo.toLowerCase(),
  );

  return {
    to: resolvedTo,
    cc: shouldCcLead ? teamLeadEmail : null,
    routeLabel: route,
  };
}

const OVERVIEW_SYSTEM_INSTRUCTION = `You write a 2 to 3 sentence neutral factual overview of an insurance claim for an internal human claim reviewer email.
Strict rules:
- Use only the structured claim facts provided. Never invent details.
- Never include the customer's full raw statement or customer contact information.
- Strictly neutral language: NEVER use verdict or judgment words (approve, reject, accept, deny, genuine, fraudulent, suspicious, eligible, ineligible, valid claim, invalid claim, covered, not covered, payable, not payable, or any recommended settlement payout).
- State only what happened, the claimed context/amount if present, and why human review was routed.`;

const OVERVIEW_SCHEMA: Record<string, unknown> = {
  type: 'OBJECT',
  properties: {
    overview: {
      type: 'STRING',
      description: 'Exactly 2 to 3 neutral factual sentences for the reviewer.',
    },
  },
  required: ['overview'],
};

export function buildFallbackOverview(session: ActiveClaimSession): string {
  const s1 = session.stages.stage1_intake.data;
  const s3 = session.stages.stage3_facts.data;
  const s8 = session.stages.stage8_escalation.data;

  const claimType =
    s1?.claim_type?.value && s1.claim_type.value !== 'Not stated'
      ? s1.claim_type.value
      : 'insurance';
  const amount =
    s1?.amount_claimed_inr?.value && s1.amount_claimed_inr.value !== 'Not stated'
      ? s1.amount_claimed_inr.value
      : 'an unspecified amount';
  const oneLine =
    s3?.one_line_overview?.trim() ||
    s1?.what_happened?.value?.trim() ||
    `A ${claimType} claim dossier has been structured for review.`;
  const route = s8?.final_route ?? 'Standard officer';

  return `${oneLine} The stated amount is ${amount}. Deterministic escalation rules routed this dossier to "${route}" for human verification.`;
}

export async function generateClaimEmailOverview(
  session: ActiveClaimSession,
  useLiveGemini: boolean,
): Promise<string> {
  if (!useLiveGemini) {
    return buildFallbackOverview(session);
  }

  const s1 = session.stages.stage1_intake.data;
  const s2 = session.stages.stage2_triage.data;
  const s3 = session.stages.stage3_facts.data;
  const s4 = session.stages.stage4_documents.data;
  const s5 = session.stages.stage5_inconsistencies.data;
  const s7 = session.stages.stage7_qa.data;
  const s8 = session.stages.stage8_escalation.data;

  const structuredContext = JSON.stringify({
    claimId: session.claimId,
    claimType: s1?.claim_type?.value ?? 'Not stated',
    incidentDate: s1?.incident_date?.value ?? 'Not stated',
    incidentLocation: s1?.incident_location?.value ?? 'Not stated',
    amountClaimed: s1?.amount_claimed_inr?.value ?? 'Not stated',
    summaryFacts: s3?.facts?.slice(0, 5).map((f) => f.fact) ?? [],
    sensitivityLevel: s2?.sensitivity_level ?? 'low',
    complexityLevel: s2?.complexity_level ?? 'low',
    missingEssentialDocs:
      s4?.documents
        ?.filter((d) => d.priority === 'essential' && d.status === 'Not mentioned')
        .map((d) => d.name) ?? [],
    clarificationCount: s5?.flags?.length ?? 0,
    qaConfidence: s7?.overall_ai_confidence ?? 'Medium',
    escalationRoute: s8?.final_route ?? 'Standard officer',
    firedRules:
      s8?.rules.filter((r) => r.fired).map((r) => `${r.ruleId}: ${r.label}`) ?? [],
  });

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 14_000);
  try {
    const res = await fetch('/api/agent/run', {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        stageId: 'stage9_overview',
        systemInstruction: OVERVIEW_SYSTEM_INSTRUCTION,
        userContent: `Write a 2–3 sentence neutral reviewer overview from these structured outputs (no raw statement or customer contact info):\n${structuredContext}`,
        responseSchema: OVERVIEW_SCHEMA,
        timeoutMs: 14_000,
      }),
    });
    if (res.ok) {
      const raw = await res.text();
      if (raw.trim().startsWith('{')) {
        const json = JSON.parse(raw) as {
          ok?: boolean;
          data?: { overview?: string };
        };
        if (json?.ok && json.data?.overview?.trim()) {
          return json.data.overview.trim();
        }
      }
    }
  } catch {
    // Fall back to deterministic overview if network/LLM timeout occurs
  } finally {
    window.clearTimeout(timer);
  }

  return buildFallbackOverview(session);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildClaimDeepLink(claimId: string): string {
  if (typeof window === 'undefined') return '/';
  return `${window.location.origin}/?claimId=${encodeURIComponent(claimId)}`;
}

export function buildNotificationEmailContent(params: {
  session: ActiveClaimSession;
  overview: string;
}): {
  subject: string;
  plainBody: string;
  htmlBody: string;
} {
  const { session, overview } = params;
  const s1 = session.stages.stage1_intake.data;
  const s2 = session.stages.stage2_triage.data;
  const s3 = session.stages.stage3_facts.data;
  const s4 = session.stages.stage4_documents.data;
  const s5 = session.stages.stage5_inconsistencies.data;
  const s7 = session.stages.stage7_qa.data;
  const s8 = session.stages.stage8_escalation.data;

  const route = s8?.final_route ?? 'Standard officer';
  const subject = `[ClaimLens] Claim ${session.claimId} routed to ${route} — human review needed`;

  const submittedAt = new Date(session.startedAt).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const claimType = s1?.claim_type?.value ?? 'Not stated';
  const amountClaimed = s1?.amount_claimed_inr?.value ?? 'Not stated';

  const keyFacts = (s3?.facts ?? []).slice(0, 5);
  const sensitivityLevel = s2?.sensitivity_level ?? 'low';
  const complexityLevel = s2?.complexity_level ?? 'low';
  const signalsFound = [
    ...(s2?.sensitivity_signals ?? []).map((sig) => `Sensitivity: ${sig.signal}`),
    ...(s2?.complexity_signals ?? []).map((sig) => `Complexity: ${sig.signal}`),
  ];

  const missingEssentialDocs = (s4?.documents ?? []).filter(
    (doc) => doc.priority === 'essential' && doc.status === 'Not mentioned',
  );

  const clarificationFlags = s5?.flags ?? [];
  const faithfulnessText = s7?.auditor
    ? `${s7.auditor.faithfulness_score}/100`
    : 'N/A';
  const traceabilityText =
    s7 !== null && s7 !== undefined ? `${s7.traceability_pct}%` : 'N/A';
  const forbiddenFoundCount = s7?.forbidden_terms_found?.length ?? 0;

  const firedRules = (s8?.rules ?? []).filter((r) => r.fired);
  const claimUrl = buildClaimDeepLink(session.claimId);

  // Plain text version (same 12 sections in order)
  const plainLines: string[] = [
    'AI-generated summary. Verify before use. The AI has not recommended any outcome.',
    '',
    'CLAIM DETAILS',
    `Claim ID: ${session.claimId}`,
    `Submitted: ${submittedAt}`,
    `Claim Type: ${claimType}`,
    `Amount Claimed (INR): ${amountClaimed}`,
    '',
    'OVERVIEW',
    overview,
    '',
    'KEY FACTS (UP TO 5)',
    ...(keyFacts.length > 0
      ? keyFacts.map(
          (f, i) => `${i + 1}. ${f.fact}\n   Quote: "${f.source_quote}"`,
        )
      : ['No structured facts available.']),
    '',
    'SENSITIVITY & COMPLEXITY',
    `Sensitivity Level: ${sensitivityLevel}`,
    `Complexity Level: ${complexityLevel}`,
    ...(signalsFound.length > 0
      ? signalsFound.map((s) => `- ${s}`)
      : ['- No special sensitivity or complexity signals detected']),
    '',
    'MISSING ESSENTIAL DOCUMENTS (NOT MENTIONED)',
    ...(missingEssentialDocs.length > 0
      ? missingEssentialDocs.map((d) => `- ${d.name} (${d.why_needed})`)
      : ['None — all essential documents were mentioned.']),
    '',
    'POINTS NEEDING CLARIFICATION',
    ...(clarificationFlags.length > 0
      ? clarificationFlags.map(
          (fl) =>
            `- [${fl.severity.toUpperCase()}] ${fl.type}: ${fl.clarification_question}`,
        )
      : ['None found']),
    '',
    'AI QUALITY CHECK (STAGE 7)',
    `Faithfulness Score: ${faithfulnessText}`,
    `Quote Traceability: ${traceabilityText}`,
    `Forbidden Terms Found: ${forbiddenFoundCount}`,
    '',
    'ESCALATION RESULT (STAGE 8)',
    ...(firedRules.length > 0
      ? firedRules.map((r) => `- ${r.ruleId} (${r.label}): ${r.triggerReason}`)
      : ['- No escalation triggers fired']),
    `Final Route: ${route}`,
    'No rule approves or rejects a claim.',
    '',
    'NEXT STEP FOR REVIEWER',
    'Open ClaimLens, verify every fact against the original statement and complete the review checklist.',
    `Open Claim in ClaimLens: ${claimUrl}`,
    '',
    '---',
    'Sent automatically by ClaimLens after the escalation engine. Demo data only.',
  ];

  const htmlBody = buildHtmlEmailBody({
    claimId: session.claimId,
    submittedAt,
    claimType,
    amountClaimed,
    overview,
    keyFacts,
    sensitivityLevel,
    complexityLevel,
    signalsFound,
    missingEssentialDocs,
    clarificationFlags,
    faithfulnessText,
    traceabilityText,
    forbiddenFoundCount,
    firedRules,
    route,
    claimUrl,
  });

  return {
    subject,
    plainBody: plainLines.join('\n'),
    htmlBody,
  };
}

export function buildHtmlEmailFromPlainText(params: {
  session: ActiveClaimSession;
  plainBody: string;
}): string {
  const claimUrl = buildClaimDeepLink(params.session.claimId);
  const paragraphs = params.plainBody
    .split('\n')
    .map((line) =>
      line.trim()
        ? `<p style="margin:0 0 8px 0;font-size:14px;line-height:1.55;color:#E4E4E7;">${escapeHtml(line)}</p>`
        : '<div style="height:8px;"></div>',
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background-color:#09090B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#09090B;padding:20px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background-color:#111115;border:1px solid #27272A;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="padding:14px 20px;background-color:#451A03;border-bottom:1px solid #B45309;color:#FDE68A;font-size:13px;font-weight:600;">
              AI-generated summary. Verify before use. The AI has not recommended any outcome.
            </td>
          </tr>
          <tr>
            <td style="padding:20px;">
              ${paragraphs}
              <div style="margin-top:20px;">
                <a href="${escapeHtml(claimUrl)}" style="display:inline-block;padding:12px 20px;background-color:#F59E0B;color:#09090B;text-decoration:none;font-size:14px;font-weight:700;border-radius:8px;">
                  Open Claim in ClaimLens
                </a>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 20px;border-top:1px solid #27272A;color:#A1A1AA;font-size:12px;">
              Sent automatically by ClaimLens after the escalation engine. Demo data only.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildHtmlEmailBody(params: {
  claimId: string;
  submittedAt: string;
  claimType: string;
  amountClaimed: string;
  overview: string;
  keyFacts: Array<{ fact: string; source_quote: string }>;
  sensitivityLevel: string;
  complexityLevel: string;
  signalsFound: string[];
  missingEssentialDocs: Array<{ name: string; why_needed: string }>;
  clarificationFlags: Array<{
    severity: string;
    type: string;
    clarification_question: string;
  }>;
  faithfulnessText: string;
  traceabilityText: string;
  forbiddenFoundCount: number;
  firedRules: Array<{ ruleId: string; label: string; triggerReason: string }>;
  route: string;
  claimUrl: string;
}): string {
  const factItems =
    params.keyFacts.length > 0
      ? params.keyFacts
          .map(
            (f) => `
          <li style="margin:0 0 10px 0;color:#F4F4F5;font-size:14px;line-height:1.5;">
            <div>${escapeHtml(f.fact)}</div>
            <div style="margin-top:3px;color:#A1A1AA;font-size:13px;font-style:italic;">&ldquo;${escapeHtml(
              f.source_quote,
            )}&rdquo;</div>
          </li>`,
          )
          .join('')
      : '<li style="color:#A1A1AA;font-size:14px;">No structured facts available.</li>';

  const signalItems =
    params.signalsFound.length > 0
      ? params.signalsFound
          .map(
            (sig) =>
              `<li style="margin:0 0 5px 0;color:#E4E4E7;font-size:13px;">${escapeHtml(
                sig,
              )}</li>`,
          )
          .join('')
      : '<li style="color:#A1A1AA;font-size:13px;">No special sensitivity or complexity signals detected.</li>';

  const missingDocItems =
    params.missingEssentialDocs.length > 0
      ? params.missingEssentialDocs
          .map(
            (d) =>
              `<li style="margin:0 0 6px 0;color:#FDE68A;font-size:13px;"><strong>${escapeHtml(
                d.name,
              )}</strong> — <span style="color:#D4D4D8;">${escapeHtml(
                d.why_needed,
              )}</span></li>`,
          )
          .join('')
      : '<li style="color:#34D399;font-size:13px;">None — all essential documents were mentioned.</li>';

  const clarificationItems =
    params.clarificationFlags.length > 0
      ? params.clarificationFlags
          .map(
            (fl) => `
          <li style="margin:0 0 8px 0;color:#E4E4E7;font-size:13px;">
            <span style="display:inline-block;padding:2px 6px;border-radius:4px;background-color:#451A03;color:#FBBF24;font-size:11px;font-weight:700;text-transform:uppercase;">${escapeHtml(
              fl.severity,
            )}</span>
            <strong style="color:#FFFFFF;margin-left:6px;">${escapeHtml(fl.type)}:</strong>
            <div style="margin-top:3px;color:#D4D4D8;">${escapeHtml(
              fl.clarification_question,
            )}</div>
          </li>`,
          )
          .join('')
      : '<li style="color:#34D399;font-size:13px;">None found</li>';

  const firedRuleItems =
    params.firedRules.length > 0
      ? params.firedRules
          .map(
            (r) => `
          <li style="margin:0 0 6px 0;color:#FDE68A;font-size:13px;">
            <strong>${escapeHtml(r.ruleId)} (${escapeHtml(r.label)}):</strong>
            <span style="color:#F4F4F5;"> ${escapeHtml(r.triggerReason)}</span>
          </li>`,
          )
          .join('')
      : '<li style="color:#D4D4D8;font-size:13px;">No escalation triggers fired.</li>';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background-color:#09090B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#F4F4F5;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#09090B;padding:18px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background-color:#111115;border:1px solid #27272A;border-radius:14px;overflow:hidden;">
          <!-- 1. Top Banner -->
          <tr>
            <td style="padding:14px 20px;background-color:#451A03;border-bottom:1px solid #B45309;color:#FDE68A;font-size:13px;line-height:1.45;font-weight:600;">
              AI-generated summary. Verify before use. The AI has not recommended any outcome.
            </td>
          </tr>

          <!-- 2. Claim ID, Submission Time, Claim Type, Amount -->
          <tr>
            <td style="padding:18px 20px;border-bottom:1px solid #27272A;">
              <div style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#A1A1AA;margin-bottom:8px;">
                ClaimLens Reviewer Notification
              </div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
                <tr>
                  <td style="padding:6px 0;font-size:13px;color:#A1A1AA;width:42%;">Claim ID</td>
                  <td style="padding:6px 0;font-size:14px;color:#FFFFFF;font-weight:700;font-family:monospace;">${escapeHtml(
                    params.claimId,
                  )}</td>
                </tr>
                <tr>
                  <td style="padding:6px 0;font-size:13px;color:#A1A1AA;">Submitted</td>
                  <td style="padding:6px 0;font-size:13px;color:#E4E4E7;">${escapeHtml(
                    params.submittedAt,
                  )}</td>
                </tr>
                <tr>
                  <td style="padding:6px 0;font-size:13px;color:#A1A1AA;">Claim Type</td>
                  <td style="padding:6px 0;font-size:13px;color:#E4E4E7;font-weight:600;">${escapeHtml(
                    params.claimType,
                  )}</td>
                </tr>
                <tr>
                  <td style="padding:6px 0;font-size:13px;color:#A1A1AA;">Amount Claimed</td>
                  <td style="padding:6px 0;font-size:14px;color:#FBBF24;font-weight:700;font-family:monospace;">${escapeHtml(
                    params.amountClaimed,
                  )}</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- 3. Overview -->
          <tr>
            <td style="padding:18px 20px;border-bottom:1px solid #27272A;">
              <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#A1A1AA;margin-bottom:8px;">
                Overview
              </div>
              <p style="margin:0;font-size:14px;line-height:1.6;color:#F4F4F5;">
                ${escapeHtml(params.overview)}
              </p>
            </td>
          </tr>

          <!-- 4. Key Facts -->
          <tr>
            <td style="padding:18px 20px;border-bottom:1px solid #27272A;">
              <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#A1A1AA;margin-bottom:10px;">
                Key Facts (Stage 3)
              </div>
              <ol style="margin:0;padding-left:18px;">
                ${factItems}
              </ol>
            </td>
          </tr>

          <!-- 5. Sensitivity & Complexity -->
          <tr>
            <td style="padding:18px 20px;border-bottom:1px solid #27272A;">
              <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#A1A1AA;margin-bottom:10px;">
                Sensitivity &amp; Complexity (Stage 2)
              </div>
              <div style="margin-bottom:8px;font-size:13px;color:#FFFFFF;">
                Sensitivity: <strong style="text-transform:capitalize;color:${
                  params.sensitivityLevel === 'high' ? '#FBBF24' : '#F4F4F5'
                };">${escapeHtml(params.sensitivityLevel)}</strong>
                &nbsp;&nbsp;|&nbsp;&nbsp;
                Complexity: <strong style="text-transform:capitalize;">${escapeHtml(
                  params.complexityLevel,
                )}</strong>
              </div>
              <ul style="margin:0;padding-left:18px;">
                ${signalItems}
              </ul>
            </td>
          </tr>

          <!-- 6. Missing Documents -->
          <tr>
            <td style="padding:18px 20px;border-bottom:1px solid #27272A;">
              <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#A1A1AA;margin-bottom:10px;">
                Missing Essential Documents (Stage 4)
              </div>
              <ul style="margin:0;padding-left:18px;">
                ${missingDocItems}
              </ul>
            </td>
          </tr>

          <!-- 7. Points Needing Clarification -->
          <tr>
            <td style="padding:18px 20px;border-bottom:1px solid #27272A;">
              <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#A1A1AA;margin-bottom:10px;">
                Points Needing Clarification (Stage 5)
              </div>
              <ul style="margin:0;padding-left:18px;">
                ${clarificationItems}
              </ul>
            </td>
          </tr>

          <!-- 8. AI Quality Check -->
          <tr>
            <td style="padding:18px 20px;border-bottom:1px solid #27272A;">
              <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#A1A1AA;margin-bottom:10px;">
                AI Quality Check (Stage 7)
              </div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#18181D;border:1px solid #27272A;border-radius:10px;">
                <tr>
                  <td style="padding:12px;text-align:center;width:33%;">
                    <div style="font-size:11px;color:#A1A1AA;">Faithfulness</div>
                    <div style="margin-top:4px;font-size:16px;font-weight:700;font-family:monospace;color:#FFFFFF;">${escapeHtml(
                      params.faithfulnessText,
                    )}</div>
                  </td>
                  <td style="padding:12px;text-align:center;width:33%;border-left:1px solid #27272A;border-right:1px solid #27272A;">
                    <div style="font-size:11px;color:#A1A1AA;">Traceability</div>
                    <div style="margin-top:4px;font-size:16px;font-weight:700;font-family:monospace;color:#FFFFFF;">${escapeHtml(
                      params.traceabilityText,
                    )}</div>
                  </td>
                  <td style="padding:12px;text-align:center;width:33%;">
                    <div style="font-size:11px;color:#A1A1AA;">Forbidden Terms</div>
                    <div style="margin-top:4px;font-size:16px;font-weight:700;font-family:monospace;color:${
                      params.forbiddenFoundCount > 0 ? '#FBBF24' : '#34D399'
                    };">${params.forbiddenFoundCount}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- 9. Escalation Result -->
          <tr>
            <td style="padding:18px 20px;border-bottom:1px solid #27272A;background-color:#141418;">
              <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#FBBF24;margin-bottom:10px;">
                Escalation Result (Stage 8)
              </div>
              <div style="margin-bottom:10px;padding:10px 12px;border-radius:8px;border:1px solid #B45309;background-color:#451A03;font-size:14px;color:#FEF3C7;">
                Final Route: <strong>${escapeHtml(params.route)}</strong>
              </div>
              <ul style="margin:0 0 10px 0;padding-left:18px;">
                ${firedRuleItems}
              </ul>
              <div style="font-size:12px;font-weight:600;color:#A1A1AA;">
                No rule approves or rejects a claim.
              </div>
            </td>
          </tr>

          <!-- 10 & 11. Next Step & CTA Button -->
          <tr>
            <td style="padding:20px;">
              <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#A1A1AA;margin-bottom:8px;">
                Next Step for Reviewer
              </div>
              <p style="margin:0 0 16px 0;font-size:14px;line-height:1.55;color:#F4F4F5;">
                Open ClaimLens, verify every fact against the original statement and complete the review checklist.
              </p>
              <a href="${escapeHtml(
                params.claimUrl,
              )}" style="display:inline-block;padding:12px 22px;background-color:#FFFFFF;color:#09090B;text-decoration:none;font-size:14px;font-weight:700;border-radius:8px;">
                Open Claim in ClaimLens
              </a>
            </td>
          </tr>

          <!-- 12. Footer -->
          <tr>
            <td style="padding:14px 20px;border-top:1px solid #27272A;background-color:#0D0D11;color:#71717A;font-size:12px;">
              Sent automatically by ClaimLens after the escalation engine. Demo data only.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Runs Stage 7 forbidden-word guardrails across subject and email text.
 * Strips the mandatory fixed governance disclaimer sentence so it never
 * self-triggers while blocking any forbidden verdict words inside content or edits.
 */
export function scanEmailForGuardrails(
  subject: string,
  plainBody: string,
): Array<{ term: string; snippet: string }> {
  const sanitizedPlain = plainBody.replace(
    /No rule approves or rejects a claim\.?/gi,
    '',
  );
  return scanForbiddenTermsInText(`${subject}\n${sanitizedPlain}`);
}

export function buildGmailComposeFallbackUrl(params: {
  to: string;
  cc?: string | null;
  subject: string;
  plainBody: string;
}): string {
  const query = new URLSearchParams({
    view: 'cm',
    fs: '1',
    to: params.to,
    su: params.subject,
    body: params.plainBody.slice(0, 1800),
  });
  if (params.cc) {
    query.set('cc', params.cc);
  }
  return `https://mail.google.com/mail/?${query.toString()}`;
}

export function buildMailtoFallbackUrl(params: {
  to: string;
  cc?: string | null;
  subject: string;
  plainBody: string;
}): string {
  const query = new URLSearchParams({
    subject: params.subject,
    body: params.plainBody.slice(0, 1800),
  });
  if (params.cc) {
    query.set('cc', params.cc);
  }
  return `mailto:${encodeURIComponent(params.to)}?${query.toString()}`;
}
