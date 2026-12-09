export type UserRole = 'volunteer' | 'gardener';

export type SurvivalStatus =
  | 'Healthy'
  | 'Needs Attention'
  | 'Critical'
  | 'Deceased / Removed';

export type CareAction =
  | 'Watering'
  | 'Weeding'
  | 'Fertilizing'
  | 'Mulching'
  | 'Pruning'
  | 'Pest Treatment'
  | 'Health Inspection'
  | 'Status Update';

export type TaskType =
  | 'Watering'
  | 'Weeding'
  | 'Fertilizing'
  | 'Mulching'
  | 'Pruning'
  | 'Pest Treatment'
  | 'Health Inspection';

export type TaskLifecycleStatus =
  | 'scheduled'
  | 'overdue'
  | 'completed'
  | 'cancelled';

export interface User {
  id: string;
  name: string;
  role: UserRole;
  email: string;
  department: string;
  created_at: string;
}

export interface Zone {
  id: string;
  name: string;
  code: string;
  description: string;
  center: {
    lat: number;
    lng: number;
  };
  bounds: [[number, number], [number, number]];
  map_layout: {
    x: number;
    y: number;
    w: number;
    h: number;
  };
}

export interface Tree {
  id: string;
  tag: string;
  species: string;
  botanical_name: string;
  zone_id: string;
  location: string;
  map_x: number;
  map_y: number;
  lat: number;
  lng: number;
  planted_on: string;
  status: SurvivalStatus;
  status_updated_at: string;
  status_updated_by: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CareVisit {
  id: string;
  tree_id: string;
  volunteer_id: string;
  date: string;
  action: CareAction;
  note: string;
  recorded_status?: SurvivalStatus;
  linked_task_id?: string;
  created_at: string;
}

export interface GrowthLog {
  id: string;
  tree_id: string;
  recorded_by: string;
  date: string;
  height_cm: number;
  trunk_diameter_cm?: number;
  canopy_spread_cm?: number;
  notes?: string;
  created_at: string;
}

export interface TreePhoto {
  id: string;
  tree_id: string;
  care_visit_id?: string;
  uploaded_by: string;
  date: string;
  storage_path: string;
  caption?: string;
  created_at: string;
}

export interface ScheduledTask {
  id: string;
  tree_id: string;
  task_type: TaskType;
  due_date: string;
  assigned_user_id: string;
  status: 'scheduled' | 'completed' | 'cancelled';
  notes?: string;
  completed_at?: string;
  completion_care_visit_id?: string;
  cancelled_at?: string;
  cancellation_reason?: string;
  created_by: string;
  created_at: string;
}

export type SoilMoisture = 'Dry' | 'Optimal / Moist' | 'Waterlogged' | 'Unknown';

export type AIConfidenceLevel = 'high' | 'medium' | 'low' | 'insufficient_data';

export interface AIAssessmentInput {
  species: string;
  planted_on: string;
  observed_symptoms: string[];
  soil_moisture: SoilMoisture;
  user_raw_notes: string;
}

export interface AIAssessmentResult {
  execution_mode: 'Labelled Mock (Deterministic)' | 'Live API Connected';
  confidence_level: AIConfidenceLevel;
  suggested_status: Exclude<SurvivalStatus, 'Deceased / Removed'> | null;
  visual_findings?: string;
  drafted_visit_note: string;
  recommended_follow_up: {
    action: TaskType;
    suggested_days_from_now: number;
    summary: string;
  } | null;
  caution_disclaimer: string;
  abstained_reason?: string;
}

export interface TreesFilterPreset {
  nonce?: number;
  searchQuery?: string;
  activityFilter?: 'active' | 'all' | 'inactive';
  statusFilter?: 'all' | SurvivalStatus;
  zoneFilter?: string;
  speciesFilter?: string;
  onlyNeedsCheckup?: boolean;
}

export interface ScheduleFilterPreset {
  nonce?: number;
  statusFilter?: 'all' | 'open' | TaskLifecycleStatus;
  zoneFilter?: string;
  assigneeFilter?: string;
}

export type AppRoute =
  | { name: 'trees'; preset?: TreesFilterPreset }
  | { name: 'add-tree' }
  | { name: 'tree-details'; treeId: string }
  | { name: 'schedule'; preset?: ScheduleFilterPreset }
  | { name: 'reports' }
  | { name: 'leaderboard' };
