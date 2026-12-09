import { SPECIES_CATALOG } from '../data/seedData.ts';
import type {
  CareAction,
  CareVisit,
  GrowthLog,
  ScheduledTask,
  SurvivalStatus,
  TaskType,
  Tree,
  TreePhoto,
  User,
  Zone,
} from '../types/tracker.ts';
import { getTodayISO, isFutureDate, isValidCalendarDate } from './dateUtils.ts';

export interface TrackerState {
  users: User[];
  zones: Zone[];
  trees: Tree[];
  careVisits: CareVisit[];
  growthLogs: GrowthLog[];
  photos: TreePhoto[];
  scheduledTasks: ScheduledTask[];
  activeUserId: string;
}

export interface AddTreeInput {
  tag: string;
  species: string;
  botanical_name?: string;
  zone_id: string;
  location: string;
  map_x: number;
  map_y: number;
  lat?: number;
  lng?: number;
  planted_on: string;
  status: SurvivalStatus;
  initial_height_cm?: number;
  initial_trunk_cm?: number;
  photo_data_url?: string;
  photo_caption?: string;
}

export interface RecordVisitInput {
  tree_id: string;
  date: string;
  action: CareAction;
  note: string;
  new_status?: SurvivalStatus | '';
  photo_data_url?: string;
  photo_caption?: string;
}

export interface BatchCareInput {
  tree_ids: string[];
  date: string;
  action: CareAction;
  note: string;
}

export interface AddGrowthLogInput {
  tree_id: string;
  date: string;
  height_cm: number;
  trunk_diameter_cm?: number;
  canopy_spread_cm?: number;
  notes?: string;
}

export interface ScheduleTaskInput {
  tree_id: string;
  task_type: TaskType;
  due_date: string;
  assigned_user_id: string;
  notes?: string;
}

export interface CompleteTaskInput {
  task_id: string;
  note: string;
  new_status?: SurvivalStatus | '';
  photo_data_url?: string;
  photo_caption?: string;
}

export interface EngineResult<T = void> {
  ok: boolean;
  httpStatus: number;
  error?: string;
  field?: string;
  data?: T;
  nextState?: TrackerState;
}

