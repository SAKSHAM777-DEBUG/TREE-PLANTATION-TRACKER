import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSeedData } from '../data/seedData';
import { runDeterministicHealthAssessment } from '../utils/aiAssessment';
import {
  addDaysISO,
  getTodayISO,
  isCompletedInLast7Days,
  toLocalISODate,
} from '../utils/dateUtils';
import { estimateTreeEcoBenefits } from '../utils/ecoBenefits';
import {
  computeVolunteerLeaderboard,
  SCORE_WEIGHTS,
} from '../utils/leaderboardEngine';
import {
  buildNaacAuditJson,
  computeNaacAuditSummary,
} from '../utils/naacAudit';
import {
  buildTreeScanUrl,
  buildWeatherproofTagSvg,
} from '../utils/qrTagBuilder';
import {
  addGrowthRecord,
  addTreeRecord,
  cancelTaskRecord,
  completeTaskRecord,
  recordBatchCareRound,
  recordCareVisitRecord,
  scheduleTaskRecord,
  TrackerState,
  updateTreeStatusRecord,
  validatePhotoStoragePath,
  verifyTrackerSnapshot,
} from '../utils/trackerEngine';

function createFreshState(activeUserId = 'user-aarav'): TrackerState {
  const seed = buildSeedData();
  return {
    ...seed,
    activeUserId,
  };
}

test('TC-01: Successful tree creation normalizes tag and adds initial CareVisit', () => {
  const state = createFreshState('user-aarav');
  const today = getTodayISO();

  const res = addTreeRecord(state, {
    tag: 'gla-ashoka-101',
    species: 'Ashoka',
    zone_id: 'zone-academic',
    location: 'Academic Block A Lawn',
    map_x: 45,
    map_y: 25,
    planted_on: today,
    status: 'Healthy',
    initial_height_cm: 105,
  });

  assert.equal(res.ok, true);
  assert.equal(res.httpStatus, 201);
  assert.equal(res.data?.tag, 'GLA-ASHOKA-101');
  assert.ok(res.nextState);
  assert.equal(res.nextState.trees.length, state.trees.length + 1);
  assert.equal(res.nextState.growthLogs.length, state.growthLogs.length + 1);
});

test('TC-02: Duplicate physical tag rejected case-insensitively with whitespace trimmed', () => {
  const base = createFreshState('user-aarav');
  const today = getTodayISO();

  const first = addTreeRecord(base, {
    tag: 'GLA-ASHOKA-101',
    species: 'Ashoka',
    zone_id: 'zone-academic',
    location: 'Academic Block A Lawn',
    map_x: 45,
    map_y: 25,
    planted_on: today,
    status: 'Healthy',
  });
  assert.equal(first.ok, true);
  const stateAfterFirst = first.nextState!;

  const dup = addTreeRecord(stateAfterFirst, {
    tag: '  gla-ashoka-101  ',
    species: 'Neem',
    zone_id: 'zone-library',
    location: 'Library Garden',
    map_x: 20,
    map_y: 20,
    planted_on: today,
    status: 'Healthy',
  });

  assert.equal(dup.ok, false);
  assert.equal(dup.httpStatus, 409);
  assert.equal(dup.field, 'tag');
  assert.equal(
    stateAfterFirst.trees.filter((t) => t.tag === 'GLA-ASHOKA-101').length,
    1
  );
});

test('TC-03: Invalid calendar dates and future plantation dates are rejected', () => {
  const state = createFreshState('user-aarav');

  const futureRes = addTreeRecord(state, {
    tag: 'GLA-NEEM-999',
    species: 'Neem',
    zone_id: 'zone-library',
    location: 'Library Garden',
    map_x: 20,
    map_y: 20,
    planted_on: '2099-12-31',
    status: 'Healthy',
  });
  assert.equal(futureRes.ok, false);
  assert.equal(futureRes.httpStatus, 400);
  assert.equal(futureRes.field, 'planted_on');

  const malformedRes = addTreeRecord(state, {
    tag: 'GLA-NEEM-998',
    species: 'Neem',
    zone_id: 'zone-library',
    location: 'Library Garden',
    map_x: 20,
    map_y: 20,
    planted_on: '2025-02-30',
    status: 'Healthy',
  });
  assert.equal(malformedRes.ok, false);
  assert.equal(malformedRes.httpStatus, 400);
  assert.equal(malformedRes.field, 'planted_on');
});

