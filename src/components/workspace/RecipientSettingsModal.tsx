import React, { useEffect, useState } from 'react';
import { Mail, Save, X } from 'lucide-react';
import { RecipientSettings } from '../../types/claim';
import { isValidEmail } from '../../utils/emailTemplate';

interface RecipientSettingsModalProps {
  open: boolean;
  settings: RecipientSettings;
  supabaseConnected: boolean;
  onClose: () => void;
  onSave: (next: RecipientSettings) => void;
}

export const RecipientSettingsModal: React.FC<RecipientSettingsModalProps> = ({
  open,
  settings,
  supabaseConnected,
  onClose,
  onSave,
}) => {
  const [form, setForm] = useState<RecipientSettings>(settings);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setForm(settings);
      setErrorMsg(null);
    }
  }, [open, settings]);

  if (!open) return null;

  const updateRouteEmail = (
    key: keyof RecipientSettings['routeEmails'],
    value: string,
  ) => {
    setForm((prev) => ({
      ...prev,
      routeEmails: {
        ...prev.routeEmails,
        [key]: value,
      },
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(form.defaultEmail)) {
      setErrorMsg('Please enter a valid default recipient email address.');
      return;
    }

    const optionalFields: Array<[string, string]> = [
      ['Standard officer email', form.routeEmails.standardOfficer],
      ['Senior officer email', form.routeEmails.seniorOfficer],
      ['Empathy-trained specialist email', form.routeEmails.specialist],
      ['Legal team email', form.routeEmails.legalTeam],
      ['Team Lead CC email', form.routeEmails.teamLead],
    ];
    for (const [label, val] of optionalFields) {
      if (val.trim() && !isValidEmail(val)) {
        setErrorMsg(`${label} is not a valid email address.`);
        return;
      }
    }

    onSave({
      defaultEmail: form.defaultEmail.trim(),
      routeEmails: {
        standardOfficer: form.routeEmails.standardOfficer.trim(),
        seniorOfficer: form.routeEmails.seniorOfficer.trim(),
        specialist: form.routeEmails.specialist.trim(),
        legalTeam: form.routeEmails.legalTeam.trim(),
        teamLead: form.routeEmails.teamLead.trim(),
      },
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Notification recipient settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-2xl md:rounded-[2rem] border border-[#FFFFFF]/18 bg-[#111111] p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-[#FFFFFF]/14 pb-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg border border-[#EDA97E]/45 bg-[#0B0B0B] text-[#EDA97E]">
              <Mail className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#FFFFFF]">
                Reviewer Notification Recipients
              </h2>
              <p className="text-xs text-[#A3A3A3]">
                Set reviewer emails once. Stage 9 selects the recipient from Stage 8&apos;s route.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-full p-1.5 text-[#A3A3A3] hover:bg-[#1A1A1A] hover:text-[#FFFFFF]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label
              htmlFor="settings-default-email"
              className="block font-semibold text-[#FFFFFF] mb-1.5"
            >
              Default recipient email <span className="text-[#EDA97E]">*</span>
            </label>
            <input
              id="settings-default-email"
              type="email"
              required
              value={form.defaultEmail}
              onChange={(e) => {
                setErrorMsg(null);
                setForm((prev) => ({ ...prev, defaultEmail: e.target.value }));
              }}
              placeholder="claims-desk@insurer.example"
              className="w-full rounded-lg border border-[#FFFFFF]/18 bg-[#0B0B0B] px-3 h-9 text-xs text-[#FFFFFF] placeholder:text-[#A3A3A3]/65 focus:border-[#FFFFFF]/55 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-[#A3A3A3]">
              Used when the selected escalation route has no specific email set, or when R4 routes to manual processing.
            </p>
          </div>

          <div className="border-t border-[#FFFFFF]/14 pt-3.5 space-y-3">
            <div className="text-[11px] font-sans uppercase tracking-[0.18em] text-[#A3A3A3]">
              Optional Route-Specific Emails
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="settings-standard-officer"
                  className="block font-medium text-[#FFFFFF] mb-1"
                >
                  Standard officer
                </label>
                <input
                  id="settings-standard-officer"
                  type="email"
                  value={form.routeEmails.standardOfficer}
                  onChange={(e) => {
                    setErrorMsg(null);
                    updateRouteEmail('standardOfficer', e.target.value);
                  }}
                  placeholder="standard-officer@insurer.example"
                  className="w-full rounded-lg border border-[#FFFFFF]/18 bg-[#0B0B0B] px-3 h-9 text-xs text-[#FFFFFF] placeholder:text-[#A3A3A3]/65 focus:border-[#FFFFFF]/55 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-senior-officer"
                  className="block font-medium text-[#FFFFFF] mb-1"
                >
                  Senior officer
                </label>
                <input
                  id="settings-senior-officer"
                  type="email"
                  value={form.routeEmails.seniorOfficer}
                  onChange={(e) => {
                    setErrorMsg(null);
                    updateRouteEmail('seniorOfficer', e.target.value);
                  }}
                  placeholder="senior-officer@insurer.example"
                  className="w-full rounded-lg border border-[#FFFFFF]/18 bg-[#0B0B0B] px-3 h-9 text-xs text-[#FFFFFF] placeholder:text-[#A3A3A3]/65 focus:border-[#FFFFFF]/55 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-specialist"
                  className="block font-medium text-[#FFFFFF] mb-1"
                >
                  Empathy-trained specialist
                </label>
                <input
                  id="settings-specialist"
                  type="email"
                  value={form.routeEmails.specialist}
                  onChange={(e) => {
                    setErrorMsg(null);
                    updateRouteEmail('specialist', e.target.value);
                  }}
                  placeholder="specialist-care@insurer.example"
                  className="w-full rounded-lg border border-[#FFFFFF]/18 bg-[#0B0B0B] px-3 h-9 text-xs text-[#FFFFFF] placeholder:text-[#A3A3A3]/65 focus:border-[#FFFFFF]/55 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-legal-team"
                  className="block font-medium text-[#FFFFFF] mb-1"
                >
                  Legal team
                </label>
                <input
                  id="settings-legal-team"
                  type="email"
                  value={form.routeEmails.legalTeam}
                  onChange={(e) => {
                    setErrorMsg(null);
                    updateRouteEmail('legalTeam', e.target.value);
                  }}
                  placeholder="legal-consult@insurer.example"
                  className="w-full rounded-lg border border-[#FFFFFF]/18 bg-[#0B0B0B] px-3 h-9 text-xs text-[#FFFFFF] placeholder:text-[#A3A3A3]/65 focus:border-[#FFFFFF]/55 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="settings-team-lead"
                className="block font-medium text-[#FFFFFF] mb-1"
              >
                Team Lead (auto-CC&apos;d whenever R1 or R3 fires)
              </label>
              <input
                id="settings-team-lead"
                type="email"
                value={form.routeEmails.teamLead}
                onChange={(e) => {
                  setErrorMsg(null);
                  updateRouteEmail('teamLead', e.target.value);
                }}
                placeholder="team-lead@insurer.example"
                className="w-full rounded-lg border border-[#FFFFFF]/18 bg-[#0B0B0B] px-3 h-9 text-xs text-[#FFFFFF] placeholder:text-[#A3A3A3]/65 focus:border-[#FFFFFF]/55 focus:outline-none"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-[#F07167]/60 bg-[#F07167]/12 px-3 py-2 text-[#F07167] font-medium">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#FFFFFF]/14 pt-3.5">
            <span className="text-[11px] text-[#A3A3A3]">
              Saved in {supabaseConnected ? 'localStorage & Supabase' : 'localStorage'}. Never emailed to claimants.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[#FFFFFF]/18 bg-[#1A1A1A] px-4 h-9 text-xs font-medium text-[#FFFFFF] hover:bg-[#FFFFFF]/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFFFF] text-[#080808] px-4 h-9 text-xs font-semibold hover:bg-[#FFFFFF]/90 transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                Save Recipients
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
