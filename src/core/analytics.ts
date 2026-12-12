import type { MatchState, MatchSummary, PointValue, Side } from './types';

export interface ScoringFrequencyMetrics {
  totalScoringEvents: number;
  totalPoints: number;
  pointsPerMinute: number;
  avgPointsPerMatch: number;
  byPointValue: Record<PointValue, { total: number; aka: number; ao: number }>;
  byPhaseThird: {
    opening: number; // first 33% of elapsed/scheduled duration
    middle: number; // middle 33%
    closing: number; // final 33%
  };
  akaTotalPoints: number;
  aoTotalPoints: number;
}

export interface PenaltyBreakdownMetrics {
  totalPenalties: number;
  akaC1: number;
  akaC2: number;
  aoC1: number;
  aoC2: number;
  totalC1: number;
  totalC2: number;
  avgPenaltiesPerMatch: number;
  cleanMatchRate: number; // % of matches with 0 penalties
}

export interface DurationMetrics {
  totalElapsedMs: number;
  avgScheduledMs: number;
  avgElapsedMs: number;
  shortestElapsedMs: number;
  longestElapsedMs: number;
  timeoutFinishes: number;
  manualFinishes: number;
  timeoutRate: number;
}

export interface MatchAnalyticsReport {
  totalMatches: number;
  akaWins: number;
  aoWins: number;
  draws: number;
  scoring: ScoringFrequencyMetrics;
  penalties: PenaltyBreakdownMetrics;
  duration: DurationMetrics;
}

function countScoreBreakdown(events: MatchSummary['events']): Record<Side, Record<PointValue, number>> {
  const counts: Record<Side, Record<PointValue, number>> = {
    aka: { 1: 0, 2: 0, 3: 0 },
    ao: { 1: 0, 2: 0, 3: 0 },
  };
  for (const ev of events) {
    if (ev.kind === 'score') {
      counts[ev.side][ev.points] += 1;
    }
  }
  return counts;
}