test('TC-04: Care visit recording updates tree status & enforces Volunteer Deceased restriction', () => {
  const state = createFreshState('user-aarav'); // Volunteer
  const today = getTodayISO();

  const visitRes = recordCareVisitRecord(state, {
    tree_id: 'tree-001',
    date: today,
    action: 'Watering',
    note: 'Soil dry; minor leaf drooping',
    new_status: 'Needs Attention',
  });

  assert.equal(visitRes.ok, true);
  assert.equal(visitRes.httpStatus, 201);
  const updatedTree = visitRes.nextState!.trees.find((t) => t.id === 'tree-001');
  assert.equal(updatedTree?.status, 'Needs Attention');
  assert.equal(updatedTree?.status_updated_by, 'user-aarav');

  // Volunteer cannot mark Deceased / Removed
  const deceasedAttempt = updateTreeStatusRecord(
    state,
    'tree-001',
    'Deceased / Removed',
    'Attempting deactivation as volunteer'
  );
  assert.equal(deceasedAttempt.ok, false);
  assert.equal(deceasedAttempt.httpStatus, 403);

  // Gardener CAN mark Deceased / Removed
  const gardenerState = createFreshState('user-ramesh');
  const gardenerDeceased = updateTreeStatusRecord(
    gardenerState,
    'tree-001',
    'Deceased / Removed',
    'Verified root failure by horticulture team'
  );
  assert.equal(gardenerDeceased.ok, true);
  assert.equal(
    gardenerDeceased.nextState!.trees.find((t) => t.id === 'tree-001')?.status,
    'Deceased / Removed'
  );
});

test('TC-05: Task scheduling, atomic completion to CareVisit, and double-completion guard', () => {
  const gardenerState = createFreshState('user-ramesh');
  const tomorrow = addDaysISO(getTodayISO(), 1);

  // Inactive tree cannot be scheduled
  const inactiveAttempt = scheduleTaskRecord(gardenerState, {
    tree_id: 'tree-010', // Deceased / Removed
    task_type: 'Watering',
    due_date: tomorrow,
    assigned_user_id: 'user-aarav',
  });
  assert.equal(inactiveAttempt.ok, false);
  assert.equal(inactiveAttempt.httpStatus, 400);

  // Schedule valid task for Aarav
  const schedRes = scheduleTaskRecord(gardenerState, {
    tree_id: 'tree-001',
    task_type: 'Mulching',
    due_date: tomorrow,
    assigned_user_id: 'user-aarav',
    notes: 'Apply dry leaves mulch ring',
  });
  assert.equal(schedRes.ok, true);
  const createdTask = schedRes.data!;
  const stateWithTask = { ...schedRes.nextState!, activeUserId: 'user-aarav' };

  // Complete task atomically
  const completeRes = completeTaskRecord(stateWithTask, {
    task_id: createdTask.id,
    note: 'Applied 5cm dry leaf mulch around basin',
    new_status: 'Healthy',
  });
  assert.equal(completeRes.ok, true);
  const completedTask = completeRes.nextState!.scheduledTasks.find(
    (t) => t.id === createdTask.id
  );
  assert.equal(completedTask?.status, 'completed');
  assert.ok(completedTask?.completion_care_visit_id);

  // Double-submit rejected
  const doubleSubmit = completeTaskRecord(completeRes.nextState!, {
    task_id: createdTask.id,
    note: 'Duplicate click',
  });
  assert.equal(doubleSubmit.ok, false);
  assert.equal(doubleSubmit.httpStatus, 409);

  // Volunteer cannot cancel another user's task
  const otherTaskRes = scheduleTaskRecord(gardenerState, {
    tree_id: 'tree-002',
    task_type: 'Pruning',
    due_date: tomorrow,
    assigned_user_id: 'user-priya',
  });
  const volunteerView = { ...otherTaskRes.nextState!, activeUserId: 'user-aarav' };
  const cancelOther = cancelTaskRecord(
    volunteerView,
    otherTaskRes.data!.id,
    'Trying to cancel'
  );
  assert.equal(cancelOther.ok, false);
  assert.equal(cancelOther.httpStatus, 403);
});

