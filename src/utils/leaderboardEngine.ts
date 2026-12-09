import type {
  CareVisit,
  GrowthLog,
  ScheduledTask,
  Tree,
  TreePhoto,
  User,
  UserRole,
} from '../types/tracker.ts';
import { getTodayISO, toLocalISODate } from './dateUtils.ts';

export const SCORE_WEIGHTS = {
  treePlanted: 40,
  careVisit: 15,
  taskCompletedBonus: 10,
  growthLog: 12,
  photoUploaded: 8,
} as const;

export type BadgeId =
  | 'green-pioneer'
  | 'hydration-guardian'
  | 'care-champion'
  | 'growth-tracker'
  | 'field-chronicler'
  | 'task-finisher'
  | 'canopy-mentor';

export interface AchievementBadge {
  id: BadgeId;
  title: string;
  description: string;
  criteriaLabel: string;
  tier: 'bronze' | 'silver' | 'gold';
  unlocked: boolean;
  progressCurrent: number;
  progressTarget: number;
}

export interface ContributorTier {
  label: string;
  minPoints: number;
  nextTierLabel: string | null;
  nextTierPoints: number | null;
  progressPct: number;
}

export interface LeaderboardEntry {
  rank: number;
  user: User;
  points: number;
  treesPlanted: number;
  careVisits: number;
  wateringVisits: number;
  tasksCompleted: number;
  growthLogs: number;
  photosUploaded: number;
  activeDays: number;
  distinctZones: number;
  tier: ContributorTier;
  badges: AchievementBadge[];
  unlockedBadgeCount: number;
  recentTreeIds: string[];
  lastActivityDate: string | null;
}

export interface LeaderboardSummary {
  scope: 'month' | 'all-time';
  monthKey: string;
  monthLabel: string;
  totalPoints: number;
  totalTreesPlanted: number;
  totalCareVisits: number;
  totalTasksCompleted: number;
  totalGrowthLogs: number;
  totalPhotosUploaded: number;
  totalBadgesUnlocked: number;
  entries: LeaderboardEntry[];
  availableMonths: Array<{ key: string; label: string }>;
}

const MONTH_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  month: 'long',
  year: 'numeric',
});

export function formatMonthLabel(monthKey: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return monthKey;
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(y, m - 1, 1);
  return MONTH_FORMATTER.format(dt);
}

export function getContributorTier(points: number): ContributorTier {
  if (points >= 250) {
    return {
      label: 'Braj Canopy Champion',
      minPoints: 250,
      nextTierLabel: null,
      nextTierPoints: null,
      progressPct: 100,
    };
  }
  if (points >= 120) {
    const pct = Math.round(((points - 120) / (250 - 120)) * 100);
    return {
      label: 'Canopy Warden',
      minPoints: 120,
      nextTierLabel: 'Braj Canopy Champion',
      nextTierPoints: 250,
      progressPct: Math.min(100, Math.max(0, pct)),
    };
  }
  if (points >= 50) {
    const pct = Math.round(((points - 50) / (120 - 50)) * 100);
    return {
      label: 'Grove Steward',
      minPoints: 50,
      nextTierLabel: 'Canopy Warden',
      nextTierPoints: 120,
      progressPct: Math.min(100, Math.max(0, pct)),
    };
  }
  const pct = Math.round((points / 50) * 100);
  return {
    label: 'Sapling Helper',
    minPoints: 0,
    nextTierLabel: 'Grove Steward',
    nextTierPoints: 50,
    progressPct: Math.min(100, Math.max(0, pct)),
  };
}