let idCounter = 0;
function nextUid(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now()}-${idCounter}`;
}

export const VALID_SURVIVAL_STATUSES = new Set<SurvivalStatus>([
  'Healthy',
  'Needs Attention',
  'Critical',
  'Deceased / Removed',
]);

export const VALID_CARE_ACTIONS = new Set<CareAction>([
  'Watering',
  'Weeding',
  'Fertilizing',
  'Mulching',
  'Pruning',
  'Pest Treatment',
  'Health Inspection',
  'Status Update',
]);

export const VALID_TASK_TYPES = new Set<TaskType>([
  'Watering',
  'Weeding',
  'Fertilizing',
  'Mulching',
  'Pruning',
  'Pest Treatment',
  'Health Inspection',
]);

export function validatePhotoStoragePath(raw: unknown): {
  ok: boolean;
  error?: string;
} {
  if (raw === undefined || raw === null || raw === '') return { ok: true };
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Photo payload must be a valid image string.' };
  }
  const trimmed = raw.trim();
  if (trimmed.length > 95000) {
    return {
      ok: false,
      error: 'Compressed photo exceeds the 95,000-character cloud storage limit.',
    };
  }
  const isDataImage = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(
    trimmed
  );
  const isLocalAsset = trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/');
  const isHttps = /^https:\/\/[^\s]+$/i.test(trimmed);
  if (!isDataImage && !isLocalAsset && !isHttps) {
    return {
      ok: false,
      error: 'Photo must be a JPEG, PNG, or WebP image data URL or valid asset path.',
    };
  }
  return { ok: true };
}

export function getActiveUser(state: TrackerState): User {
  return (
    state.users.find((u) => u.id === state.activeUserId) || state.users[0]
  );
}

export function isTagTaken(state: TrackerState, rawTag: string): boolean {
  const normalized = rawTag.trim().toUpperCase();
  if (!normalized) return false;
  return state.trees.some((t) => t.tag.trim().toUpperCase() === normalized);
}

export function addTreeRecord(
  state: TrackerState,
  input: AddTreeInput
): EngineResult<Tree> {
  const currentUser = getActiveUser(state);
  const normalizedTag =
    typeof input?.tag === 'string' ? input.tag.trim().toUpperCase() : '';
  const speciesStr =
    typeof input?.species === 'string' ? input.species.trim() : '';
  const zoneIdStr =
    typeof input?.zone_id === 'string' ? input.zone_id.trim() : '';
  const plantedOnStr =
    typeof input?.planted_on === 'string' ? input.planted_on.trim() : '';

  if (!normalizedTag) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'tag',
      error: 'Physical tag is required.',
    };
  }
  if (
    normalizedTag.length < 2 ||
    normalizedTag.length > 40 ||
    !/^[A-Z0-9-]+$/.test(normalizedTag)
  ) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'tag',
      error:
        'Physical tag must be 2–40 characters using uppercase letters, digits, and hyphens only (e.g., GLA-NEEM-042).',
    };
  }
  if (isTagTaken(state, normalizedTag)) {
    return {
      ok: false,
      httpStatus: 409,
      field: 'tag',
      error: `Physical tag "${normalizedTag}" already exists in the campus register.`,
    };
  }
  if (!speciesStr) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'species',
      error: 'Species is required.',
    };
  }
  if (!zoneIdStr) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'zone_id',
      error: 'Campus zone is required.',
    };
  }
  if (!isValidCalendarDate(plantedOnStr) || isFutureDate(plantedOnStr)) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'planted_on',
      error: 'Plantation date must be a valid calendar date on or before today.',
    };
  }
  if (!VALID_SURVIVAL_STATUSES.has(input.status)) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'status',
      error: 'Invalid survival status selected.',
    };
  }
  if (
    input.status === 'Deceased / Removed' &&
    currentUser.role !== 'gardener'
  ) {
    return {
      ok: false,
      httpStatus: 403,
      field: 'status',
      error: 'Only Campus Gardeners can set status to Deceased / Removed.',
    };
  }
  const photoCheck = validatePhotoStoragePath(input.photo_data_url);
  if (!photoCheck.ok) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'photo_data_url',
      error: photoCheck.error,
    };
  }
  if (
    input.lat !== undefined &&
    (!Number.isFinite(input.lat) || input.lat < -90 || input.lat > 90)
  ) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'lat',
      error: 'Latitude must be between -90 and 90 degrees.',
    };
  }
  if (
    input.lng !== undefined &&
    (!Number.isFinite(input.lng) || input.lng < -180 || input.lng > 180)
  ) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'lng',
      error: 'Longitude must be between -180 and 180 degrees.',
    };
  }
  if (
    input.initial_height_cm !== undefined &&
    (!Number.isFinite(input.initial_height_cm) ||
      input.initial_height_cm < 1 ||
      input.initial_height_cm > 5000)
  ) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'initial_height_cm',
      error: 'Baseline height must be between 1 and 5000 cm.',
    };
  }
  if (
    input.initial_trunk_cm !== undefined &&
    (!Number.isFinite(input.initial_trunk_cm) ||
      input.initial_trunk_cm < 0.1 ||
      input.initial_trunk_cm > 500)
  ) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'initial_trunk_cm',
      error: 'Baseline trunk diameter must be between 0.1 and 500 cm.',
    };
  }

  const nowISO = new Date().toISOString();
  const speciesMeta = SPECIES_CATALOG.find(
    (s) => s.common.toLowerCase() === speciesStr.toLowerCase()
  );
  const zone = state.zones.find((z) => z.id === zoneIdStr);
  const treeId = nextUid('tree');

  const safeMapX = Math.min(98, Math.max(2, Number(input.map_x) || 50));
  const safeMapY = Math.min(98, Math.max(2, Number(input.map_y) || 50));
  const defaultLat = zone?.center.lat ?? 27.6061;
  const defaultLng = zone?.center.lng ?? 77.5944;
  const locationStr =
    typeof input.location === 'string' ? input.location.trim() : '';

  const newTree: Tree = {
    id: treeId,
    tag: normalizedTag,
    species: speciesStr.slice(0, 80),
    botanical_name: (
      (typeof input.botanical_name === 'string' ? input.botanical_name.trim() : '') ||
      speciesMeta?.botanical ||
      'Campus Species'
    ).slice(0, 120),
    zone_id: zoneIdStr,
    location: (
      locationStr || `${zone?.name || 'Campus'} · Registered Spot`
    ).slice(0, 180),
    map_x: safeMapX,
    map_y: safeMapY,
    lat:
      typeof input.lat === 'number' && Number.isFinite(input.lat)
        ? Number(input.lat.toFixed(6))
        : Number((defaultLat + (50 - safeMapY) * 0.000018).toFixed(6)),
    lng:
      typeof input.lng === 'number' && Number.isFinite(input.lng)
        ? Number(input.lng.toFixed(6))
        : Number((defaultLng + (safeMapX - 50) * 0.000024).toFixed(6)),
    planted_on: plantedOnStr,
    status: input.status,
    status_updated_at: nowISO,
    status_updated_by: currentUser.id,
    created_by: currentUser.id,
    created_at: nowISO,
    updated_at: nowISO,
  };

  const initialVisit: CareVisit = {
    id: nextUid('visit'),
    tree_id: treeId,
    volunteer_id: currentUser.id,
    date: plantedOnStr,
    action: 'Status Update',
    note: `Tree ${normalizedTag} registered in ${zone?.name || 'campus'} with initial status ${input.status}.`.slice(
      0,
      1000
    ),
    recorded_status: input.status,
    created_at: nowISO,
  };

  const newGrowthLogs: GrowthLog[] = [];
  if (input.initial_height_cm !== undefined) {
    newGrowthLogs.push({
      id: nextUid('growth'),
      tree_id: treeId,
      recorded_by: currentUser.id,
      date: plantedOnStr,
      height_cm: input.initial_height_cm,
      trunk_diameter_cm: input.initial_trunk_cm,
      notes: 'Initial baseline measurement at registration.',
      created_at: nowISO,
    });
  }

  const newPhotos: TreePhoto[] = [];
  if (input.photo_data_url) {
    newPhotos.push({
      id: nextUid('photo'),
      tree_id: treeId,
      care_visit_id: initialVisit.id,
      uploaded_by: currentUser.id,
      date: plantedOnStr,
      storage_path: input.photo_data_url,
      caption: (
        (typeof input.photo_caption === 'string' ? input.photo_caption.trim() : '') ||
        `Initial registration photo · ${normalizedTag}`
      ).slice(0, 240),
      created_at: nowISO,
    });
  }

  return {
    ok: true,
    httpStatus: 201,
    data: newTree,
    nextState: {
      ...state,
      trees: [newTree, ...state.trees],
      careVisits: [initialVisit, ...state.careVisits],
      growthLogs: [...newGrowthLogs, ...state.growthLogs],
      photos: [...newPhotos, ...state.photos],
    },
  };
}

export function updateTreeStatusRecord(
  state: TrackerState,
  treeId: string,
  newStatus: SurvivalStatus,
  note: string
): EngineResult {
  const currentUser = getActiveUser(state);
  const tree = state.trees.find((t) => t.id === treeId);
  if (!tree) return { ok: false, httpStatus: 404, error: 'Tree not found.' };

  if (!VALID_SURVIVAL_STATUSES.has(newStatus)) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'status',
      error: 'Invalid survival status selected.',
    };
  }

  if (
    newStatus === 'Deceased / Removed' &&
    currentUser.role !== 'gardener'
  ) {
    return {
      ok: false,
      httpStatus: 403,
      error:
        'Permission denied: Eco-Club Volunteers cannot mark a tree Deceased / Removed.',
    };
  }

  const trimmedNote = typeof note === 'string' ? note.trim() : '';
  if (trimmedNote.length < 3) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'note',
      error: 'Please enter a brief status change note (at least 3 characters).',
    };
  }

  const nowISO = new Date().toISOString();
  const todayISO = getTodayISO();
  const visit: CareVisit = {
    id: nextUid('visit'),
    tree_id: treeId,
    volunteer_id: currentUser.id,
    date: todayISO >= tree.planted_on ? todayISO : tree.planted_on,
    action: 'Status Update',
    note: trimmedNote.slice(0, 1000),
    recorded_status: newStatus,
    created_at: nowISO,
  };

  return {
    ok: true,
    httpStatus: 200,
    nextState: {
      ...state,
      trees: state.trees.map((t) =>
        t.id === treeId
          ? {
              ...t,
              status: newStatus,
              status_updated_at: nowISO,
              status_updated_by: currentUser.id,
              updated_at: nowISO,
            }
          : t
      ),
      careVisits: [visit, ...state.careVisits],
    },
  };
}

export function recordCareVisitRecord(
  state: TrackerState,
  input: RecordVisitInput
): EngineResult<CareVisit> {
  const currentUser = getActiveUser(state);
  const tree = state.trees.find((t) => t.id === input.tree_id);
  if (!tree) return { ok: false, httpStatus: 404, error: 'Tree not found.' };

  if (!isValidCalendarDate(input.date) || isFutureDate(input.date)) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'date',
      error: 'Visit date must be a valid date on or before today.',
    };
  }
  if (input.date < tree.planted_on) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'date',
      error: 'Care visit date cannot precede the tree’s plantation date.',
    };
  }
  if (!input.action || !VALID_CARE_ACTIONS.has(input.action)) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'action',
      error: 'Valid care action is required.',
    };
  }
  const trimmedNote = typeof input?.note === 'string' ? input.note.trim() : '';
  if (trimmedNote.length < 3) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'note',
      error: 'Observation note must be at least 3 characters.',
    };
  }
  if (
    input.new_status &&
    !VALID_SURVIVAL_STATUSES.has(input.new_status)
  ) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'new_status',
      error: 'Invalid survival status selected.',
    };
  }
  if (
    input.new_status === 'Deceased / Removed' &&
    currentUser.role !== 'gardener'
  ) {
    return {
      ok: false,
      httpStatus: 403,
      field: 'new_status',
      error: 'Only Campus Gardeners can mark a tree Deceased / Removed.',
    };
  }
  const photoCheck = validatePhotoStoragePath(input.photo_data_url);
  if (!photoCheck.ok) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'photo_data_url',
      error: photoCheck.error,
    };
  }

  const nowISO = new Date().toISOString();
  const visitId = nextUid('visit');
  const resultingStatus = input.new_status || undefined;

  const visit: CareVisit = {
    id: visitId,
    tree_id: tree.id,
    volunteer_id: currentUser.id,
    date: input.date,
    action: input.action,
    note: trimmedNote.slice(0, 1000),
    recorded_status: resultingStatus,
    created_at: nowISO,
  };

  const newPhotos: TreePhoto[] = [];
  if (input.photo_data_url) {
    newPhotos.push({
      id: nextUid('photo'),
      tree_id: tree.id,
      care_visit_id: visitId,
      uploaded_by: currentUser.id,
      date: input.date,
      storage_path: input.photo_data_url,
      caption: (input.photo_caption?.trim() || `${input.action} visit photo`).slice(
        0,
        240
      ),
      created_at: nowISO,
    });
  }

  return {
    ok: true,
    httpStatus: 201,
    data: visit,
    nextState: {
      ...state,
      careVisits: [visit, ...state.careVisits],
      photos: [...newPhotos, ...state.photos],
      trees: state.trees.map((t) => {
        if (t.id !== tree.id) return t;
        if (resultingStatus) {
          return {
            ...t,
            status: resultingStatus,
            status_updated_at: nowISO,
            status_updated_by: currentUser.id,
            updated_at: nowISO,
          };
        }
        return { ...t, updated_at: nowISO };
      }),
    },
  };
}

export function recordBatchCareRound(
  state: TrackerState,
  input: BatchCareInput
): EngineResult<number> {
  const currentUser = getActiveUser(state);
  const treeIds = Array.isArray(input?.tree_ids) ? input.tree_ids : [];
  if (treeIds.length === 0) {
    return {
      ok: false,
      httpStatus: 400,
      error: 'Select at least one active tree for the field round.',
    };
  }
  if (!isValidCalendarDate(input.date) || isFutureDate(input.date)) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'date',
      error: 'Field round date must be valid and not in the future.',
    };
  }
  const trimmedNote = typeof input?.note === 'string' ? input.note.trim() : '';
  if (trimmedNote.length < 3) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'note',
      error: 'Enter a field round note (at least 3 characters).',
    };
  }

  const targetTrees = state.trees.filter(
    (t) => treeIds.includes(t.id) && t.status !== 'Deceased / Removed'
  );
  if (targetTrees.length === 0) {
    return {
      ok: false,
      httpStatus: 400,
      error: 'No active trees selected. Deceased / Removed trees cannot receive batch care.',
    };
  }

  for (const t of targetTrees) {
    if (input.date < t.planted_on) {
      return {
        ok: false,
        httpStatus: 400,
        field: 'date',
        error: `Field round date (${input.date}) precedes plantation date of ${t.tag} (${t.planted_on}).`,
      };
    }
  }

  if (!input.action || !VALID_CARE_ACTIONS.has(input.action)) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'action',
      error: 'Valid care action is required.',
    };
  }

  const nowISO = new Date().toISOString();
  const createdVisits: CareVisit[] = targetTrees.map((t) => ({
    id: nextUid('visit'),
    tree_id: t.id,
    volunteer_id: currentUser.id,
    date: input.date,
    action: input.action,
    note: `[Batch Field Round] ${trimmedNote}`.slice(0, 1000),
    created_at: nowISO,
  }));

  const updatedIds = new Set(targetTrees.map((t) => t.id));
  return {
    ok: true,
    httpStatus: 201,
    data: createdVisits.length,
    nextState: {
      ...state,
      careVisits: [...createdVisits, ...state.careVisits],
      trees: state.trees.map((t) =>
        updatedIds.has(t.id) ? { ...t, updated_at: nowISO } : t
      ),
    },
  };
}

export function addGrowthRecord(
  state: TrackerState,
  input: AddGrowthLogInput
): EngineResult<GrowthLog> {
  const currentUser = getActiveUser(state);
  const tree = state.trees.find((t) => t.id === input.tree_id);
  if (!tree) return { ok: false, httpStatus: 404, error: 'Tree not found.' };
  if (tree.status === 'Deceased / Removed') {
    return {
      ok: false,
      httpStatus: 400,
      error: 'Cannot log growth measurements for a Deceased / Removed tree.',
    };
  }
  if (!isValidCalendarDate(input.date) || isFutureDate(input.date)) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'date',
      error: 'Measurement date cannot be in the future.',
    };
  }
  if (input.date < tree.planted_on) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'date',
      error: 'Measurement date cannot precede the tree’s plantation date.',
    };
  }
  if (!Number.isFinite(input.height_cm) || input.height_cm < 1 || input.height_cm > 5000) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'height_cm',
      error: 'Enter a valid height between 1 and 5000 cm.',
    };
  }
  if (
    input.trunk_diameter_cm !== undefined &&
    (!Number.isFinite(input.trunk_diameter_cm) ||
      input.trunk_diameter_cm < 0.1 ||
      input.trunk_diameter_cm > 500)
  ) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'trunk_diameter_cm',
      error: 'Trunk diameter must be between 0.1 and 500 cm.',
    };
  }
  if (
    input.canopy_spread_cm !== undefined &&
    (!Number.isFinite(input.canopy_spread_cm) ||
      input.canopy_spread_cm < 1 ||
      input.canopy_spread_cm > 3000)
  ) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'canopy_spread_cm',
      error: 'Canopy spread must be between 1 and 3000 cm.',
    };
  }

  const nowISO = new Date().toISOString();
  const log: GrowthLog = {
    id: nextUid('growth'),
    tree_id: tree.id,
    recorded_by: currentUser.id,
    date: input.date,
    height_cm: Number(input.height_cm),
    trunk_diameter_cm:
      input.trunk_diameter_cm !== undefined
        ? Number(input.trunk_diameter_cm)
        : undefined,
    canopy_spread_cm:
      input.canopy_spread_cm !== undefined
        ? Number(input.canopy_spread_cm)
        : undefined,
    notes:
      typeof input.notes === 'string' && input.notes.trim()
        ? input.notes.trim().slice(0, 400)
        : undefined,
    created_at: nowISO,
  };

  return {
    ok: true,
    httpStatus: 201,
    data: log,
    nextState: {
      ...state,
      growthLogs: [log, ...state.growthLogs],
    },
  };
}

export function scheduleTaskRecord(
  state: TrackerState,
  input: ScheduleTaskInput
): EngineResult<ScheduledTask> {
  const currentUser = getActiveUser(state);
  const tree = state.trees.find((t) => t.id === input.tree_id);
  if (!tree) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'tree_id',
      error: 'Please select a tree.',
    };
  }
  if (tree.status === 'Deceased / Removed') {
    return {
      ok: false,
      httpStatus: 400,
      field: 'tree_id',
      error: 'Cannot schedule care tasks for a Deceased / Removed tree.',
    };
  }
  if (!VALID_TASK_TYPES.has(input.task_type)) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'task_type',
      error: 'Invalid maintenance task type selected.',
    };
  }
  if (!isValidCalendarDate(input.due_date)) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'due_date',
      error: 'Valid due date required.',
    };
  }
  if (
    typeof input.assigned_user_id !== 'string' ||
    !input.assigned_user_id.trim()
  ) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'assigned_user_id',
      error: 'Please select a valid team member.',
    };
  }
  if (
    currentUser.role === 'volunteer' &&
    input.assigned_user_id !== currentUser.id
  ) {
    return {
      ok: false,
      httpStatus: 403,
      field: 'assigned_user_id',
      error: 'Eco-Club Volunteers can only self-assign tasks.',
    };
  }

  const nowISO = new Date().toISOString();
  const newTask: ScheduledTask = {
    id: nextUid('task'),
    tree_id: tree.id,
    task_type: input.task_type,
    due_date: input.due_date,
    assigned_user_id:
      currentUser.role === 'volunteer' ? currentUser.id : input.assigned_user_id,
    status: 'scheduled',
    notes:
      typeof input.notes === 'string' && input.notes.trim()
        ? input.notes.trim().slice(0, 500)
        : undefined,
    created_by: currentUser.id,
    created_at: nowISO,
  };

  return {
    ok: true,
    httpStatus: 201,
    data: newTask,
    nextState: {
      ...state,
      scheduledTasks: [newTask, ...state.scheduledTasks],
    },
  };
}

export function completeTaskRecord(
  state: TrackerState,
  input: CompleteTaskInput
): EngineResult {
  const currentUser = getActiveUser(state);
  const task = state.scheduledTasks.find((t) => t.id === input.task_id);
  if (!task) return { ok: false, httpStatus: 404, error: 'Task not found.' };
  if (task.status !== 'scheduled') {
    return {
      ok: false,
      httpStatus: 409,
      error: `Task is already ${task.status} and cannot be completed again.`,
    };
  }
  const tree = state.trees.find((t) => t.id === task.tree_id);
  if (!tree) return { ok: false, httpStatus: 404, error: 'Associated tree not found.' };

  const trimmedNote = typeof input?.note === 'string' ? input.note.trim() : '';
  if (trimmedNote.length < 3) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'note',
      error: 'Completion note is required (at least 3 characters).',
    };
  }
  if (
    input.new_status &&
    !VALID_SURVIVAL_STATUSES.has(input.new_status)
  ) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'new_status',
      error: 'Invalid survival status selected.',
    };
  }
  if (
    input.new_status === 'Deceased / Removed' &&
    currentUser.role !== 'gardener'
  ) {
    return {
      ok: false,
      httpStatus: 403,
      field: 'new_status',
      error: 'Only Campus Gardeners can mark a tree Deceased / Removed.',
    };
  }
  const photoCheck = validatePhotoStoragePath(input.photo_data_url);
  if (!photoCheck.ok) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'photo_data_url',
      error: photoCheck.error,
    };
  }

  const nowISO = new Date().toISOString();
  const todayISO = getTodayISO();
  const visitId = nextUid('visit');
  const resultingStatus = input.new_status || undefined;

  const visit: CareVisit = {
    id: visitId,
    tree_id: tree.id,
    volunteer_id: currentUser.id,
    date: todayISO >= tree.planted_on ? todayISO : tree.planted_on,
    action: task.task_type,
    note: trimmedNote.slice(0, 1000),
    recorded_status: resultingStatus,
    linked_task_id: task.id,
    created_at: nowISO,
  };

  const newPhotos: TreePhoto[] = [];
  if (input.photo_data_url) {
    newPhotos.push({
      id: nextUid('photo'),
      tree_id: tree.id,
      care_visit_id: visitId,
      uploaded_by: currentUser.id,
      date: visit.date,
      storage_path: input.photo_data_url,
      caption: (
        input.photo_caption?.trim() || `${task.task_type} completion photo`
      ).slice(0, 240),
      created_at: nowISO,
    });
  }

  return {
    ok: true,
    httpStatus: 200,
    nextState: {
      ...state,
      scheduledTasks: state.scheduledTasks.map((t) =>
        t.id === task.id
          ? {
              ...t,
              status: 'completed',
              completed_at: nowISO,
              completion_care_visit_id: visitId,
            }
          : t
      ),
      careVisits: [visit, ...state.careVisits],
      photos: [...newPhotos, ...state.photos],
      trees: state.trees.map((tr) => {
        if (tr.id !== tree.id) return tr;
        if (resultingStatus) {
          return {
            ...tr,
            status: resultingStatus,
            status_updated_at: nowISO,
            status_updated_by: currentUser.id,
            updated_at: nowISO,
          };
        }
        return { ...tr, updated_at: nowISO };
      }),
    },
  };
}

export function cancelTaskRecord(
  state: TrackerState,
  taskId: string,
  reason: string
): EngineResult {
  const currentUser = getActiveUser(state);
  const task = state.scheduledTasks.find((t) => t.id === taskId);
  if (!task) return { ok: false, httpStatus: 404, error: 'Task not found.' };
  if (task.status !== 'scheduled') {
    return {
      ok: false,
      httpStatus: 409,
      error: `Task is already ${task.status}.`,
    };
  }

  const isOwner =
    task.assigned_user_id === currentUser.id ||
    task.created_by === currentUser.id;
  if (currentUser.role === 'volunteer' && !isOwner) {
    return {
      ok: false,
      httpStatus: 403,
      error: 'Eco-Club Volunteers can only cancel their own tasks.',
    };
  }

  const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
  if (trimmedReason.length < 3) {
    return {
      ok: false,
      httpStatus: 400,
      field: 'reason',
      error: 'Please enter a brief cancellation reason (at least 3 characters).',
    };
  }

  const nowISO = new Date().toISOString();
  return {
    ok: true,
    httpStatus: 200,
    nextState: {
      ...state,
      scheduledTasks: state.scheduledTasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status: 'cancelled',
              cancelled_at: nowISO,
              cancellation_reason: trimmedReason.slice(0, 400),
            }
          : t
      ),
    },
  };
}

export interface SnapshotIssue {
  collection: 'trees' | 'careVisits' | 'growthLogs' | 'photos' | 'scheduledTasks';
  recordId: string;
  code: string;
  message: string;
}

export interface SnapshotVerificationResult {
  valid: boolean;
  counts: {
    trees: number;
    careVisits: number;
    growthLogs: number;
    photos: number;
    scheduledTasks: number;
  };
  issues: SnapshotIssue[];
}

export function verifyTrackerSnapshot(input: {
  trees: Tree[];
  careVisits: CareVisit[];
  growthLogs: GrowthLog[];
  photos: TreePhoto[];
  scheduledTasks: ScheduledTask[];
}): SnapshotVerificationResult {
  const issues: SnapshotIssue[] = [];
  const treeMap = new Map<string, Tree>();
  const seenTags = new Map<string, string>();
  const trees = Array.isArray(input.trees) ? input.trees : [];
  const careVisits = Array.isArray(input.careVisits) ? input.careVisits : [];
  const growthLogs = Array.isArray(input.growthLogs) ? input.growthLogs : [];
  const photos = Array.isArray(input.photos) ? input.photos : [];
  const scheduledTasks = Array.isArray(input.scheduledTasks) ? input.scheduledTasks : [];

  for (let i = 0; i < trees.length; i++) {
    const tree = trees[i];
    if (!tree || typeof tree !== 'object') {
      issues.push({
        collection: 'trees',
        recordId: `index-${i}`,
        code: 'INVALID_RECORD',
        message: `Tree record at index ${i} is not a valid object.`,
      });
      continue;
    }
    const treeId = typeof tree.id === 'string' && tree.id.trim() ? tree.id : `index-${i}`;
    treeMap.set(treeId, tree);
    const rawTag = typeof tree.tag === 'string' ? tree.tag : '';
    const normalizedTag = rawTag.trim().toUpperCase();
    if (!normalizedTag || !/^[A-Z0-9-]{2,40}$/.test(normalizedTag)) {
      issues.push({
        collection: 'trees',
        recordId: treeId,
        code: 'INVALID_TAG',
        message: `Tree ${treeId} has an invalid physical tag "${rawTag}".`,
      });
    } else {
      const existingOwner = seenTags.get(normalizedTag);
      if (existingOwner) {
        issues.push({
          collection: 'trees',
          recordId: treeId,
          code: 'DUPLICATE_TAG',
          message: `Duplicate physical tag "${normalizedTag}" shared with tree ${existingOwner}.`,
        });
      } else {
        seenTags.set(normalizedTag, treeId);
      }
    }

    const plantedOn = typeof tree.planted_on === 'string' ? tree.planted_on : '';
    if (!isValidCalendarDate(plantedOn) || isFutureDate(plantedOn)) {
      issues.push({
        collection: 'trees',
        recordId: treeId,
        code: 'INVALID_PLANTED_DATE',
        message: `Tree ${rawTag || treeId} has invalid or future plantation date "${plantedOn}".`,
      });
    }
    if (typeof tree.status !== 'string' || !VALID_SURVIVAL_STATUSES.has(tree.status)) {
      issues.push({
        collection: 'trees',
        recordId: treeId,
        code: 'INVALID_STATUS',
        message: `Tree ${rawTag || treeId} has unsupported status "${String(tree.status ?? '')}".`,
      });
    }
    if (
      !Number.isFinite(tree.lat) ||
      tree.lat < -90 ||
      tree.lat > 90 ||
      !Number.isFinite(tree.lng) ||
      tree.lng < -180 ||
      tree.lng > 180
    ) {
      issues.push({
        collection: 'trees',
        recordId: treeId,
        code: 'INVALID_COORDS',
        message: `Tree ${rawTag || treeId} has out-of-range GPS coordinates.`,
      });
    }
  }

  for (let i = 0; i < careVisits.length; i++) {
    const visit = careVisits[i];
    if (!visit || typeof visit !== 'object') {
      issues.push({
        collection: 'careVisits',
        recordId: `index-${i}`,
        code: 'INVALID_RECORD',
        message: `Care visit record at index ${i} is not a valid object.`,
      });
      continue;
    }
    const visitId = typeof visit.id === 'string' && visit.id.trim() ? visit.id : `index-${i}`;
    if (typeof visit.tree_id !== 'string' || !treeMap.has(visit.tree_id)) {
      issues.push({
        collection: 'careVisits',
        recordId: visitId,
        code: 'ORPHAN_CARE_VISIT',
        message: `Care visit ${visitId} references missing tree ${String(visit.tree_id ?? '')}.`,
      });
    }
    const visitDate = typeof visit.date === 'string' ? visit.date : '';
    if (!isValidCalendarDate(visitDate) || isFutureDate(visitDate)) {
      issues.push({
        collection: 'careVisits',
        recordId: visitId,
        code: 'INVALID_VISIT_DATE',
        message: `Care visit ${visitId} has invalid or future date "${visitDate}".`,
      });
    }
    if (typeof visit.note !== 'string' || visit.note.trim().length < 3 || visit.note.length > 1000) {
      issues.push({
        collection: 'careVisits',
        recordId: visitId,
        code: 'INVALID_VISIT_NOTE',
        message: `Care visit ${visitId} note length violates schema bounds (3–1000 chars).`,
      });
    }
  }

  for (let i = 0; i < growthLogs.length; i++) {
    const log = growthLogs[i];
    if (!log || typeof log !== 'object') {
      issues.push({
        collection: 'growthLogs',
        recordId: `index-${i}`,
        code: 'INVALID_RECORD',
        message: `Growth log record at index ${i} is not a valid object.`,
      });
      continue;
    }
    const logId = typeof log.id === 'string' && log.id.trim() ? log.id : `index-${i}`;
    if (typeof log.tree_id !== 'string' || !treeMap.has(log.tree_id)) {
      issues.push({
        collection: 'growthLogs',
        recordId: logId,
        code: 'ORPHAN_GROWTH_LOG',
        message: `Growth log ${logId} references missing tree ${String(log.tree_id ?? '')}.`,
      });
    }
    if (!Number.isFinite(log.height_cm) || log.height_cm < 1 || log.height_cm > 5000) {
      issues.push({
        collection: 'growthLogs',
        recordId: logId,
        code: 'INVALID_HEIGHT',
        message: `Growth log ${logId} height (${String(log.height_cm ?? '')} cm) is out of range (1–5000 cm).`,
      });
    }
  }

  for (let i = 0; i < photos.length; i++) {
    const photo = photos[i];
    if (!photo || typeof photo !== 'object') {
      issues.push({
        collection: 'photos',
        recordId: `index-${i}`,
        code: 'INVALID_RECORD',
        message: `Photo record at index ${i} is not a valid object.`,
      });
      continue;
    }
    const photoId = typeof photo.id === 'string' && photo.id.trim() ? photo.id : `index-${i}`;
    if (typeof photo.tree_id !== 'string' || !treeMap.has(photo.tree_id)) {
      issues.push({
        collection: 'photos',
        recordId: photoId,
        code: 'ORPHAN_PHOTO',
        message: `Photo ${photoId} references missing tree ${String(photo.tree_id ?? '')}.`,
      });
    }
    const storagePath = typeof photo.storage_path === 'string' ? photo.storage_path : '';
    const photoCheck = validatePhotoStoragePath(storagePath);
    if (!photoCheck.ok || !storagePath) {
      issues.push({
        collection: 'photos',
        recordId: photoId,
        code: 'INVALID_PHOTO_PAYLOAD',
        message: photoCheck.error || `Photo ${photoId} has empty or oversized storage path.`,
      });
    }
  }

  for (let i = 0; i < scheduledTasks.length; i++) {
    const task = scheduledTasks[i];
    if (!task || typeof task !== 'object') {
      issues.push({
        collection: 'scheduledTasks',
        recordId: `index-${i}`,
        code: 'INVALID_RECORD',
        message: `Scheduled task record at index ${i} is not a valid object.`,
      });
      continue;
    }
    const taskId = typeof task.id === 'string' && task.id.trim() ? task.id : `index-${i}`;
    if (typeof task.tree_id !== 'string' || !treeMap.has(task.tree_id)) {
      issues.push({
        collection: 'scheduledTasks',
        recordId: taskId,
        code: 'ORPHAN_TASK',
        message: `Scheduled task ${taskId} references missing tree ${String(task.tree_id ?? '')}.`,
      });
    }
    if (task.status === 'completed' && (typeof task.completion_care_visit_id !== 'string' || !task.completion_care_visit_id.trim())) {
      issues.push({
        collection: 'scheduledTasks',
        recordId: taskId,
        code: 'TASK_MISSING_VISIT_LINK',
        message: `Completed task ${taskId} is missing completion_care_visit_id.`,
      });
    }
    if (
      task.status === 'cancelled' &&
      (typeof task.cancellation_reason !== 'string' || task.cancellation_reason.trim().length < 3)
    ) {
      issues.push({
        collection: 'scheduledTasks',
        recordId: taskId,
        code: 'TASK_MISSING_CANCEL_REASON',
        message: `Cancelled task ${taskId} is missing a valid cancellation_reason.`,
      });
    }
  }

  return {
    valid: issues.length === 0,
    counts: {
      trees: trees.length,
      careVisits: careVisits.length,
      growthLogs: growthLogs.length,
      photos: photos.length,
      scheduledTasks: scheduledTasks.length,
    },
    issues,
  };
}