test('TC-06: AI Health Assessment handles missing data, conflicts, and deterministic triage', () => {
  const emptyRes = runDeterministicHealthAssessment({
    species: 'Neem',
    planted_on: '2025-01-01',
    observed_symptoms: [],
    soil_moisture: 'Unknown',
    user_raw_notes: 'ok',
  });
  assert.equal(emptyRes.execution_mode, 'Labelled Mock (Deterministic)');
  assert.equal(emptyRes.confidence_level, 'insufficient_data');
  assert.equal(emptyRes.suggested_status, null);

  const conflictRes = runDeterministicHealthAssessment({
    species: 'Neem',
    planted_on: '2025-01-01',
    observed_symptoms: ['Healthy lush canopy', 'Wilting / drooping foliage'],
    soil_moisture: 'Dry',
    user_raw_notes: 'Conflicting signs',
  });
  assert.equal(conflictRes.confidence_level, 'low');
  assert.equal(conflictRes.suggested_status, null);

  const dryRes = runDeterministicHealthAssessment({
    species: 'Neem',
    planted_on: '2025-01-01',
    observed_symptoms: ['Dry or cracked topsoil', 'Yellowing leaves'],
    soil_moisture: 'Dry',
    user_raw_notes: 'Soil crust dry around collar',
  });
  assert.equal(dryRes.confidence_level, 'high');
  assert.equal(dryRes.suggested_status, 'Needs Attention');
  assert.ok(dryRes.drafted_visit_note.length > 20);
});

test('Growth logging & Batch Field Round & Eco-Benefits estimation', () => {
  const state = createFreshState('user-aarav');
  const today = getTodayISO();

  // Log new height measurement
  const gRes = addGrowthRecord(state, {
    tree_id: 'tree-001',
    date: today,
    height_cm: 252,
    trunk_diameter_cm: 5.0,
    canopy_spread_cm: 150,
    notes: 'Measured during weekly check',
  });
  assert.equal(gRes.ok, true);
  assert.equal(gRes.data?.height_cm, 252);

  // Batch Field Round across active + inactive selection skips inactive trees
  const batchRes = recordBatchCareRound(gRes.nextState!, {
    tree_ids: ['tree-001', 'tree-002', 'tree-010'], // tree-010 is Deceased
    date: today,
    action: 'Watering',
    note: 'Morning Eco-Club watering round',
  });
  assert.equal(batchRes.ok, true);
  assert.equal(batchRes.data, 2);

  // Eco-benefit calculation positive for active tree and 0 for deceased
  const activeTree = gRes.nextState!.trees.find((t) => t.id === 'tree-001')!;
  const deceasedTree = gRes.nextState!.trees.find((t) => t.id === 'tree-010')!;
  const estActive = estimateTreeEcoBenefits(activeTree, gRes.nextState!.growthLogs);
  const estDeceased = estimateTreeEcoBenefits(deceasedTree, gRes.nextState!.growthLogs);

  assert.ok(estActive.annualCo2Kg > 0);
  assert.ok(estActive.annualStormwaterLiters > 0);
  assert.equal(estDeceased.annualCo2Kg, 0);
});

test('NAAC Criterion 7.1 & ESG Audit summary and JSON export payload', () => {
  const state = createFreshState('user-ramesh');
  const preparedBy = state.users.find((u) => u.id === 'user-ramesh')!;

  const summary = computeNaacAuditSummary({
    campusName: 'GLA University Mathura',
    trees: state.trees,
    zones: state.zones,
    careVisits: state.careVisits,
    growthLogs: state.growthLogs,
    scheduledTasks: state.scheduledTasks,
  });

  assert.equal(summary.totalRegistered, state.trees.length);
  assert.ok(summary.activeTrees > 0 && summary.activeTrees < summary.totalRegistered);
  assert.ok(summary.survivalRatePct > 0 && summary.survivalRatePct <= 100);
  assert.ok(summary.nativeSpeciesRatioPct >= 0 && summary.nativeSpeciesRatioPct <= 100);
  assert.ok(summary.careCompliance14dPct >= 0 && summary.careCompliance14dPct <= 100);
  assert.ok(summary.cohorts.length >= 1);
  assert.equal(summary.zoneAudits.length, state.zones.length);
  assert.ok(summary.annualCo2Kg > 0);

  const cohortPlantedSum = summary.cohorts.reduce((sum, c) => sum + c.planted, 0);
  assert.equal(cohortPlantedSum, state.trees.length);

  const jsonExport = buildNaacAuditJson({
    campusName: 'GLA University Mathura',
    preparedBy,
    trees: state.trees,
    zones: state.zones,
    careVisits: state.careVisits,
    growthLogs: state.growthLogs,
    scheduledTasks: state.scheduledTasks,
  });

  assert.equal(jsonExport.schemaVersion, '1.0.0');
  assert.equal(jsonExport.preparedBy.name, preparedBy.name);
  assert.equal(jsonExport.trees.length, state.trees.length);
  assert.ok(jsonExport.trees.every((tr) => typeof tr.isNative === 'boolean'));
});