function buildBadges(stats: {
  treesPlanted: number;
  wateringVisits: number;
  careVisits: number;
  growthLogs: number;
  photosUploaded: number;
  tasksCompleted: number;
  points: number;
}): AchievementBadge[] {
  return [
    {
      id: 'green-pioneer',
      title: 'Green Pioneer',
      description: 'Registered or planted campus saplings',
      criteriaLabel: 'Plant 1+ tree',
      tier: stats.treesPlanted >= 3 ? 'gold' : 'silver',
      unlocked: stats.treesPlanted >= 1,
      progressCurrent: Math.min(stats.treesPlanted, 1),
      progressTarget: 1,
    },
    {
      id: 'hydration-guardian',
      title: 'Hydration Guardian',
      description: 'Kept campus saplings hydrated & mulched',
      criteriaLabel: 'Log 2+ watering/mulching visits',
      tier: stats.wateringVisits >= 4 ? 'gold' : 'bronze',
      unlocked: stats.wateringVisits >= 2,
      progressCurrent: Math.min(stats.wateringVisits, 2),
      progressTarget: 2,
    },
    {
      id: 'care-champion',
      title: 'Care Champion',
      description: 'Consistent hands-on tree maintenance',
      criteriaLabel: 'Complete 3+ care visits',
      tier: stats.careVisits >= 6 ? 'gold' : 'silver',
      unlocked: stats.careVisits >= 3,
      progressCurrent: Math.min(stats.careVisits, 3),
      progressTarget: 3,
    },
    {
      id: 'growth-tracker',
      title: 'Growth Tracker',
      description: 'Recorded biometric height & trunk data',
      criteriaLabel: 'Log 2+ growth readings',
      tier: stats.growthLogs >= 4 ? 'gold' : 'bronze',
      unlocked: stats.growthLogs >= 2,
      progressCurrent: Math.min(stats.growthLogs, 2),
      progressTarget: 2,
    },
    {
      id: 'field-chronicler',
      title: 'Field Chronicler',
      description: 'Captured visual proof of tree health',
      criteriaLabel: 'Upload 2+ field photos',
      tier: stats.photosUploaded >= 4 ? 'gold' : 'bronze',
      unlocked: stats.photosUploaded >= 2,
      progressCurrent: Math.min(stats.photosUploaded, 2),
      progressTarget: 2,
    },
    {
      id: 'task-finisher',
      title: 'Task Finisher',
      description: 'Converted scheduled assignments into care',
      criteriaLabel: 'Complete 1+ scheduled task',
      tier: stats.tasksCompleted >= 3 ? 'gold' : 'silver',
      unlocked: stats.tasksCompleted >= 1,
      progressCurrent: Math.min(stats.tasksCompleted, 1),
      progressTarget: 1,
    },
    {
      id: 'canopy-mentor',
      title: 'Canopy Mentor',
      description: 'Sustained multi-zone campus stewardship',
      criteriaLabel: 'Earn 100+ Eco Points',
      tier: 'gold',
      unlocked: stats.points >= 100,
      progressCurrent: Math.min(stats.points, 100),
      progressTarget: 100,
    },
  ];
}

export function collectAvailableMonths(params: {
  trees: Tree[];
  careVisits: CareVisit[];
  growthLogs: GrowthLog[];
  photos: TreePhoto[];
  scheduledTasks: ScheduledTask[];
}): Array<{ key: string; label: string }> {
  const keys = new Set<string>();
  const currentMonth = getTodayISO().slice(0, 7);
  keys.add(currentMonth);

  for (const t of params.trees) {
    if (/^\d{4}-\d{2}/.test(t.planted_on)) keys.add(t.planted_on.slice(0, 7));
  }
  for (const v of params.careVisits) {
    if (/^\d{4}-\d{2}/.test(v.date)) keys.add(v.date.slice(0, 7));
  }
  for (const g of params.growthLogs) {
    if (/^\d{4}-\d{2}/.test(g.date)) keys.add(g.date.slice(0, 7));
  }
  for (const p of params.photos) {
    if (/^\d{4}-\d{2}/.test(p.date)) keys.add(p.date.slice(0, 7));
  }
  for (const tk of params.scheduledTasks) {
    if (tk.status === 'completed' && tk.completed_at) {
      const localDay = toLocalISODate(tk.completed_at);
      if (/^\d{4}-\d{2}/.test(localDay)) keys.add(localDay.slice(0, 7));
    }
  }

  return Array.from(keys)
    .sort((a, b) => b.localeCompare(a))
    .map((key) => ({ key, label: formatMonthLabel(key) }));
}