export function computeMatchAnalytics(
  history: MatchSummary[],
  activeMatch?: MatchState | null,
  now: number = Date.now()
): MatchAnalyticsReport {
  // Include live active match only if explicitly passed AND has recorded activity and isn't already archived
  const items: Array<{
    durationMs: number;
    elapsedMs: number;
    akaScore: number;
    aoScore: number;
    akaPenalties: { C1: number; C2: number };
    aoPenalties: { C1: number; C2: number };
    result: 'aka' | 'ao' | 'draw' | null;
    finishReason: 'manual' | 'timeout' | null;
    events: MatchSummary['events'];
  }> = history.map((h) => ({
    durationMs: h.durationMs,
    elapsedMs: h.elapsedMs,
    akaScore: h.akaScore,
    aoScore: h.aoScore,
    akaPenalties: h.akaPenalties,
    aoPenalties: h.aoPenalties,
    result: h.result,
    finishReason: h.finishReason,
    events: h.events,
  }));

  if (
    activeMatch &&
    activeMatch.phase !== 'finished' &&
    activeMatch.events.length > 0 &&
    !history.some((h) => h.matchId === activeMatch.matchId)
  ) {
    const rem =
      activeMatch.phase === 'running' && activeMatch.deadlineMs !== null
        ? Math.max(0, activeMatch.deadlineMs - now)
        : activeMatch.remainingMs;
    items.push({
      durationMs: activeMatch.durationMs,
      elapsedMs: Math.max(0, activeMatch.durationMs - rem),
      akaScore: activeMatch.akaScore,
      aoScore: activeMatch.aoScore,
      akaPenalties: activeMatch.akaPenalties,
      aoPenalties: activeMatch.aoPenalties,
      result: null,
      finishReason: null,
      events: activeMatch.events,
    });
  }

  const byPointValue: Record<PointValue, { total: number; aka: number; ao: number }> = {
    1: { total: 0, aka: 0, ao: 0 },
    2: { total: 0, aka: 0, ao: 0 },
    3: { total: 0, aka: 0, ao: 0 },
  };
  const byPhaseThird = { opening: 0, middle: 0, closing: 0 };

  let totalScoringEvents = 0;
  let totalPoints = 0;
  let akaTotalPoints = 0;
  let aoTotalPoints = 0;

  let akaC1 = 0;
  let akaC2 = 0;
  let aoC1 = 0;
  let aoC2 = 0;
  let cleanMatches = 0;

  let totalScheduledMs = 0;
  let totalElapsedMs = 0;
  let shortestElapsedMs = Number.POSITIVE_INFINITY;
  let longestElapsedMs = 0;
  let timeoutFinishes = 0;
  let manualFinishes = 0;
  let akaWins = 0;
  let aoWins = 0;
  let draws = 0;

  for (const item of items) {
    if (item.result === 'aka') akaWins += 1;
    else if (item.result === 'ao') aoWins += 1;
    else if (item.result === 'draw') draws += 1;

    if (item.finishReason === 'timeout') timeoutFinishes += 1;
    else if (item.finishReason === 'manual') manualFinishes += 1;

    totalScheduledMs += item.durationMs;
    totalElapsedMs += item.elapsedMs;
    if (item.elapsedMs < shortestElapsedMs) shortestElapsedMs = item.elapsedMs;
    if (item.elapsedMs > longestElapsedMs) longestElapsedMs = item.elapsedMs;

    akaC1 += item.akaPenalties.C1;
    akaC2 += item.akaPenalties.C2;
    aoC1 += item.aoPenalties.C1;
    aoC2 += item.aoPenalties.C2;
    const matchPenalties =
      item.akaPenalties.C1 + item.akaPenalties.C2 + item.aoPenalties.C1 + item.aoPenalties.C2;
    if (matchPenalties === 0) cleanMatches += 1;

    for (const ev of item.events) {
      if (ev.kind === 'score') {
        totalScoringEvents += 1;
        totalPoints += ev.points;
        if (ev.side === 'aka') {
          akaTotalPoints += ev.points;
          byPointValue[ev.points].aka += 1;
        } else {
          aoTotalPoints += ev.points;
          byPointValue[ev.points].ao += 1;
        }
        byPointValue[ev.points].total += 1;

        const elapsedAtScore = Math.max(0, item.durationMs - ev.matchTimeMs);
        const progress = item.durationMs > 0 ? elapsedAtScore / item.durationMs : 0;
        if (progress < 1 / 3) byPhaseThird.opening += 1;
        else if (progress < 2 / 3) byPhaseThird.middle += 1;
        else byPhaseThird.closing += 1;
      }
    }
  }

  const count = items.length;
  const completedCount = timeoutFinishes + manualFinishes;
  const totalMinutes = totalElapsedMs / 60_000;
  const totalPenalties = akaC1 + akaC2 + aoC1 + aoC2;

  return {
    totalMatches: count,
    akaWins,
    aoWins,
    draws,
    scoring: {
      totalScoringEvents,
      totalPoints,
      pointsPerMinute: totalMinutes > 0 ? Number((totalPoints / totalMinutes).toFixed(2)) : 0,
      avgPointsPerMatch: count > 0 ? Number((totalPoints / count).toFixed(2)) : 0,
      byPointValue,
      byPhaseThird,
      akaTotalPoints,
      aoTotalPoints,
    },
    penalties: {
      totalPenalties,
      akaC1,
      akaC2,
      aoC1,
      aoC2,
      totalC1: akaC1 + aoC1,
      totalC2: akaC2 + aoC2,
      avgPenaltiesPerMatch: count > 0 ? Number((totalPenalties / count).toFixed(2)) : 0,
      cleanMatchRate: count > 0 ? Math.round((cleanMatches / count) * 100) : 0,
    },
    duration: {
      totalElapsedMs,
      avgScheduledMs: count > 0 ? Math.round(totalScheduledMs / count) : 0,
      avgElapsedMs: count > 0 ? Math.round(totalElapsedMs / count) : 0,
      shortestElapsedMs: count > 0 ? shortestElapsedMs : 0,
      longestElapsedMs: count > 0 ? longestElapsedMs : 0,
      timeoutFinishes,
      manualFinishes,
      timeoutRate: completedCount > 0 ? Math.round((timeoutFinishes / completedCount) * 100) : 0,
    },
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Mitigate CSV formula injection when opened in spreadsheet software
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportMatchesToCsv(
  history: MatchSummary[],
  report: MatchAnalyticsReport = computeMatchAnalytics(history)
): string {
  const headers = [
    'Match #',
    'Match ID',
    'Tournament Round',
    'AKA Athlete',
    'AO Athlete',
    'AKA Score',
    'AO Score',
    'Result',
    'Finish Reason',
    'AKA +1 (Yuko)',
    'AKA +2 (Waza-ari)',
    'AKA +3 (Ippon)',
    'AO +1 (Yuko)',
    'AO +2 (Waza-ari)',
    'AO +3 (Ippon)',
    'AKA C1 Penalties',
    'AKA C2 Penalties',
    'AO C1 Penalties',
    'AO C2 Penalties',
    'Scheduled Duration (s)',
    'Actual Duration (s)',
    'Points Per Minute',
    'Started At (ISO)',
    'Finished At (ISO)',
  ];

  const rows: string[][] = [headers];

  // Export oldest to newest or match order
  const ordered = [...history].reverse();
  for (const m of ordered) {
    const breakdown = countScoreBreakdown(m.events);
    const totalMatchPoints = m.akaScore + m.aoScore;
    const elapsedSec = Number((m.elapsedMs / 1000).toFixed(1));
    const scheduledSec = Number((m.durationMs / 1000).toFixed(1));
    const ppm =
      m.elapsedMs > 0 ? Number(((totalMatchPoints / m.elapsedMs) * 60_000).toFixed(2)) : 0;
    const resultLabel =
      m.result === 'aka'
        ? `${m.akaName} (AKA)`
        : m.result === 'ao'
          ? `${m.aoName} (AO)`
          : 'Draw';

    rows.push([
      String(m.matchNumber),
      m.matchId,
      m.bracketLink?.roundLabel ?? '',
      m.akaName,
      m.aoName,
      String(m.akaScore),
      String(m.aoScore),
      resultLabel,
      m.finishReason,
      String(breakdown.aka[1]),
      String(breakdown.aka[2]),
      String(breakdown.aka[3]),
      String(breakdown.ao[1]),
      String(breakdown.ao[2]),
      String(breakdown.ao[3]),
      String(m.akaPenalties.C1),
      String(m.akaPenalties.C2),
      String(m.aoPenalties.C1),
      String(m.aoPenalties.C2),
      String(scheduledSec),
      String(elapsedSec),
      String(ppm),
      m.startedAt ? new Date(m.startedAt).toISOString() : '',
      new Date(m.finishedAt).toISOString(),
    ]);
  }

  // Summary analytics block
  rows.push([]);
  rows.push(['Summary Analytics', 'Value']);
  rows.push(['Total Archived Matches', String(report.totalMatches)]);
  rows.push(['AKA Wins', String(report.akaWins)]);
  rows.push(['AO Wins', String(report.aoWins)]);
  rows.push(['Draws', String(report.draws)]);
  rows.push(['Total Points Scored', String(report.scoring.totalPoints)]);
  rows.push(['Points Per Minute', String(report.scoring.pointsPerMinute)]);
  rows.push(['Avg Points Per Match', String(report.scoring.avgPointsPerMatch)]);
  rows.push(['+1 (Yuko) Count', String(report.scoring.byPointValue[1].total)]);
  rows.push(['+2 (Waza-ari) Count', String(report.scoring.byPointValue[2].total)]);
  rows.push(['+3 (Ippon) Count', String(report.scoring.byPointValue[3].total)]);
  rows.push(['Total Penalties', String(report.penalties.totalPenalties)]);
  rows.push(['C1 Penalties', String(report.penalties.totalC1)]);
  rows.push(['C2 Penalties', String(report.penalties.totalC2)]);
  rows.push(['Clean Match Rate (%)', String(report.penalties.cleanMatchRate)]);
  rows.push(['Avg Actual Duration (s)', String((report.duration.avgElapsedMs / 1000).toFixed(1))]);
  rows.push(['Timeout Finishes', String(report.duration.timeoutFinishes)]);
  rows.push(['Manual Finishes', String(report.duration.manualFinishes)]);

  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}