test('Regression: isCompletedInLast7Days respects local calendar day rather than UTC slice', () => {
  const localMidnight = new Date(2026, 11, 8, 23, 55, 0); // Dec 8 23:55 local (may be Dec 9 UTC)
  const localISO = toLocalISODate(localMidnight.toISOString());
  assert.equal(localISO, '2026-12-08');

  const task = {
    id: 'task-tz',
    tree_id: 'tree-001',
    task_type: 'Watering' as const,
    due_date: '2026-12-08',
    assigned_user_id: 'user-aarav',
    status: 'completed' as const,
    completed_at: localMidnight.toISOString(),
    created_by: 'user-ramesh',
    created_at: localMidnight.toISOString(),
  };

  assert.equal(isCompletedInLast7Days(task, '2026-12-08'), true);
});

test('Regression: addTreeRecord and addGrowthRecord reject out-of-range measurements and invalid coords', () => {
  const state = createFreshState('user-aarav');
  const today = getTodayISO();

  const badCoordRes = addTreeRecord(state, {
    tag: 'GLA-TEST-BADCOORD',
    species: 'Neem',
    zone_id: 'zone-academic',
    location: 'AB-I East Lawn',
    map_x: 40,
    map_y: 50,
    lat: 120,
    lng: 77.59,
    planted_on: today,
    status: 'Healthy',
  });
  assert.equal(badCoordRes.ok, false);
  assert.equal(badCoordRes.field, 'lat');

  const badInitHeight = addTreeRecord(state, {
    tag: 'GLA-TEST-BADHEIGHT',
    species: 'Neem',
    zone_id: 'zone-academic',
    location: 'AB-I East Lawn',
    map_x: 40,
    map_y: 50,
    planted_on: today,
    status: 'Healthy',
    initial_height_cm: -12,
  });
  assert.equal(badInitHeight.ok, false);
  assert.equal(badInitHeight.field, 'initial_height_cm');

  const badTrunk = addGrowthRecord(state, {
    tree_id: 'tree-001',
    date: today,
    height_cm: 240,
    trunk_diameter_cm: -3,
  });
  assert.equal(badTrunk.ok, false);
  assert.equal(badTrunk.field, 'trunk_diameter_cm');

  const badCanopy = addGrowthRecord(state, {
    tree_id: 'tree-001',
    date: today,
    height_cm: 240,
    canopy_spread_cm: 5000,
  });
  assert.equal(badCanopy.ok, false);
  assert.equal(badCanopy.field, 'canopy_spread_cm');
});

test('TC-07: Saved records verification flags duplicates, orphans, oversized photos, and broken task links', () => {
  const seed = buildSeedData();

  const cleanCheck = verifyTrackerSnapshot({
    trees: seed.trees,
    careVisits: seed.careVisits,
    growthLogs: seed.growthLogs,
    photos: seed.photos,
    scheduledTasks: seed.scheduledTasks,
  });
  assert.equal(cleanCheck.valid, true);
  assert.equal(cleanCheck.issues.length, 0);
  assert.equal(cleanCheck.counts.trees, seed.trees.length);

  const dupTree = { ...seed.trees[0], id: 'tree-dup-999' };
  const orphanVisit = {
    ...seed.careVisits[0],
    id: 'visit-orphan-1',
    tree_id: 'missing-tree-id',
  };
  const oversizedPhoto = {
    ...seed.photos[0],
    id: 'photo-oversized-1',
    storage_path: `data:image/jpeg;base64,${'A'.repeat(96000)}`,
  };
  const brokenTask = {
    ...seed.scheduledTasks[0],
    id: 'task-broken-1',
    status: 'completed' as const,
    completion_care_visit_id: undefined,
  };

  const dirtyCheck = verifyTrackerSnapshot({
    trees: [...seed.trees, dupTree],
    careVisits: [...seed.careVisits, orphanVisit],
    growthLogs: seed.growthLogs,
    photos: [...seed.photos, oversizedPhoto],
    scheduledTasks: [...seed.scheduledTasks, brokenTask],
  });

  assert.equal(dirtyCheck.valid, false);
  const codes = new Set(dirtyCheck.issues.map((i) => i.code));
  assert.equal(codes.has('DUPLICATE_TAG'), true);
  assert.equal(codes.has('ORPHAN_CARE_VISIT'), true);
  assert.equal(codes.has('INVALID_PHOTO_PAYLOAD'), true);
  assert.equal(codes.has('TASK_MISSING_VISIT_LINK'), true);
});

