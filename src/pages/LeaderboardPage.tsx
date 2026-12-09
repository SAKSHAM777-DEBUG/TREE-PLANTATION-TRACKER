import {
  Award,
  Calendar,
  Camera,
  CheckSquare,
  ChevronRight,
  Droplets,
  Leaf,
  PlusCircle,
  Ruler,
  ShieldCheck,
  Sprout,
  Trophy,
  Users,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useTracker } from '../context/TrackerContext';
import { UserRole } from '../types/tracker';
import { formatShortDate, getTodayISO } from '../utils/dateUtils';
import {
  AchievementBadge,
  BadgeId,
  computeVolunteerLeaderboard,
  LeaderboardEntry,
  SCORE_WEIGHTS,
} from '../utils/leaderboardEngine';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'GL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function BadgeGlyph({
  id,
  unlocked,
  tier,
}: {
  id: BadgeId;
  unlocked: boolean;
  tier: AchievementBadge['tier'];
}) {
  const iconColor = !unlocked
    ? 'text-[var(--text-muted)]'
    : tier === 'gold'
    ? 'text-amber-600 dark:text-amber-300'
    : tier === 'silver'
    ? 'text-emerald-700 dark:text-emerald-300'
    : 'text-teal-700 dark:text-teal-300';

  const frameClass = !unlocked
    ? 'bg-[var(--bg-surface-subtle)] border-[var(--border-subtle)] opacity-60'
    : tier === 'gold'
    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300/80 dark:border-amber-700/70'
    : tier === 'silver'
    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300/80 dark:border-emerald-700/70'
    : 'bg-teal-50 dark:bg-teal-950/40 border-teal-300/80 dark:border-teal-700/70';

  const Icon =
    id === 'green-pioneer'
      ? Sprout
      : id === 'hydration-guardian'
      ? Droplets
      : id === 'care-champion'
      ? ShieldCheck
      : id === 'growth-tracker'
      ? Ruler
      : id === 'field-chronicler'
      ? Camera
      : id === 'task-finisher'
      ? CheckSquare
      : Award;

  return (
    <span
      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border shrink-0 ${frameClass}`}
      aria-hidden="true"
    >
      <Icon className={`h-4.5 w-4.5 ${iconColor}`} />
    </span>
  );
}

function RankMedal({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 font-mono text-xs font-bold tabular-nums shrink-0"
        title="1st Place"
      >
        #1
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 font-mono text-xs font-bold tabular-nums shrink-0"
        title="2nd Place"
      >
        #2
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-orange-100 dark:bg-orange-950/60 border border-orange-300 dark:border-orange-700 text-orange-800 dark:text-orange-200 font-mono text-xs font-bold tabular-nums shrink-0"
        title="3rd Place"
      >
        #3
      </span>
    );
  }
  return (
    <span className="inline-flex h-8 w-8 items-center justify-center font-mono text-xs font-semibold tabular-nums text-[var(--text-muted)] shrink-0">
      #{rank}
    </span>
  );
}

export function LeaderboardPage() {
  const {
    users,
    trees,
    zones,
    careVisits,
    growthLogs,
    photos,
    scheduledTasks,
    currentUser,
    navigate,
  } = useTracker();

  const currentMonth = getTodayISO().slice(0, 7);
  const [scope, setScope] = useState<'month' | 'all-time'>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const summary = useMemo(
    () =>
      computeVolunteerLeaderboard({
        users,
        trees,
        careVisits,
        growthLogs,
        photos,
        scheduledTasks,
        scope,
        monthKey: selectedMonth,
        roleFilter,
      }),
    [
      users,
      trees,
      careVisits,
      growthLogs,
      photos,
      scheduledTasks,
      scope,
      selectedMonth,
      roleFilter,
    ]
  );

  const activeContributor: LeaderboardEntry | null = useMemo(() => {
    if (summary.entries.length === 0) return null;
    if (selectedUserId) {
      const match = summary.entries.find((e) => e.user.id === selectedUserId);
      if (match) return match;
    }
    const selfEntry = summary.entries.find((e) => e.user.id === currentUser.id);
    return selfEntry || summary.entries[0];
  }, [summary.entries, selectedUserId, currentUser.id]);

  const currentUserEntry = useMemo(
    () => summary.entries.find((e) => e.user.id === currentUser.id) || null,
    [summary.entries, currentUser.id]
  );

  const podiumTopThree = summary.entries.slice(0, 3);
  const hasAnyPoints = summary.totalPoints > 0;

  return (
    <div className="space-y-6">
      {/* Header & Period Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Eco-Club Volunteer Leaderboard
          </h1>
          <p className="text-sm sm:text-[15px] text-[var(--text-muted)] mt-1">
            Rankings and monthly achievement badges earned from verified tree plantations, care visits, growth readings, and field photos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Scope Segmented Toggle */}
          <div
            className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-1"
            role="group"
            aria-label="Leaderboard timeframe"
          >
            <button
              type="button"
              onClick={() => setScope('month')}
              className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                scope === 'month'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs border border-[var(--border-subtle)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setScope('all-time')}
              className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                scope === 'all-time'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs border border-[var(--border-subtle)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              All-Time
            </button>
          </div>

          {scope === 'month' && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2">
              <Calendar
                className="h-4 w-4 text-[var(--accent-text)] shrink-0"
                aria-hidden="true"
              />
              <label htmlFor="leaderboard-month-select" className="sr-only">
                Select Month
              </label>
              <select
                id="leaderboard-month-select"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-transparent text-xs sm:text-sm font-semibold text-[var(--text-primary)] focus:outline-none [&>option]:bg-[var(--bg-surface)] [&>option]:text-[var(--text-primary)]"
              >
                {summary.availableMonths.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={() => navigate({ name: 'add-tree' })}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] transition-colors whitespace-nowrap shrink-0"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>Plant &amp; Earn +{SCORE_WEIGHTS.treePlanted} pts</span>
          </button>
        </div>
      </div>

      {/* Period Summary KPI Strip */}
      <section
        aria-label="Period contribution summary"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-4 sm:p-5">
          <p className="text-xs font-semibold text-[var(--text-muted)]">
            {summary.monthLabel} Eco Points
          </p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[var(--accent-text)]">
            {summary.totalPoints}
          </p>
          <p className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
            Across {summary.entries.length} active campus contributors
          </p>
        </div>

        <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-4 sm:p-5">
          <p className="text-xs font-semibold text-[var(--text-muted)]">
            Trees Planted
          </p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
            {summary.totalTreesPlanted}
          </p>
          <p className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
            +{SCORE_WEIGHTS.treePlanted} pts per verified sapling
          </p>
        </div>

        <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-4 sm:p-5">
          <p className="text-xs font-semibold text-[var(--text-muted)]">
            Field Care Visits
          </p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
            {summary.totalCareVisits}
          </p>
          <p className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
            {summary.totalTasksCompleted} scheduled tasks completed
          </p>
        </div>

        <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-4 sm:p-5">
          <p className="text-xs font-semibold text-[var(--text-muted)]">
            Badges Unlocked
          </p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-300">
            {summary.totalBadgesUnlocked}
          </p>
          <p className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
            {summary.totalGrowthLogs} growth logs · {summary.totalPhotosUploaded} photos
          </p>
        </div>
      </section>

      {/* Role Filter Bar & Current User Standing */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-1"
          role="group"
          aria-label="Filter contributors by role"
        >
          {(
            [
              { id: 'all', label: 'All Members' },
              { id: 'volunteer', label: 'Eco-Club Volunteers' },
              { id: 'gardener', label: 'Horticulture Staff' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRoleFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                roleFilter === tab.id
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs border border-[var(--border-subtle)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {currentUserEntry && (
          <div className="text-xs sm:text-sm text-[var(--text-secondary)] tabular-nums">
            Your standing:{' '}
            <span className="font-mono font-bold text-[var(--text-primary)]">
              #{currentUserEntry.rank}
            </span>{' '}
            <span aria-hidden="true">·</span>{' '}
            <span className="font-mono font-semibold text-[var(--accent-text)]">
              {currentUserEntry.points} pts
            </span>{' '}
            <span aria-hidden="true">·</span>{' '}
            <span>{currentUserEntry.tier.label}</span>
          </div>
        )}
      </div>

      {/* Empty State for Months with Zero Activity */}
      {!hasAnyPoints ? (
        <section className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-8 text-center space-y-4">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent-soft-border)] mx-auto">
            <Trophy className="h-6 w-6 text-[var(--accent-text)]" aria-hidden="true" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              No care or plantation activity in {summary.monthLabel}
            </h2>
            <p className="text-sm text-[var(--text-muted)]">
              Plant a new sapling, complete a scheduled watering task, or log a field inspection to claim the first {summary.monthLabel} Eco-Club badge.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => navigate({ name: 'add-tree' })}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] transition-colors whitespace-nowrap"
            >
              <Leaf className="h-4 w-4" aria-hidden="true" />
              <span>Register a Tree</span>
            </button>
            {scope === 'month' && (
              <button
                type="button"
                onClick={() => setScope('all-time')}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors whitespace-nowrap"
              >
                <span>View All-Time Standings</span>
              </button>
            )}
          </div>
        </section>
      ) : (
        <>
          {/* Focal Anchor: Top 3 Podium Showcase */}
          <section aria-label="Top contributors podium" className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {podiumTopThree.map((entry) => {
              const isSelected = activeContributor?.user.id === entry.user.id;
              const isSelf = entry.user.id === currentUser.id;
              const unlockedBadges = entry.badges.filter((b) => b.unlocked);

              return (
                <button
                  key={entry.user.id}
                  type="button"
                  onClick={() => setSelectedUserId(entry.user.id)}
                  className={`text-left bg-[var(--bg-surface)] rounded-2xl border p-5 transition-colors flex flex-col justify-between gap-4 focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] ${
                    isSelected
                      ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/25'
                      : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-11 w-11 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-soft-border)] flex items-center justify-center font-display text-sm font-bold text-[var(--accent-text)] shrink-0">
                          {getInitials(entry.user.name)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h2 className="text-base font-bold text-[var(--text-primary)] truncate">
                              {entry.user.name}
                            </h2>
                            {isSelf && (
                              <span className="text-xs font-semibold text-[var(--accent-text)] shrink-0">
                                · You
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[var(--text-muted)] truncate">
                            {entry.user.role === 'gardener'
                              ? 'Campus Gardener'
                              : 'Eco-Club Volunteer'}{' '}
                            · {entry.user.department}
                          </p>
                        </div>
                      </div>
                      <RankMedal rank={entry.rank} />
                    </div>

                    {/* Points & Level Progress */}
                    <div className="pt-2 border-t border-[var(--border-subtle)] flex items-baseline justify-between gap-2">
                      <div>
                        <span className="text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
                          {entry.points}
                        </span>
                        <span className="text-xs text-[var(--text-muted)] ml-1.5">
                          pts
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-[var(--accent-text)]">
                        {entry.tier.label}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="h-1.5 w-full rounded-full bg-[var(--bg-surface-subtle)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--accent-primary)]"
                          style={{ width: `${entry.tier.progressPct}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        {entry.tier.nextTierLabel && entry.tier.nextTierPoints
                          ? `${entry.tier.nextTierPoints - entry.points} pts to ${entry.tier.nextTierLabel}`
                          : 'Highest campus stewardship rank reached'}
                      </p>
                    </div>
                  </div>

                  {/* Key Metrics + Earned Badges */}
                  <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] tabular-nums">
                      <span>{entry.treesPlanted} planted</span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.careVisits} visits</span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.growthLogs} growth</span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.photosUploaded} photos</span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 overflow-hidden">
                        {unlockedBadges.length > 0 ? (
                          unlockedBadges.slice(0, 4).map((b) => (
                            <span key={b.id} title={`${b.title}: ${b.criteriaLabel}`}>
                              <BadgeGlyph
                                id={b.id}
                                unlocked={b.unlocked}
                                tier={b.tier}
                              />
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-[var(--text-muted)]">
                            No badges unlocked yet
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-mono font-semibold tabular-nums text-[var(--text-muted)] shrink-0">
                        {entry.unlockedBadgeCount}/{entry.badges.length} badges
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </section>

          {/* Main 2-Column Split: Full Standings Table + Active Contributor Badge Dossier */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Ranked Standings Table */}
            <section className="xl:col-span-7 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] overflow-hidden">
              <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[var(--text-primary)]">
                    {summary.monthLabel} Full Standings
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                    Select any contributor to inspect their monthly badges and recent campus trees.
                  </p>
                </div>
                <Users
                  className="h-5 w-5 text-[var(--text-muted)] shrink-0"
                  aria-hidden="true"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-xs font-semibold text-[var(--text-muted)]">
                      <th className="py-3 px-4">Rank</th>
                      <th className="py-3 px-4">Contributor</th>
                      <th className="py-3 px-3 text-right">Planted</th>
                      <th className="py-3 px-3 text-right">Care</th>
                      <th className="py-3 px-3 text-right">Growth</th>
                      <th className="py-3 px-3 text-right">Badges</th>
                      <th className="py-3 px-4 text-right">Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {summary.entries.map((entry) => {
                      const isSelected = activeContributor?.user.id === entry.user.id;
                      const isSelf = entry.user.id === currentUser.id;
                      return (
                        <tr
                          key={entry.user.id}
                          onClick={() => setSelectedUserId(entry.user.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[var(--accent-soft)]/50'
                              : 'hover:bg-[var(--bg-surface-hover)]'
                          }`}
                        >
                          <td className="py-3 px-4 font-mono text-xs font-bold tabular-nums text-[var(--text-primary)]">
                            #{entry.rank}
                          </td>
                          <td className="py-3 px-4 min-w-[180px]">
                            <div className="font-semibold text-[var(--text-primary)]">
                              {entry.user.name}
                              {isSelf && (
                                <span className="ml-1.5 text-xs font-semibold text-[var(--accent-text)]">
                                  · You
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[var(--text-muted)]">
                              {entry.tier.label} · {entry.distinctZones} zones · {entry.activeDays} active days
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-xs sm:text-sm tabular-nums text-[var(--text-primary)]">
                            {entry.treesPlanted}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-xs sm:text-sm tabular-nums text-[var(--text-primary)]">
                            {entry.careVisits}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-xs sm:text-sm tabular-nums text-[var(--text-primary)]">
                            {entry.growthLogs}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-xs sm:text-sm tabular-nums text-[var(--text-secondary)]">
                            {entry.unlockedBadgeCount}/{entry.badges.length}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-sm font-bold tabular-nums text-[var(--accent-text)]">
                            {entry.points}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Transparent Scoring Formula */}
              <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-xs text-[var(--text-muted)] flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                <span className="font-semibold text-[var(--text-secondary)]">
                  Scoring:
                </span>
                <span>Tree planted +{SCORE_WEIGHTS.treePlanted}</span>
                <span aria-hidden="true">·</span>
                <span>Care visit +{SCORE_WEIGHTS.careVisit}</span>
                <span aria-hidden="true">·</span>
                <span>Task bonus +{SCORE_WEIGHTS.taskCompletedBonus}</span>
                <span aria-hidden="true">·</span>
                <span>Growth log +{SCORE_WEIGHTS.growthLog}</span>
                <span aria-hidden="true">·</span>
                <span>Field photo +{SCORE_WEIGHTS.photoUploaded}</span>
              </div>
            </section>

            {/* Selected Contributor Monthly Achievement Badges & Breakdown */}
            {activeContributor && (
              <section
                aria-label="Contributor achievement badges"
                className="xl:col-span-5 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 space-y-5"
              >
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--accent-text)]">
                      Rank #{activeContributor.rank} · {summary.monthLabel}
                    </p>
                    <h2 className="text-lg font-bold text-[var(--text-primary)] mt-0.5 truncate">
                      {activeContributor.user.name}
                    </h2>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {activeContributor.user.department}
                      {activeContributor.lastActivityDate
                        ? ` · Last active ${formatShortDate(activeContributor.lastActivityDate)}`
                        : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-2xl font-bold font-mono tabular-nums text-[var(--accent-text)]">
                      {activeContributor.points}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      Eco Points
                    </div>
                  </div>
                </div>

                {/* Point Breakdown Row */}
                <div className="grid grid-cols-5 gap-2 text-center py-2.5 border-b border-[var(--border-subtle)]">
                  <div>
                    <div className="text-sm font-bold font-mono tabular-nums text-[var(--text-primary)]">
                      {activeContributor.treesPlanted}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">Planted</div>
                  </div>
                  <div>
                    <div className="text-sm font-bold font-mono tabular-nums text-[var(--text-primary)]">
                      {activeContributor.careVisits}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">Visits</div>
                  </div>
                  <div>
                    <div className="text-sm font-bold font-mono tabular-nums text-[var(--text-primary)]">
                      {activeContributor.tasksCompleted}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">Tasks</div>
                  </div>
                  <div>
                    <div className="text-sm font-bold font-mono tabular-nums text-[var(--text-primary)]">
                      {activeContributor.growthLogs}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">Growth</div>
                  </div>
                  <div>
                    <div className="text-sm font-bold font-mono tabular-nums text-[var(--text-primary)]">
                      {activeContributor.photosUploaded}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">Photos</div>
                  </div>
                </div>

                {/* Monthly Achievement Badges List */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      Achievement Badges ({activeContributor.unlockedBadgeCount}/
                      {activeContributor.badges.length})
                    </h3>
                    <span className="text-xs text-[var(--text-muted)]">
                      {activeContributor.tier.label}
                    </span>
                  </div>

                  <div className="divide-y divide-[var(--border-subtle)]">
                    {activeContributor.badges.map((badge) => {
                      const pct = Math.min(
                        100,
                        Math.round(
                          (badge.progressCurrent / badge.progressTarget) * 100
                        )
                      );
                      return (
                        <div
                          key={badge.id}
                          className="py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <BadgeGlyph
                              id={badge.id}
                              unlocked={badge.unlocked}
                              tier={badge.tier}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-sm font-semibold truncate ${
                                    badge.unlocked
                                      ? 'text-[var(--text-primary)]'
                                      : 'text-[var(--text-muted)]'
                                  }`}
                                >
                                  {badge.title}
                                </span>
                                <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                                  · {badge.unlocked ? 'Unlocked' : 'In progress'}
                                </span>
                              </div>
                              <p className="text-xs text-[var(--text-muted)] truncate">
                                {badge.criteriaLabel}
                              </p>
                            </div>
                          </div>

                          <div className="w-20 text-right shrink-0">
                            <div className="text-xs font-mono font-semibold tabular-nums text-[var(--text-secondary)]">
                              {badge.progressCurrent}/{badge.progressTarget}
                            </div>
                            <div className="mt-1 h-1.5 w-full rounded-full bg-[var(--bg-surface-subtle)] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  badge.unlocked
                                    ? 'bg-emerald-600 dark:bg-emerald-400'
                                    : 'bg-[var(--border-strong)]'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Recent Trees Tended */}
                {activeContributor.recentTreeIds.length > 0 && (
                  <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                    <h3 className="text-xs font-semibold text-[var(--text-muted)]">
                      Recent Trees Tended
                    </h3>
                    <div className="divide-y divide-[var(--border-subtle)]">
                      {activeContributor.recentTreeIds.map((treeId) => {
                        const tree = trees.find((t) => t.id === treeId);
                        if (!tree) return null;
                        const zone = zones.find((z) => z.id === tree.zone_id);
                        return (
                          <button
                            key={tree.id}
                            type="button"
                            onClick={() =>
                              navigate({ name: 'tree-details', treeId: tree.id })
                            }
                            className="w-full py-2 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-hover)] rounded-lg px-2 -mx-2 transition-colors"
                          >
                            <div className="min-w-0">
                              <span className="font-mono text-xs font-semibold text-[var(--accent-text)]">
                                {tree.tag}
                              </span>
                              <span className="text-xs text-[var(--text-primary)] ml-2 font-medium">
                                {tree.species}
                              </span>
                              <span className="text-xs text-[var(--text-muted)] ml-1.5">
                                · {zone?.code || 'GLA'}
                              </span>
                            </div>
                            <ChevronRight
                              className="h-4 w-4 text-[var(--text-muted)] shrink-0"
                              aria-hidden="true"
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>
        </>
      )}
    </div>
  );
}
