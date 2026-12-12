import React, { useMemo } from 'react';
import { Download } from 'lucide-react';
import { computeMatchAnalytics, exportMatchesToCsv } from '../core/analytics';
import { formatElapsedClock } from '../core/matchEngine';
import type { MatchState, MatchSummary, PointValue } from '../core/types';

interface MatchAnalyticsPanelProps {
  history: MatchSummary[];
  currentMatch: MatchState;
}

export const MatchAnalyticsPanel: React.FC<MatchAnalyticsPanelProps> = ({
  history,
  currentMatch,
}) => {
  const report = useMemo(
    () => computeMatchAnalytics(history, currentMatch),
    [history, currentMatch]
  );

  const handleExportCsv = () => {
    const archivedReport = computeMatchAnalytics(history);
    const csv = exportMatchesToCsv(history, archivedReport);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kumite-match-history-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const maxPointCount = Math.max(
    1,
    report.scoring.byPointValue[1].total,
    report.scoring.byPointValue[2].total,
    report.scoring.byPointValue[3].total
  );

  const maxThirdCount = Math.max(
    1,
    report.scoring.byPhaseThird.opening,
    report.scoring.byPhaseThird.middle,
    report.scoring.byPhaseThird.closing
  );

  const pointRows: ReadonlyArray<{ value: PointValue; label: string }> = [
    { value: 1, label: '+1 Yuko' },
    { value: 2, label: '+2 Waza-ari' },
    { value: 3, label: '+3 Ippon' },
  ];

  const timingRows = [
    { label: 'Opening Third', count: report.scoring.byPhaseThird.opening },
    { label: 'Middle Third', count: report.scoring.byPhaseThird.middle },
    { label: 'Closing Third', count: report.scoring.byPhaseThird.closing },
  ];

  return (
    <div className="rounded-lg border border-[#252A34] bg-[#16191F] p-4 sm:p-5">
      {/* Header + CSV Export Action */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#232833] pb-4">
        <div>
          <h2 className="text-base font-semibold text-[#F3F5F8]">Match Analytics</h2>
          <p className="mt-0.5 text-xs text-[#9BA6B8]">
            Scoring frequency, penalty breakdowns, and bout duration metrics across{' '}
            <span className="tabular-nums text-[#E5E9F0]">{history.length}</span> archived{' '}
            {history.length === 1 ? 'match' : 'matches'}
            {currentMatch.events.length > 0 && currentMatch.phase !== 'finished'
              ? ' (+ live match)'
              : ''}
            .
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={history.length === 0}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-[#323A49] bg-[#1E242E] px-3.5 py-2 text-xs font-semibold text-[#F3F5F8] transition-colors hover:border-[#4B566B] hover:bg-[#272F3C] disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
        >
          <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Export CSV</span>
        </button>
      </div>

      {report.totalMatches === 0 ? (
        <div className="py-8 text-center">
          <p className="text-sm font-medium text-[#CBD5E1]">No analytics data recorded yet.</p>
          <p className="mt-1 text-xs text-[#8C96A8]">
            Record points, penalties, or finish a match to populate scoring frequency, penalty breakdowns, and CSV exports.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-5">
          {/* Top KPI Summary Row */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-md border border-[#232833] bg-[#12151B] p-3">
              <p className="text-xs text-[#8C96A8]">Scoring Pace</p>
              <p className="mt-1 font-scoreboard text-3xl font-bold text-[#F3F5F8] tabular-nums">
                {report.scoring.pointsPerMinute}
              </p>
              <p className="text-[11px] text-[#9BA6B8]">points / min</p>
            </div>

            <div className="rounded-md border border-[#232833] bg-[#12151B] p-3">
              <p className="text-xs text-[#8C96A8]">Avg Score / Bout</p>
              <p className="mt-1 font-scoreboard text-3xl font-bold text-[#F3F5F8] tabular-nums">
                {report.scoring.avgPointsPerMatch}
              </p>
              <p className="text-[11px] text-[#9BA6B8] tabular-nums">
                AKA {report.scoring.akaTotalPoints} · AO {report.scoring.aoTotalPoints}
              </p>
            </div>

            <div className="rounded-md border border-[#232833] bg-[#12151B] p-3">
              <p className="text-xs text-[#8C96A8]">Avg Bout Duration</p>
              <p className="mt-1 font-scoreboard text-3xl font-bold text-[#F3F5F8] tabular-nums">
                {formatElapsedClock(report.duration.avgElapsedMs)}
              </p>
              <p className="text-[11px] text-[#9BA6B8] tabular-nums">
                Sched. {formatElapsedClock(report.duration.avgScheduledMs)}
              </p>
            </div>

            <div className="rounded-md border border-[#232833] bg-[#12151B] p-3">
              <p className="text-xs text-[#8C96A8]">Clean Match Rate</p>
              <p className="mt-1 font-scoreboard text-3xl font-bold text-[#F3F5F8] tabular-nums">
                {report.penalties.cleanMatchRate}%
              </p>
              <p className="text-[11px] text-[#9BA6B8] tabular-nums">
                {report.penalties.totalPenalties} total penalties
              </p>
            </div>
          </div>

          {/* 3-Column Detailed Breakdown Grid */}
          <div className="grid gap-4 lg:grid-cols-3">
            {/* Scoring Frequency by Technique */}
            <div className="rounded-md border border-[#232833] bg-[#12151B] p-4">
              <h3 className="text-xs font-semibold text-[#E5E9F0]">
                Scoring Frequency by Value
              </h3>
              <div className="mt-3 space-y-3">
                {pointRows.map((row) => {
                  const data = report.scoring.byPointValue[row.value];
                  const akaPct = (data.aka / maxPointCount) * 100;
                  const aoPct = (data.ao / maxPointCount) * 100;
                  return (
                    <div key={row.value}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#CBD5E1]">{row.label}</span>
                        <span className="tabular-nums text-[#9BA6B8]">
                          <span className="text-[#FCA5A5]">{data.aka}</span> /{' '}
                          <span className="text-[#93C5FD]">{data.ao}</span> ·{' '}
                          <strong className="text-[#F3F5F8]">{data.total}</strong>
                        </span>
                      </div>
                      <div className="mt-1.5 flex h-2 w-full overflow-hidden rounded-sm bg-[#1E232D]">
                        <div
                          className="h-full bg-[#DC2626]"
                          style={{ width: `${akaPct}%` }}
                        />
                        <div
                          className="h-full bg-[#2563EB]"
                          style={{ width: `${aoPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 border-t border-[#202530] pt-3">
                <h4 className="text-xs font-semibold text-[#E5E9F0]">
                  Scoring Timing Distribution
                </h4>
                <div className="mt-2.5 space-y-2">
                  {timingRows.map((t) => (
                    <div key={t.label} className="flex items-center gap-2 text-xs">
                      <span className="w-24 shrink-0 text-[#9BA6B8]">{t.label}</span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-[#1E232D]">
                        <div
                          className="h-full bg-[#94A3B8]"
                          style={{ width: `${(t.count / maxThirdCount) * 100}%` }}
                        />
                      </div>
                      <span className="w-6 text-right font-medium text-[#E5E9F0] tabular-nums">
                        {t.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Penalty Breakdown */}
            <div className="rounded-md border border-[#232833] bg-[#12151B] p-4">
              <h3 className="text-xs font-semibold text-[#E5E9F0]">Penalty Breakdown</h3>
              <dl className="mt-3 divide-y divide-[#1E232D] text-xs">
                <div className="flex items-center justify-between py-2">
                  <dt className="text-[#9BA6B8]">Category 1 (C1 — Contact)</dt>
                  <dd className="font-semibold text-[#F3F5F8] tabular-nums">
                    {report.penalties.totalC1}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-[#9BA6B8]">Category 2 (C2 — Non-Contact)</dt>
                  <dd className="font-semibold text-[#F3F5F8] tabular-nums">
                    {report.penalties.totalC2}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-[#FCA5A5]">AKA Penalties (C1 / C2)</dt>
                  <dd className="font-semibold text-[#F3F5F8] tabular-nums">
                    {report.penalties.akaC1} / {report.penalties.akaC2}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-[#93C5FD]">AO Penalties (C1 / C2)</dt>
                  <dd className="font-semibold text-[#F3F5F8] tabular-nums">
                    {report.penalties.aoC1} / {report.penalties.aoC2}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-[#9BA6B8]">Average per Match</dt>
                  <dd className="font-semibold text-[#F3F5F8] tabular-nums">
                    {report.penalties.avgPenaltiesPerMatch}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Match Duration & Outcomes */}
            <div className="rounded-md border border-[#232833] bg-[#12151B] p-4">
              <h3 className="text-xs font-semibold text-[#E5E9F0]">
                Duration &amp; Outcome Metrics
              </h3>
              <dl className="mt-3 divide-y divide-[#1E232D] text-xs">
                <div className="flex items-center justify-between py-2">
                  <dt className="text-[#9BA6B8]">Win / Draw Record</dt>
                  <dd className="font-semibold tabular-nums">
                    <span className="text-[#FCA5A5]">{report.akaWins} AKA</span>
                    <span className="mx-1.5 text-[#566070]">·</span>
                    <span className="text-[#93C5FD]">{report.aoWins} AO</span>
                    <span className="mx-1.5 text-[#566070]">·</span>
                    <span className="text-[#CBD5E1]">{report.draws} Draw</span>
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-[#9BA6B8]">Shortest Bout</dt>
                  <dd className="font-semibold text-[#F3F5F8] tabular-nums">
                    {formatElapsedClock(report.duration.shortestElapsedMs)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-[#9BA6B8]">Longest Bout</dt>
                  <dd className="font-semibold text-[#F3F5F8] tabular-nums">
                    {formatElapsedClock(report.duration.longestElapsedMs)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-[#9BA6B8]">Timeout Finishes</dt>
                  <dd className="font-semibold text-[#F3F5F8] tabular-nums">
                    {report.duration.timeoutFinishes} ({report.duration.timeoutRate}%)
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-[#9BA6B8]">Manual Finishes</dt>
                  <dd className="font-semibold text-[#F3F5F8] tabular-nums">
                    {report.duration.manualFinishes}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