test('TC-08: Photo payload validation, enum enforcement, and note length clamping align with Firestore rules', () => {
  const state = createFreshState('user-aarav');
  const today = getTodayISO();

  const validPhoto = validatePhotoStoragePath('/src/assets/images/gla_neem_tree_1796802474980.jpg');
  assert.equal(validPhoto.ok, true);

  const oversizedPhoto = validatePhotoStoragePath(
    `data:image/webp;base64,${'B'.repeat(96000)}`
  );
  assert.equal(oversizedPhoto.ok, false);

  const badUrlPhoto = validatePhotoStoragePath('javascript:alert(1)');
  assert.equal(badUrlPhoto.ok, false);

  const longNote = 'N'.repeat(1300);
  const visitRes = recordCareVisitRecord(state, {
    tree_id: 'tree-001',
    date: today,
    action: 'Watering',
    note: longNote,
    photo_data_url: `data:image/jpeg;base64,${'C'.repeat(96000)}`,
  });
  assert.equal(visitRes.ok, false);
  assert.equal(visitRes.field, 'photo_data_url');

  const validLongVisit = recordCareVisitRecord(state, {
    tree_id: 'tree-001',
    date: today,
    action: 'Watering',
    note: longNote,
  });
  assert.equal(validLongVisit.ok, true);
  assert.equal(validLongVisit.data!.note.length <= 1000, true);

  const badActionRes = recordCareVisitRecord(state, {
    tree_id: 'tree-001',
    date: today,
    action: 'InvalidAction' as never,
    note: 'Valid care note here',
  });
  assert.equal(badActionRes.ok, false);
  assert.equal(badActionRes.field, 'action');
});

test('TC-09: Volunteer leaderboard computes monthly points, role filters, and achievement badges from real records', () => {
  const seed = buildSeedData();
  const currentMonth = getTodayISO().slice(0, 7);

  const monthlyAll = computeVolunteerLeaderboard({
    users: seed.users,
    trees: seed.trees,
    careVisits: seed.careVisits,
    growthLogs: seed.growthLogs,
    photos: seed.photos,
    scheduledTasks: seed.scheduledTasks,
    scope: 'month',
    monthKey: currentMonth,
    roleFilter: 'all',
  });

  assert.equal(monthlyAll.entries.length, seed.users.length);
  assert.ok(monthlyAll.totalPoints > 0);
  // Ranks must be strictly monotonic and sorted by descending points
  for (let i = 0; i < monthlyAll.entries.length - 1; i++) {
    assert.equal(monthlyAll.entries[i].rank, i + 1);
    assert.ok(monthlyAll.entries[i].points >= monthlyAll.entries[i + 1].points);
  }

  // Volunteers-only filter includes only volunteer role
  const volunteersOnly = computeVolunteerLeaderboard({
    users: seed.users,
    trees: seed.trees,
    careVisits: seed.careVisits,
    growthLogs: seed.growthLogs,
    photos: seed.photos,
    scheduledTasks: seed.scheduledTasks,
    scope: 'month',
    monthKey: currentMonth,
    roleFilter: 'volunteer',
  });
  assert.ok(volunteersOnly.entries.every((e) => e.user.role === 'volunteer'));

  // Empty historical month has 0 points and 0 unlocked badges
  const emptyMonth = computeVolunteerLeaderboard({
    users: seed.users,
    trees: seed.trees,
    careVisits: seed.careVisits,
    growthLogs: seed.growthLogs,
    photos: seed.photos,
    scheduledTasks: seed.scheduledTasks,
    scope: 'month',
    monthKey: '2019-01',
  });
  assert.equal(emptyMonth.totalPoints, 0);
  assert.equal(emptyMonth.totalBadgesUnlocked, 0);

  // Verify exact score math after adding a new tree by Aarav today
  const state = createFreshState('user-aarav');
  const today = getTodayISO();
  const planted = addTreeRecord(state, {
    tag: 'GLA-LEADER-01',
    species: 'Neem',
    zone_id: 'zone-academic',
    location: 'AB-I Courtyard',
    map_x: 40,
    map_y: 45,
    planted_on: today,
    status: 'Healthy',
    initial_height_cm: 90,
  });
  assert.equal(planted.ok, true);
  const updatedBoard = computeVolunteerLeaderboard({
    users: planted.nextState!.users,
    trees: planted.nextState!.trees,
    careVisits: planted.nextState!.careVisits,
    growthLogs: planted.nextState!.growthLogs,
    photos: planted.nextState!.photos,
    scheduledTasks: planted.nextState!.scheduledTasks,
    scope: 'month',
    monthKey: currentMonth,
  });

  const beforeAarav = monthlyAll.entries.find((e) => e.user.id === 'user-aarav')!;
  const afterAarav = updatedBoard.entries.find((e) => e.user.id === 'user-aarav')!;
  assert.equal(
    afterAarav.points - beforeAarav.points,
    SCORE_WEIGHTS.treePlanted +
      SCORE_WEIGHTS.careVisit +
      SCORE_WEIGHTS.growthLog
  );
  const pioneerBadge = afterAarav.badges.find((b) => b.id === 'green-pioneer');
  assert.equal(pioneerBadge?.unlocked, true);
});

