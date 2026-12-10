import React, { useState } from 'react';
import { AlertTriangle, UserCheck } from 'lucide-react';
import {
  PROCESS_MAP_ROWS,
  ProcessStageRow,
} from '../../data/processAndComparison';

function suitabilityStyle(suitability: ProcessStageRow['aiSuitability']): string {
  switch (suitability) {
    case 'High':
      return 'border-[#FFFFFF] bg-[#FFFFFF] text-[#080808]';
    case 'Medium-High':
      return 'border-[#FFFFFF]/30 bg-[#1A1A1A] text-[#FFFFFF]';
    case 'Medium':
      return 'border-[#FFFFFF]/20 bg-[#0B0B0B] text-[#A3A3A3]';
    case 'Low':
    case 'None':
      return 'border-[#EDA97E]/50 bg-[#EDA97E]/12 text-[#EDA97E]';
  }
}

export const ProcessMapScreen: React.FC = () => {
  const [selectedStep, setSelectedStep] = useState<number>(2);

  const selectedStage =
    PROCESS_MAP_ROWS.find((row) => row.step === selectedStep) ??
    PROCESS_MAP_ROWS[1];

  return (
    <div className="space-y-8">

      {/* Selected Step Governance Inspector */}
      <div
        className={`rounded-2xl md:rounded-[2rem] p-6 sm:p-8 bg-[#111111] transition-colors ${
          selectedStage.humanJudgementMandatory
            ? 'border border-[#EDA97E]/50'
            : 'border border-[#FFFFFF]/14'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#A3A3A3] tabular-nums">
              <span>Step {selectedStage.step} of {PROCESS_MAP_ROWS.length}</span>
              <span aria-hidden="true">·</span>
              <span>Owner: {selectedStage.decisionOwner}</span>
              <span aria-hidden="true">·</span>
              <span>AI Suitability: {selectedStage.aiSuitability}</span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#FFFFFF] flex items-center gap-2.5">
              {selectedStage.humanJudgementMandatory ? (
                <AlertTriangle className="w-5 h-5 text-[#EDA97E] shrink-0" />
              ) : (
                <UserCheck className="w-5 h-5 text-[#FFFFFF] shrink-0" />
              )}
              <span>{selectedStage.stage}</span>
            </h2>
          </div>

          {selectedStage.humanJudgementMandatory && (
            <span className="rounded-full border border-[#EDA97E]/50 bg-[#EDA97E]/12 px-3.5 py-1 text-xs font-medium text-[#EDA97E]">
              Human judgement mandatory
              {selectedStage.mandatoryScopeLabel
                ? ` (${selectedStage.mandatoryScopeLabel})`
                : ''}
            </span>
          )}
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-[#FFFFFF]/14 pt-6 text-sm">
          <div>
            <div className="text-[11px] uppercase tracking-[0.2em] text-[#A3A3A3]">
              AI Task
            </div>
            <p className="mt-2 text-[#FFFFFF] leading-relaxed">
              {selectedStage.aiTask}
            </p>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-[0.2em] font-semibold text-[#EDA97E]">
              Human Check
            </div>
            <p className="mt-2 text-[#FFFFFF] leading-relaxed">
              {selectedStage.humanCheck}
            </p>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-[0.2em] text-[#A3A3A3]">
              Governance Rationale
            </div>
            <p className="mt-2 text-[#A3A3A3] leading-relaxed">
              {selectedStage.why}
            </p>
          </div>
        </div>
      </div>

      {/* Detailed Process Table */}
      <div className="rounded-2xl md:rounded-[2rem] border border-[#FFFFFF]/14 bg-[#111111] overflow-hidden">
        <div className="px-6 py-5 border-b border-[#FFFFFF]/14 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-serif text-xl font-semibold text-[#FFFFFF]">
            Responsibility &amp; AI Suitability Matrix
          </h3>
          <span className="text-xs text-[#A3A3A3]">
            Select any row to inspect above
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#0B0B0B] border-b border-[#FFFFFF]/14 text-[#A3A3A3]">
                <th className="py-3.5 px-5 font-semibold">Stage</th>
                <th className="py-3.5 px-5 font-semibold">AI task</th>
                <th className="py-3.5 px-5 font-semibold">Human check</th>
                <th className="py-3.5 px-5 font-semibold">Decision owner</th>
                <th className="py-3.5 px-5 font-semibold">AI suitability</th>
                <th className="py-3.5 px-5 font-semibold">Why</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FFFFFF]/10">
              {PROCESS_MAP_ROWS.map((row) => {
                const isSelected = row.step === selectedStep;
                return (
                  <tr
                    key={row.step}
                    onClick={() => setSelectedStep(row.step)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#1D1D1D]'
                        : 'hover:bg-[#1A1A1A]/75'
                    }`}
                  >
                    <td className="py-3.5 px-5 font-semibold text-[#FFFFFF] whitespace-nowrap">
                      <div className="flex flex-col gap-1">
                        <span>
                          {row.step}. {row.stage}
                        </span>
                        {row.humanJudgementMandatory && (
                          <span className="text-[11px] font-medium text-[#EDA97E]">
                            Human judgement mandatory
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-5 text-[#FFFFFF]/85">{row.aiTask}</td>
                    <td className="py-3.5 px-5 text-[#FFFFFF]/85">{row.humanCheck}</td>
                    <td className="py-3.5 px-5 font-medium text-[#FFFFFF] whitespace-nowrap">
                      {row.decisionOwner}
                    </td>
                    <td className="py-3.5 px-5 whitespace-nowrap">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 font-medium ${suitabilityStyle(
                          row.aiSuitability,
                        )}`}
                      >
                        {row.aiSuitability}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-[#A3A3A3] max-w-md leading-relaxed">
                      {row.why}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
