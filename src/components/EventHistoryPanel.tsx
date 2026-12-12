import React from 'react';
import { formatClock, getDisplayName } from '../core/matchEngine';
import type { MatchState } from '../core/types';

interface EventHistoryPanelProps {
  match: MatchState;
}

export const EventHistoryPanel: React.FC<EventHistoryPanelProps> = ({ match }) => {
  const reversed = [...match.events].reverse();
  const akaLabel = getDisplayName(match.akaName, 'aka');
  const aoLabel = getDisplayName(match.aoName, 'ao');

  if (reversed.length === 0) {
    return (
      <div className="rounded-lg border border-[#252A34] bg-[#16191F] px-5 py-7 text-center">
        <p className="text-sm font-medium text-[#CBD5E1]">
          No events recorded in Match #{match.matchNumber} yet.
        </p>
        <p className="mt-1 text-xs text-[#8C96A8]">
          Score with +1, +2, or +3 buttons, or press 1–3 for AKA and 7–9 for AO.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-[#252A34] bg-[#16191F]">
      <div className="overflow-x-auto">
        <table className="w-full max-w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#252A34] text-xs font-medium text-[#8C96A8]">
              <th scope="col" className="px-4 py-2.5">
                Side
              </th>
              <th scope="col" className="px-4 py-2.5">
                Action
              </th>
              <th scope="col" className="px-4 py-2.5 text-right">
                Match Time
              </th>
              <th scope="col" className="px-4 py-2.5 text-right">
                Resulting Score
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#20252F]">
            {reversed.map((ev) => {
              const isAka = ev.side === 'aka';
              const sideTitle = isAka ? `AKA · ${akaLabel}` : `AO · ${aoLabel}`;
              return (
                <tr key={ev.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-2.5 font-medium whitespace-nowrap">
                    <span className={isAka ? 'text-[#F87171]' : 'text-[#60A5FA]'}>
                      {sideTitle}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-[#F3F5F8] whitespace-nowrap">
                    {ev.kind === 'score' ? (
                      <span className="font-semibold tabular-nums">
                        +{ev.points}{' '}
                        <span className="font-normal text-[#8C96A8]">
                          {ev.points === 1 ? 'Yuko' : ev.points === 2 ? 'Waza-ari' : 'Ippon'}
                        </span>
                      </span>
                    ) : (
                      <span className="text-[#FBBF24]">
                        {ev.category} Penalty #{ev.level}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right text-[#CBD5E1] tabular-nums whitespace-nowrap">
                    {formatClock(ev.matchTimeMs)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-semibold text-[#F3F5F8] tabular-nums whitespace-nowrap">
                    {ev.kind === 'score' ? (
                      <span>
                        <span className="text-[#FCA5A5]">{ev.resultingAka}</span>
                        <span className="mx-1.5 text-[#566070]">–</span>
                        <span className="text-[#93C5FD]">{ev.resultingAo}</span>
                      </span>
                    ) : (
                      <span className="text-xs font-normal text-[#8C96A8]">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