test('TC-10: Weatherproof QR tag builder generates direct scan URLs and safe print-ready SVG plaques', () => {
  const seed = buildSeedData();
  const sampleTree = seed.trees[0];
  const sampleZone = seed.zones.find((z) => z.id === sampleTree.zone_id);

  const scanUrl = buildTreeScanUrl(sampleTree.tag);
  assert.equal(scanUrl, `#/trees/${encodeURIComponent(sampleTree.tag)}`);

  const svg = buildWeatherproofTagSvg({
    tree: sampleTree,
    zone: sampleZone,
    qrSvg: '<svg viewBox="0 0 21 21"><rect width="21" height="21"/></svg>',
  });

  assert.equal(svg.includes(sampleTree.tag), true);
  assert.equal(svg.includes(sampleTree.species), true);
  assert.equal(svg.includes('Error Recovery H'), true);
  assert.equal(svg.includes('stroke-dasharray="6 4"'), true);
});

test('TC-11: Engine mutations and verifyTrackerSnapshot reject malformed/partial payloads cleanly without throwing', () => {
  const state = createFreshState('user-aarav');

  const emptyTree = addTreeRecord(state, {} as never);
  assert.equal(emptyTree.ok, false);
  assert.equal(emptyTree.httpStatus, 400);

  const emptyVisit = recordCareVisitRecord(state, {} as never);
  assert.equal(emptyVisit.ok, false);
  assert.equal(emptyVisit.httpStatus, 404);

  const emptyBatch = recordBatchCareRound(state, {} as never);
  assert.equal(emptyBatch.ok, false);
  assert.equal(emptyBatch.httpStatus, 400);

  const emptyGrowth = addGrowthRecord(state, {} as never);
  assert.equal(emptyGrowth.ok, false);
  assert.equal(emptyGrowth.httpStatus, 404);

  const emptySchedule = scheduleTaskRecord(state, {} as never);
  assert.equal(emptySchedule.ok, false);
  assert.equal(emptySchedule.httpStatus, 400);

  const emptyComplete = completeTaskRecord(state, {} as never);
  assert.equal(emptyComplete.ok, false);
  assert.equal(emptyComplete.httpStatus, 404);

  const emptyCancel = cancelTaskRecord(state, '', '');
  assert.equal(emptyCancel.ok, false);
  assert.equal(emptyCancel.httpStatus, 404);

  const dirtyVerify = verifyTrackerSnapshot({
    trees: [null as never, {} as never],
    careVisits: [null as never],
    growthLogs: [null as never],
    photos: [null as never],
    scheduledTasks: [null as never],
  });
  assert.equal(dirtyVerify.valid, false);
  assert.ok(dirtyVerify.issues.some((i) => i.code === 'INVALID_RECORD'));
});