export function computeVolunteerLeaderboard(params: {
  users: User[];
  trees: Tree[];
  careVisits: CareVisit[];
  growthLogs: GrowthLog[];
  photos: TreePhoto[];
  scheduledTasks: ScheduledTask[];
  scope?: 'month' | 'all-time';
  monthKey?: string;
  roleFilter?: 'all' | UserRole;
}): LeaderboardSummary {
  const scope = params.scope ?? 'month';
  const monthKey = params.monthKey || getTodayISO().slice(0, 7);
  const roleFilter = params.roleFilter ?? 'all';

  const matchesPeriod = (dateStr: string | undefined): boolean => {
    if (scope === 'all-time') return true;
    if (!dateStr) return false;
    return dateStr.slice(0, 7) === monthKey;
  };

  const treeZoneById = new Map<string, string>();
  for (const t of params.trees) {
    treeZoneById.set(t.id, t.zone_id);
  }

  const filteredUsers =
    roleFilter === 'all'
      ? params.users
      : params.users.filter((u) => u.role === roleFilter);

  const rawEntries: LeaderboardEntry[] = filteredUsers.map((user) => {
    const userTrees = params.trees.filter(
      (t) => t.created_by === user.id && matchesPeriod(t.planted_on)
    );
    const userVisits = params.careVisits.filter(
      (v) => v.volunteer_id === user.id && matchesPeriod(v.date)
    );
    const userGrowth = params.growthLogs.filter(
      (g) => g.recorded_by === user.id && matchesPeriod(g.date)
    );
    const userPhotos = params.photos.filter(
      (p) => p.uploaded_by === user.id && matchesPeriod(p.date)
    );

    const visitIdSet = new Set(userVisits.map((v) => v.id));
    const userTasks = params.scheduledTasks.filter((tk) => {
      if (tk.status !== 'completed') return false;
      const completedDay = tk.completed_at
        ? toLocalISODate(tk.completed_at)
        : tk.due_date;
      if (!matchesPeriod(completedDay)) return false;
      if (tk.completion_care_visit_id && visitIdSet.has(tk.completion_care_visit_id)) {
        return true;
      }
      return tk.assigned_user_id === user.id;
    });

    const wateringVisits = userVisits.filter(
      (v) => v.action === 'Watering' || v.action === 'Mulching'
    ).length;

    const activeDaySet = new Set<string>();
    const zoneSet = new Set<string>();
    const treeIdTouchOrder: Array<{ treeId: string; date: string }> = [];

    for (const t of userTrees) {
      activeDaySet.add(t.planted_on);
      zoneSet.add(t.zone_id);
      treeIdTouchOrder.push({ treeId: t.id, date: t.planted_on });
    }
    for (const v of userVisits) {
      activeDaySet.add(v.date);
      const zId = treeZoneById.get(v.tree_id);
      if (zId) zoneSet.add(zId);
      treeIdTouchOrder.push({ treeId: v.tree_id, date: v.date });
    }
    for (const g of userGrowth) {
      activeDaySet.add(g.date);
      const zId = treeZoneById.get(g.tree_id);
      if (zId) zoneSet.add(zId);
      treeIdTouchOrder.push({ treeId: g.tree_id, date: g.date });
    }
    for (const p of userPhotos) {
      activeDaySet.add(p.date);
      const zId = treeZoneById.get(p.tree_id);
      if (zId) zoneSet.add(zId);
      treeIdTouchOrder.push({ treeId: p.tree_id, date: p.date });
    }

    const points =
      userTrees.length * SCORE_WEIGHTS.treePlanted +
      userVisits.length * SCORE_WEIGHTS.careVisit +
      userTasks.length * SCORE_WEIGHTS.taskCompletedBonus +
      userGrowth.length * SCORE_WEIGHTS.growthLog +
      userPhotos.length * SCORE_WEIGHTS.photoUploaded;

    const badges = buildBadges({
      treesPlanted: userTrees.length,
      wateringVisits,
      careVisits: userVisits.length,
      growthLogs: userGrowth.length,
      photosUploaded: userPhotos.length,
      tasksCompleted: userTasks.length,
      points,
    });

    const sortedDates = Array.from(activeDaySet).sort((a, b) =>
      b.localeCompare(a)
    );

    const recentTreeIds = Array.from(
      new Set(
        treeIdTouchOrder
          .sort((a, b) => b.date.localeCompare(a.date))
          .map((item) => item.treeId)
      )
    ).slice(0, 4);

    return {
      rank: 0,
      user,
      points,
      treesPlanted: userTrees.length,
      careVisits: userVisits.length,
      wateringVisits,
      tasksCompleted: userTasks.length,
      growthLogs: userGrowth.length,
      photosUploaded: userPhotos.length,
      activeDays: activeDaySet.size,
      distinctZones: zoneSet.size,
      tier: getContributorTier(points),
      badges,
      unlockedBadgeCount: badges.filter((b) => b.unlocked).length,
      recentTreeIds,
      lastActivityDate: sortedDates[0] ?? null,
    };
  });

  rawEntries.sort(
    (a, b) =>
      b.points - a.points ||
      b.treesPlanted - a.treesPlanted ||
      b.careVisits - a.careVisits ||
      b.unlockedBadgeCount - a.unlockedBadgeCount ||
      a.user.name.localeCompare(b.user.name)
  );

  const ranked = rawEntries.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));

  return {
    scope,
    monthKey,
    monthLabel: scope === 'month' ? formatMonthLabel(monthKey) : 'All-Time',
    totalPoints: ranked.reduce((s, e) => s + e.points, 0),
    totalTreesPlanted: ranked.reduce((s, e) => s + e.treesPlanted, 0),
    totalCareVisits: ranked.reduce((s, e) => s + e.careVisits, 0),
    totalTasksCompleted: ranked.reduce((s, e) => s + e.tasksCompleted, 0),
    totalGrowthLogs: ranked.reduce((s, e) => s + e.growthLogs, 0),
    totalPhotosUploaded: ranked.reduce((s, e) => s + e.photosUploaded, 0),
    totalBadgesUnlocked: ranked.reduce((s, e) => s + e.unlockedBadgeCount, 0),
    entries: ranked,
    availableMonths: collectAvailableMonths(params),
  };
}
