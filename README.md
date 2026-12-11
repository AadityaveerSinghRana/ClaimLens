# ClaimLens

**Human-in-the-Loop AI Claim Assistant for General Insurance in India**

> *AI prepares the evidence dossier; human officers make every decision.*

ClaimLens structures messy claimant narratives, voice notes and field photos across **9 auditable stages in under 2 minutes**, while Claim Officers and Team Leads keep **100% authority** over coverage, payouts and rejections.

---

## Why ClaimLens

Unconstrained AI is risky in claims: hallucinated facts, missed bereavement or distress cues, unauthorised "approved" or "rejected" verdicts, prompt injection hidden in claimant text, and unfair rejections. ClaimLens prepares evidence only. Humans decide.

## Safety guardrails

1. **Zero verdict language.** A deterministic scan blocks forbidden decision, eligibility and payout terms (approve, reject, fraudulent, covered, payable).
2. **Verbatim quote anchoring.** Every extracted fact must copy an exact contiguous substring of the claimant's text. If it is absent, the value is `"Not stated"` and the quote is `null`.
3. **Injection quarantine.** Claimant text is treated as untrusted data, and override attempts are flagged.
4. **Strict process boundary.** AI stops before coverage liability and settlement payout calculations.

## Features

- **Multimodal intake:** free-text and multilingual statements, live voice dictation (with a Voice Demo mode), and multi-format field photos checked in Round 1.
- **Live Agent Pipeline Arc:** real-time progress across all 9 stages (target ≤ 2m).
- **Statement Flip Card:** source testimony on the front, the 9-stage HITL path on the back.
- **Split Decision Desk:** mind-map graph or structured details on the left, a sticky **Human Review** panel with advisory AI suggestions on the right.
- **Quality Dashboard** with an interactive **AgentTrace** waterfall.
- **Prompt Library:** versioned prompts (v1 → v2), JSON schemas and change logs.
- **Two built-in demos:** Standard (≤ 2m) and Error Cost.

## The 9-round pipeline

| Round | Stage | What happens |
|---|---|---|
| R1 | Intake & Structuring | Structured fields plus verbatim quotes; pauses for a photo check when images are attached |
| R2 | Sensitivity & Complexity Triage 🔒 | Detects bereavement, distress or high complexity; Team Lead confirms the handling tier |
| R3 | Fact Summary *(parallel with R4)* | Atomic sourced facts and open unknowns; officers verify, edit (+1) or mark wrong (+5) |
| R4 | Missing Documents *(parallel with R3)* | Mentioned vs missing proofs: FIR, hospital bills, discharge summary, KYC |
| R5 | Inconsistency Review 🔒 | Neutral conflicts with benign explanations; officer marks Valid or False Flag (+2) |
| R6 | Next Actions | Verification and surveyor steps with owners and urgency |
| R7 | Deterministic QA & Auditor | Quote traceability (≥ 90%), forbidden-term hits (0), AI faithfulness score |
| R8 | Escalation Engine 🔒 | Fixed routing rules plus an interactive checklist before sign-off |
| R9 | Automated Mail Dispatch | Guardrail-checked neutral reviewer brief, sent after a cancellable 15-second countdown |

🔒 = human gate

## Deterministic escalation rules

Routing never depends on LLM guesses.

| Rule | Trigger | Route |
|---|---|---|
| 1 | High sensitivity | Empathy-trained specialist + Team Lead sign-off |
| 2 | Claimed amount > ₹5,00,000 | Senior officer |
| 3 | High severity, or ≥ 3 inconsistency flags | Senior review + Team Lead sign-off |
| 4 | Faithfulness < 70, traceability < 90%, or forbidden-term hit | AI summary hidden; manual processing forced |
| 5 | Prompt injection detected | Security flag; AI output treated as unreliable |
| 6 | Police, FIR, legal or third-party involvement | Legal team consult |
| 7 | None of Rules 1–6 fired | Standard officer route |

The **Bullseye Completion Gate** stays red while any R1–R9 check is incomplete and turns green only when all stages and human confirmations pass.

## Quality targets

| Metric | Target |
|---|---|
| Fact accuracy | ≥ 95% |
| Hallucination rate | ≤ 2% |
| Quote traceability | ≥ 90% |
| Forbidden terms | 0 |
| Flag precision | ≥ 80% |

**Weighted Error Cost**

```
Cost = 5 × (hallucinated facts + untraceable quotes)
     + 5 × missed sensitivity signals
     + 3 × missed inconsistencies
     + 2 × false flags
     + 1 × minor edits
```

**Demos**
- **Demo 1, Standard (≤ 2m):** a clean pass with zero error cost and the 15-second automated mail flow.
- **Demo 2, Error Cost:** a pre-seeded hit-and-run injury audit totalling **21 points** (wrong fact + untraceable quote = 10, missed hardship signal = 5, missed repair-date inconsistency = 3, false flag = 2, minor edit = 1).

## Tech stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Backend:** Express proxy (keeps `GEMINI_API_KEY` server-side)
- **AI:** `@google/genai` with strict JSON response schemas
- **Data and delivery:** Supabase (review queue routing, recipient settings, Edge Function) and Resend (automated email)
- **Local storage:** audit logs and quality records in the browser (`localStorage`)

## Getting started

> Adjust these steps to match your repo.

```bash
# 1. Clone and install
git clone <your-repo-url>
cd claimlens
npm install

# 2. Configure environment
cp .env.example .env
# then fill in the values below

# 3. Run in development
npm run dev
```

### Environment variables

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Gemini API key (used by the Express proxy only, never exposed to the browser) |
| `SUPABASE_URL` | Supabase project URL *(name may differ in your setup)* |
| `SUPABASE_ANON_KEY` | Supabase public key *(name may differ in your setup)* |
| `RESEND_API_KEY` | Resend key used by the Supabase Edge Function *(name may differ in your setup)* |

## Responsible use

- ClaimLens prepares evidence; it does not approve, reject or price claims.
- Regulatory alignment (IRDAI) is a design intent. Formal review remains with the insurer's compliance team.
- Audit logs and quality records are stored in browser `localStorage`. Multi-officer deployments would need a server-side store.
- Validate the quality targets on real claim samples before going live.

## License

Add your license here.
