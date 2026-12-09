import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { buildSeedData, SEED_USERS, SEED_ZONES } from '../data/seedData';
import {
  ADMIN_EMAIL,
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGooglePopup,
  signOutFirebase,
} from '../firebase';
import {
  AppRoute,
  CareVisit,
  GrowthLog,
  ScheduledTask,
  SurvivalStatus,
  Tree,
  TreePhoto,
  User,
  UserRole,
  Zone,
} from '../types/tracker';
import {
  addGrowthRecord,
  AddGrowthLogInput,
  addTreeRecord,
  AddTreeInput,
  BatchCareInput,
  cancelTaskRecord,
  completeTaskRecord,
  CompleteTaskInput,
  getActiveUser,
  isTagTaken,
  recordBatchCareRound as engineBatchCareRound,
  recordCareVisitRecord,
  RecordVisitInput,
  scheduleTaskRecord,
  ScheduleTaskInput,
  TrackerState,
  updateTreeStatusRecord,
} from '../utils/trackerEngine';

const STORAGE_KEY = 'gla_tree_tracker_prototype_v2';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  detail?: string;
}

export interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  field?: string;
  data?: T;
}

export interface BackendVerificationReport {
  ok: boolean;
  valid: boolean;
  checkedAt: string;
  counts: {
    trees: number;
    careVisits: number;
    growthLogs: number;
    photos: number;
    scheduledTasks: number;
  };
  issues: Array<{
    collection: string;
    recordId: string;
    code: string;
    message: string;
  }>;
  auditSummary?: {
    totalRegistered: number;
    activeTrees: number;
    survivalRatePct: number;
    careCompliance14dPct: number;
    annualCo2Kg: number;
  };
}

interface TrackerContextValue extends TrackerState {
  currentUser: User;
  route: AppRoute;
  campusName: string;
  setCampusName: (name: string) => void;
  navigate: (route: AppRoute) => void;
  switchUser: (userId: string) => void;
  switchRolePreset: (role: 'volunteer' | 'gardener') => void;
  resetDemoData: () => void;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  isTagDuplicate: (tag: string) => boolean;
  addTree: (input: AddTreeInput) => Promise<ActionResult<Tree>>;
  updateTreeStatus: (
    treeId: string,
    newStatus: SurvivalStatus,
    note: string
  ) => Promise<ActionResult>;
  recordCareVisit: (input: RecordVisitInput) => Promise<ActionResult<CareVisit>>;
  recordBatchCareRound: (input: BatchCareInput) => Promise<ActionResult<number>>;
  addGrowthLog: (input: AddGrowthLogInput) => Promise<ActionResult<GrowthLog>>;
  scheduleTask: (input: ScheduleTaskInput) => Promise<ActionResult<ScheduledTask>>;
  completeTask: (input: CompleteTaskInput) => Promise<ActionResult>;
  cancelTask: (taskId: string, reason: string) => Promise<ActionResult>;
  verifySavedRecordsInBackend: () => Promise<BackendVerificationReport | null>;
  getUserById: (id: string) => User | undefined;
  getZoneById: (id: string) => Zone | undefined;
  // Firebase Cloud Sync & Auth
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  syncMode: 'cloud' | 'local';
  cloudLoading: boolean;
  cloudSeeded: boolean;
  isAdminUser: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  initializeCloudSampleData: () => Promise<void>;
  updateMemberRole: (memberUid: string, nextRole: UserRole) => Promise<void>;
}

const TrackerContext = createContext<TrackerContextValue | null>(null);

function tsToISO(val: unknown, fallback = new Date().toISOString()): string {
  if (!val) return fallback;
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return fallback;
}

function parseHashToRoute(hash: string): AppRoute {
  const clean = hash.replace(/^#/, '') || '/trees';
  if (clean === '/trees/new') return { name: 'add-tree' };
  if (clean === '/schedule') return { name: 'schedule' };
  if (clean === '/reports') return { name: 'reports' };
  if (clean === '/leaderboard') return { name: 'leaderboard' };
  if (clean.startsWith('/trees/')) {
    const id = decodeURIComponent(clean.slice('/trees/'.length));
    if (id) return { name: 'tree-details', treeId: id };
  }
  return { name: 'trees' };
}

function routeToHash(route: AppRoute): string {
  switch (route.name) {
    case 'trees':
      return '#/trees';
    case 'add-tree':
      return '#/trees/new';
    case 'tree-details':
      return `#/trees/${encodeURIComponent(route.treeId)}`;
    case 'schedule':
      return '#/schedule';
    case 'reports':
      return '#/reports';
    case 'leaderboard':
      return '#/leaderboard';
  }
}

function loadInitialState(): TrackerState {
  const seed = buildSeedData();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TrackerState>;
      if (
        Array.isArray(parsed.trees) &&
        Array.isArray(parsed.careVisits) &&
        Array.isArray(parsed.scheduledTasks) &&
        Array.isArray(parsed.growthLogs)
      ) {
        const hydratedTrees = parsed.trees.map((t) => {
          const z = seed.zones.find((zn) => zn.id === t.zone_id);
          return {
            ...t,
            lat: typeof t.lat === 'number' ? t.lat : z?.center.lat ?? 27.6061,
            lng: typeof t.lng === 'number' ? t.lng : z?.center.lng ?? 77.5944,
          };
        });
        return {
          users: seed.users,
          zones: seed.zones,
          trees: hydratedTrees,
          careVisits: parsed.careVisits,
          growthLogs: parsed.growthLogs,
          photos: Array.isArray(parsed.photos) ? parsed.photos : seed.photos,
          scheduledTasks: parsed.scheduledTasks,
          activeUserId: parsed.activeUserId || seed.users[0].id,
        };
      }
    }
  } catch {
    // Fallback to clean seed data
  }
  return {
    ...seed,
    activeUserId: seed.users[0].id,
  };
}

export function TrackerProvider({ children }: { children: React.ReactNode }) {
  const [localState, setLocalState] = useState<TrackerState>(() => loadInitialState());
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudSeeded, setCloudSeeded] = useState(false);

  const [cloudMembers, setCloudMembers] = useState<User[]>([]);
  const [cloudTrees, setCloudTrees] = useState<Tree[]>([]);
  const [cloudVisits, setCloudVisits] = useState<CareVisit[]>([]);
  const [cloudGrowthLogs, setCloudGrowthLogs] = useState<GrowthLog[]>([]);
  const [cloudPhotos, setCloudPhotos] = useState<TreePhoto[]>([]);
  const [cloudTasks, setCloudTasks] = useState<ScheduledTask[]>([]);

  const [route, setRoute] = useState<AppRoute>(() =>
    parseHashToRoute(window.location.hash)
  );
  const [campusName, setCampusName] = useState('GLA University · Mathura Campus');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const quotaWarnedRef = useRef(false);

  const isCloudMode = Boolean(authReady && firebaseUser && firebaseUser.emailVerified);
  const syncMode: 'cloud' | 'local' = isCloudMode ? 'cloud' : 'local';
  const isAdminUser = Boolean(
    isCloudMode &&
      firebaseUser?.email &&
      firebaseUser.email.toLowerCase() === ADMIN_EMAIL
  );

  const pushToast = (toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  // Persist local preview state only when in local mode
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(localState));
      quotaWarnedRef.current = false;
    } catch {
      if (!quotaWarnedRef.current) {
        quotaWarnedRef.current = true;
        pushToast({
          type: 'error',
          title: 'Browser storage limit reached',
          detail:
            'Latest changes are active in this session, but large photos may exceed browser localStorage.',
        });
      }
    }
  }, [localState]);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashToRoute(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    if (!window.location.hash) {
      window.history.replaceState(null, '', '#/trees');
    }
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setCloudMembers([]);
        setCloudTrees([]);
        setCloudVisits([]);
        setCloudGrowthLogs([]);
        setCloudPhotos([]);
        setCloudTasks([]);
        setCloudSeeded(false);
        setCloudLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  // Bootstrap profile + live Firestore listeners when signed in
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) return;

    let cancelled = false;
    const uid = firebaseUser.uid;
    const isBootstrappedAdmin =
      firebaseUser.email?.toLowerCase() === ADMIN_EMAIL;
    const defaultRole: UserRole = isBootstrappedAdmin ? 'gardener' : 'volunteer';
    const displayName = (
      firebaseUser.displayName?.trim() ||
      firebaseUser.email?.split('@')[0] ||
      'GLA Member'
    ).slice(0, 100);
    const email = (firebaseUser.email || 'member@gla.ac.in').slice(0, 160);
    const defaultDept = isBootstrappedAdmin
      ? 'GLA University · Admin & Horticulture'
      : 'GLA University · Eco-Club';

    setCloudLoading(true);

    const bootstrapAndListen = async () => {
      // 1. Ensure private /users/{uid} and public /members/{uid} exist before campus reads
      try {
        const userRef = doc(db, 'users', uid);
        const memberRef = doc(db, 'members', uid);
        const [userSnap, memberSnap, seedSnap] = await Promise.all([
          getDoc(userRef),
          getDoc(memberRef),
          getDoc(doc(db, 'meta', 'seed')),
        ]);

        if (cancelled) return;
        setCloudSeeded(seedSnap.exists());

        if (!userSnap.exists() || !memberSnap.exists()) {
          const resolvedRole: UserRole =
            memberSnap.exists() && memberSnap.data()?.role === 'gardener'
              ? 'gardener'
              : userSnap.exists() && userSnap.data()?.role === 'gardener'
              ? 'gardener'
              : defaultRole;

          const batch = writeBatch(db);
          if (!userSnap.exists()) {
            batch.set(userRef, {
              uid,
              name: displayName,
              email,
              department: defaultDept,
              role: resolvedRole,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          if (!memberSnap.exists()) {
            batch.set(memberRef, {
              uid,
              name: displayName,
              role: resolvedRole,
              department: defaultDept,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
      } catch (err) {
        if (!cancelled) {
          setCloudLoading(false);
          handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
        }
        return;
      }

      if (cancelled) return;

      // 2. Attach bounded real-time listeners (limit 200 each)
      const unsubs: Array<() => void> = [];

      unsubs.push(
        onSnapshot(
          query(collection(db, 'members'), limit(200)),
          (snap) => {
            const list: User[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: data.uid || d.id,
                name: String(data.name || 'Campus Member'),
                role: data.role === 'gardener' ? 'gardener' : 'volunteer',
                email: d.id === uid ? email : '',
                department: String(data.department || 'GLA University'),
                created_at: tsToISO(data.updatedAt),
              };
            });
            setCloudMembers(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'members')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'trees'), limit(200)),
          (snap) => {
            const list: Tree[] = snap.docs
              .map((d) => {
                const data = d.data();
                return {
                  id: String(data.id || d.id),
                  tag: String(data.tag || ''),
                  species: String(data.species || ''),
                  botanical_name: String(data.botanical_name || ''),
                  zone_id: String(data.zone_id || ''),
                  location: String(data.location || ''),
                  map_x: Number(data.map_x ?? 50),
                  map_y: Number(data.map_y ?? 50),
                  lat: Number(data.lat ?? 27.6061),
                  lng: Number(data.lng ?? 77.5944),
                  planted_on: String(data.planted_on || ''),
                  status: data.status as SurvivalStatus,
                  status_updated_at: String(data.status_updated_at || ''),
                  status_updated_by: String(data.status_updated_by || ''),
                  created_by: String(data.created_by || ''),
                  created_at: tsToISO(data.createdAt),
                  updated_at: tsToISO(data.updatedAt),
                };
              })
              .sort((a, b) => b.created_at.localeCompare(a.created_at));
            setCloudTrees(list);
            setCloudLoading(false);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'trees')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'careVisits'), limit(200)),
          (snap) => {
            const list: CareVisit[] = snap.docs
              .map((d) => {
                const data = d.data();
                return {
                  id: String(data.id || d.id),
                  tree_id: String(data.tree_id || ''),
                  volunteer_id: String(data.volunteer_id || ''),
                  date: String(data.date || ''),
                  action: data.action,
                  note: String(data.note || ''),
                  recorded_status: data.recorded_status,
                  linked_task_id: data.linked_task_id,
                  created_at: tsToISO(data.createdAt),
                };
              })
              .sort(
                (a, b) =>
                  b.date.localeCompare(a.date) ||
                  b.created_at.localeCompare(a.created_at)
              );
            setCloudVisits(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'careVisits')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'growthLogs'), limit(200)),
          (snap) => {
            const list: GrowthLog[] = snap.docs
              .map((d) => {
                const data = d.data();
                return {
                  id: String(data.id || d.id),
                  tree_id: String(data.tree_id || ''),
                  recorded_by: String(data.recorded_by || ''),
                  date: String(data.date || ''),
                  height_cm: Number(data.height_cm ?? 0),
                  trunk_diameter_cm:
                    typeof data.trunk_diameter_cm === 'number'
                      ? data.trunk_diameter_cm
                      : undefined,
                  canopy_spread_cm:
                    typeof data.canopy_spread_cm === 'number'
                      ? data.canopy_spread_cm
                      : undefined,
                  notes:
                    typeof data.notes === 'string' ? data.notes : undefined,
                  created_at: tsToISO(data.createdAt),
                };
              })
              .sort(
                (a, b) =>
                  b.date.localeCompare(a.date) ||
                  b.created_at.localeCompare(a.created_at)
              );
            setCloudGrowthLogs(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'growthLogs')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'photos'), limit(200)),
          (snap) => {
            const list: TreePhoto[] = snap.docs
              .map((d) => {
                const data = d.data();
                return {
                  id: String(data.id || d.id),
                  tree_id: String(data.tree_id || ''),
                  care_visit_id:
                    typeof data.care_visit_id === 'string'
                      ? data.care_visit_id
                      : undefined,
                  uploaded_by: String(data.uploaded_by || ''),
                  date: String(data.date || ''),
                  storage_path: String(data.storage_path || ''),
                  caption:
                    typeof data.caption === 'string' ? data.caption : undefined,
                  created_at: tsToISO(data.createdAt),
                };
              })
              .sort(
                (a, b) =>
                  b.date.localeCompare(a.date) ||
                  b.created_at.localeCompare(a.created_at)
              );
            setCloudPhotos(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'photos')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'scheduledTasks'), limit(200)),
          (snap) => {
            const list: ScheduledTask[] = snap.docs
              .map((d) => {
                const data = d.data();
                return {
                  id: String(data.id || d.id),
                  tree_id: String(data.tree_id || ''),
                  task_type: data.task_type,
                  due_date: String(data.due_date || ''),
                  assigned_user_id: String(data.assigned_user_id || ''),
                  status: data.status,
                  notes:
                    typeof data.notes === 'string' ? data.notes : undefined,
                  completed_at:
                    typeof data.completed_at === 'string'
                      ? data.completed_at
                      : undefined,
                  completion_care_visit_id:
                    typeof data.completion_care_visit_id === 'string'
                      ? data.completion_care_visit_id
                      : undefined,
                  cancelled_at:
                    typeof data.cancelled_at === 'string'
                      ? data.cancelled_at
                      : undefined,
                  cancellation_reason:
                    typeof data.cancellation_reason === 'string'
                      ? data.cancellation_reason
                      : undefined,
                  created_by: String(data.created_by || ''),
                  created_at: tsToISO(data.createdAt),
                };
              })
              .sort((a, b) => b.created_at.localeCompare(a.created_at));
            setCloudTasks(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'scheduledTasks')
        )
      );

      return () => {
        unsubs.forEach((fn) => fn());
      };
    };

    let cleanupListeners: (() => void) | undefined;
    void bootstrapAndListen().then((fn) => {
      if (cancelled) {
        fn?.();
      } else {
        cleanupListeners = fn;
      }
    });

    return () => {
      cancelled = true;
      cleanupListeners?.();
    };
  }, [authReady, firebaseUser]);

  // Compute active TrackerState depending on mode
  const cloudActiveUser: User | null =
    isCloudMode && firebaseUser
      ? cloudMembers.find((m) => m.id === firebaseUser.uid) || {
          id: firebaseUser.uid,
          name:
            firebaseUser.displayName?.trim() ||
            firebaseUser.email?.split('@')[0] ||
            'GLA Member',
          role: isAdminUser ? 'gardener' : 'volunteer',
          email: firebaseUser.email || '',
          department: isAdminUser
            ? 'GLA University · Admin & Horticulture'
            : 'GLA University · Eco-Club',
          created_at: new Date().toISOString(),
        }
      : null;

  const activeState: TrackerState = isCloudMode
    ? {
        users:
          cloudMembers.length > 0
            ? cloudMembers
            : cloudActiveUser
            ? [cloudActiveUser]
            : SEED_USERS,
        zones: SEED_ZONES,
        trees: cloudTrees,
        careVisits: cloudVisits,
        growthLogs: cloudGrowthLogs,
        photos: cloudPhotos,
        scheduledTasks: cloudTasks,
        activeUserId: firebaseUser!.uid,
      }
    : localState;

  const currentUser = getActiveUser(activeState);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const navigate = (nextRoute: AppRoute) => {
    const hash = routeToHash(nextRoute);
    if (window.location.hash !== hash) {
      window.location.hash = hash;
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const switchUser = (userId: string) => {
    if (isCloudMode) {
      pushToast({
        type: 'info',
        title: 'Cloud profile active',
        detail: `Signed in as ${currentUser.name}. Sign out to test local demo personas.`,
      });
      return;
    }
    const user = localState.users.find((u) => u.id === userId);
    if (!user) return;
    setLocalState((prev) => ({ ...prev, activeUserId: userId }));
    pushToast({
      type: 'info',
      title: `Switched to ${user.name}`,
      detail:
        user.role === 'gardener'
          ? 'Campus Gardener permissions active'
          : 'Eco-Club Volunteer permissions active',
    });
  };

  const switchRolePreset = (role: 'volunteer' | 'gardener') => {
    if (isCloudMode) return;
    const match = localState.users.find((u) => u.role === role);
    if (match) switchUser(match.id);
  };

  const resetDemoData = () => {
    if (isCloudMode) {
      pushToast({
        type: 'info',
        title: 'Cloud Sync active',
        detail: 'Demo reset applies to Local Preview mode. Sign out to reset local demo data.',
      });
      return;
    }
    const fresh = buildSeedData();
    setLocalState({
      ...fresh,
      activeUserId: fresh.users[0].id,
    });
    pushToast({
      type: 'info',
      title: 'Demo dataset restored',
      detail:
        'All GLA University sample trees, growth logs, visits, and tasks were reset.',
    });
  };

  const signInWithGoogle = async () => {
    try {
      await signInWithGooglePopup();
      pushToast({
        type: 'success',
        title: 'Signed in with Google',
        detail: 'Cloud Sync enabled across GLA University campus records.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        pushToast({
          type: 'error',
          title: 'Google Sign-In failed',
          detail: msg,
        });
      }
    }
  };

  const signOutUser = async () => {
    try {
      await signOutFirebase();
      pushToast({
        type: 'info',
        title: 'Signed out',
        detail: 'Switched back to Local Preview mode.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Sign-out failed',
        detail: err instanceof Error ? err.message : 'Unable to sign out.',
      });
    }
  };

  const initializeCloudSampleData = async () => {
    if (!isCloudMode || !firebaseUser) return;
    if (cloudSeeded || cloudTrees.length > 0) {
      pushToast({
        type: 'info',
        title: 'Cloud register already populated',
        detail: 'Campus trees are already synced in Firestore.',
      });
      return;
    }

    const uid = firebaseUser.uid;
    const seed = buildSeedData();
    // Strictly <= 10 docs total: 8 representative GLA trees across all 6 zones + 1 scheduled task + 1 /meta/seed sentinel
    const chosenIds = [
      'tree-001',
      'tree-002',
      'tree-003',
      'tree-004',
      'tree-005',
      'tree-006',
      'tree-007',
      'tree-009',
    ];
    const sampleTrees = seed.trees.filter((t) => chosenIds.includes(t.id));
    const sampleTask = seed.scheduledTasks[0];

    try {
      const batch = writeBatch(db);
      for (const tree of sampleTrees) {
        batch.set(doc(db, 'trees', tree.id), {
          id: tree.id,
          tag: tree.tag,
          species: tree.species,
          botanical_name: tree.botanical_name,
          zone_id: tree.zone_id,
          location: tree.location,
          map_x: tree.map_x,
          map_y: tree.map_y,
          lat: tree.lat,
          lng: tree.lng,
          planted_on: tree.planted_on,
          status: tree.status,
          status_updated_at: tree.status_updated_at,
          status_updated_by: uid,
          created_by: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (sampleTask) {
        batch.set(doc(db, 'scheduledTasks', sampleTask.id), {
          id: sampleTask.id,
          tree_id: sampleTask.tree_id,
          task_type: sampleTask.task_type,
          due_date: sampleTask.due_date,
          assigned_user_id: uid,
          status: 'scheduled',
          ...(sampleTask.notes ? { notes: sampleTask.notes } : {}),
          created_by: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(doc(db, 'meta', 'seed'), {
        seededBy: uid,
        seededAt: serverTimestamp(),
        treeCount: sampleTrees.length,
      });

      await batch.commit();
      setCloudSeeded(true);
      pushToast({
        type: 'success',
        title: 'GLA sample trees synced to cloud',
        detail: `${sampleTrees.length} campus trees across 6 GLA blocks added to Firestore.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'trees');
    }
  };

  const updateMemberRole = async (memberUid: string, nextRole: UserRole) => {
    if (!isCloudMode || !isAdminUser) return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'members', memberUid), {
        role: nextRole,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', memberUid), {
        role: nextRole,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      pushToast({
        type: 'success',
        title: 'Member role updated',
        detail: `Set role to ${nextRole === 'gardener' ? 'Campus Gardener' : 'Eco-Club Volunteer'}.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `members/${memberUid}`);
    }
  };

  const getUserById = (id: string) =>
    activeState.users.find((u) => u.id === id) ||
    SEED_USERS.find((u) => u.id === id);

  const getZoneById = (id: string) => activeState.zones.find((z) => z.id === id);

  const isTagDuplicate = (rawTag: string) => isTagTaken(activeState, rawTag);

  const validateActionInBackend = async (
    action:
      | 'add-tree'
      | 'update-status'
      | 'care-visit'
      | 'batch-care'
      | 'growth-log'
      | 'schedule-task'
      | 'complete-task'
      | 'cancel-task',
    payload: unknown
  ): Promise<ActionResult> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4000);
    try {
      const response = await fetch('/api/records/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          action,
          payload,
          actor: {
            id: currentUser.id,
            role: currentUser.role,
            name: currentUser.name,
            department: currentUser.department,
          },
          snapshot: {
            trees: activeState.trees,
            scheduledTasks: activeState.scheduledTasks,
            users: activeState.users,
            zones: activeState.zones,
          },
        }),
      });
      if (response.status >= 500) {
        return { ok: true };
      }
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        field?: string;
      };
      if (!response.ok || data.ok === false) {
        return {
          ok: false,
          error: data.error || 'Backend validation rejected this submission.',
          field: data.field,
        };
      }
      return { ok: true };
    } catch {
      // Offline / transient network unavailability gracefully falls back to identical local engine rules
      return { ok: true };
    } finally {
      window.clearTimeout(timer);
    }
  };

  const verifySavedRecordsInBackend = async (): Promise<BackendVerificationReport | null> => {
    try {
      const response = await fetch('/api/records/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          campusName,
          trees: activeState.trees,
          careVisits: activeState.careVisits,
          growthLogs: activeState.growthLogs,
          photos: activeState.photos,
          scheduledTasks: activeState.scheduledTasks,
        }),
      });
      if (!response.ok) {
        pushToast({
          type: 'error',
          title: 'Backend verification failed',
          detail: 'Could not reach the record verification service.',
        });
        return null;
      }
      const report = (await response.json()) as BackendVerificationReport;
      pushToast({
        type: report.valid ? 'success' : 'error',
        title: report.valid
          ? 'Saved records verified in backend'
          : `Found ${report.issues.length} record integrity issue(s)`,
        detail: `${report.counts.trees} trees, ${report.counts.careVisits} visits, ${report.counts.growthLogs} growth logs, ${report.counts.photos} photos, ${report.counts.scheduledTasks} tasks checked.`,
      });
      return report;
    } catch {
      pushToast({
        type: 'error',
        title: 'Backend unreachable',
        detail: 'Unable to run backend record verification right now.',
      });
      return null;
    }
  };

  const addTree = async (input: AddTreeInput): Promise<ActionResult<Tree>> => {
    const res = addTreeRecord(activeState, input);
    if (!res.ok || !res.nextState || !res.data) {
      return { ok: false, error: res.error, field: res.field };
    }
    const backendCheck = await validateActionInBackend('add-tree', input);
    if (!backendCheck.ok) {
      return { ok: false, error: backendCheck.error, field: backendCheck.field };
    }

    const newTree = res.data;
    const zone = getZoneById(newTree.zone_id);

    if (isCloudMode && firebaseUser) {
      const initialVisit = res.nextState.careVisits[0];
      const maybeGrowth =
        input.initial_height_cm !== undefined ? res.nextState.growthLogs[0] : undefined;
      const maybePhoto = input.photo_data_url ? res.nextState.photos[0] : undefined;

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'trees', newTree.id), {
          id: newTree.id,
          tag: newTree.tag,
          species: newTree.species,
          botanical_name: newTree.botanical_name,
          zone_id: newTree.zone_id,
          location: newTree.location,
          map_x: newTree.map_x,
          map_y: newTree.map_y,
          lat: newTree.lat,
          lng: newTree.lng,
          planted_on: newTree.planted_on,
          status: newTree.status,
          status_updated_at: newTree.status_updated_at,
          status_updated_by: firebaseUser.uid,
          created_by: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'careVisits', initialVisit.id), {
          id: initialVisit.id,
          tree_id: initialVisit.tree_id,
          volunteer_id: firebaseUser.uid,
          date: initialVisit.date,
          action: initialVisit.action,
          note: initialVisit.note,
          ...(initialVisit.recorded_status
            ? { recorded_status: initialVisit.recorded_status }
            : {}),
          createdAt: serverTimestamp(),
        });

        if (maybeGrowth) {
          batch.set(doc(db, 'growthLogs', maybeGrowth.id), {
            id: maybeGrowth.id,
            tree_id: maybeGrowth.tree_id,
            recorded_by: firebaseUser.uid,
            date: maybeGrowth.date,
            height_cm: maybeGrowth.height_cm,
            ...(maybeGrowth.trunk_diameter_cm !== undefined
              ? { trunk_diameter_cm: maybeGrowth.trunk_diameter_cm }
              : {}),
            ...(maybeGrowth.notes ? { notes: maybeGrowth.notes } : {}),
            createdAt: serverTimestamp(),
          });
        }

        if (maybePhoto) {
          batch.set(doc(db, 'photos', maybePhoto.id), {
            id: maybePhoto.id,
            tree_id: maybePhoto.tree_id,
            care_visit_id: maybePhoto.care_visit_id,
            uploaded_by: firebaseUser.uid,
            date: maybePhoto.date,
            storage_path: maybePhoto.storage_path,
            ...(maybePhoto.caption ? { caption: maybePhoto.caption } : {}),
            createdAt: serverTimestamp(),
          });
        }

        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `trees/${newTree.id}`);
      }
    } else {
      setLocalState(res.nextState);
    }

    pushToast({
      type: 'success',
      title: `Registered ${newTree.tag}`,
      detail: `${newTree.species} added to ${zone?.name || 'campus register'}.`,
    });
    return { ok: true, data: newTree };
  };

  const updateTreeStatus = async (
    treeId: string,
    newStatus: SurvivalStatus,
    note: string
  ): Promise<ActionResult> => {
    const res = updateTreeStatusRecord(activeState, treeId, newStatus, note);
    if (!res.ok || !res.nextState) {
      return { ok: false, error: res.error, field: res.field };
    }
    const backendCheck = await validateActionInBackend('update-status', {
      treeId,
      newStatus,
      note,
    });
    if (!backendCheck.ok) {
      return backendCheck;
    }

    const tree = activeState.trees.find((t) => t.id === treeId);

    if (isCloudMode && firebaseUser) {
      const visit = res.nextState.careVisits[0];
      const updatedTree = res.nextState.trees.find((t) => t.id === treeId)!;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'trees', treeId), {
          status: newStatus,
          status_updated_at: updatedTree.status_updated_at,
          status_updated_by: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'careVisits', visit.id), {
          id: visit.id,
          tree_id: visit.tree_id,
          volunteer_id: firebaseUser.uid,
          date: visit.date,
          action: visit.action,
          note: visit.note,
          ...(visit.recorded_status
            ? { recorded_status: visit.recorded_status }
            : {}),
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `trees/${treeId}`);
      }
    } else {
      setLocalState(res.nextState);
    }

    pushToast({
      type: 'success',
      title: `Status updated to ${newStatus}`,
      detail: `${tree?.tag || 'Tree'} · Attributed to ${currentUser.name}`,
    });
    return { ok: true };
  };

  const recordCareVisit = async (
    input: RecordVisitInput
  ): Promise<ActionResult<CareVisit>> => {
    const res = recordCareVisitRecord(activeState, input);
    if (!res.ok || !res.nextState || !res.data) {
      return { ok: false, error: res.error, field: res.field };
    }
    const backendCheck = await validateActionInBackend('care-visit', input);
    if (!backendCheck.ok) {
      return { ok: false, error: backendCheck.error, field: backendCheck.field };
    }
    const visit = res.data;
    const tree = activeState.trees.find((t) => t.id === input.tree_id);

    if (isCloudMode && firebaseUser) {
      const maybePhoto = input.photo_data_url ? res.nextState.photos[0] : undefined;
      const updatedTree = res.nextState.trees.find((t) => t.id === input.tree_id)!;
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'careVisits', visit.id), {
          id: visit.id,
          tree_id: visit.tree_id,
          volunteer_id: firebaseUser.uid,
          date: visit.date,
          action: visit.action,
          note: visit.note,
          ...(visit.recorded_status
            ? { recorded_status: visit.recorded_status }
            : {}),
          createdAt: serverTimestamp(),
        });

        if (maybePhoto) {
          batch.set(doc(db, 'photos', maybePhoto.id), {
            id: maybePhoto.id,
            tree_id: maybePhoto.tree_id,
            care_visit_id: maybePhoto.care_visit_id,
            uploaded_by: firebaseUser.uid,
            date: maybePhoto.date,
            storage_path: maybePhoto.storage_path,
            ...(maybePhoto.caption ? { caption: maybePhoto.caption } : {}),
            createdAt: serverTimestamp(),
          });
        }

        if (visit.recorded_status) {
          batch.update(doc(db, 'trees', input.tree_id), {
            status: visit.recorded_status,
            status_updated_at: updatedTree.status_updated_at,
            status_updated_by: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(doc(db, 'trees', input.tree_id), {
            updatedAt: serverTimestamp(),
          });
        }

        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `careVisits/${visit.id}`);
      }
    } else {
      setLocalState(res.nextState);
    }

    pushToast({
      type: 'success',
      title: `Care visit logged for ${tree?.tag || 'tree'}`,
      detail: `${input.action} recorded by ${currentUser.name}`,
    });
    return { ok: true, data: visit };
  };

  const recordBatchCareRound = async (
    input: BatchCareInput
  ): Promise<ActionResult<number>> => {
    const res = engineBatchCareRound(activeState, input);
    if (!res.ok || !res.nextState || !res.data) {
      return { ok: false, error: res.error, field: res.field };
    }
    const backendCheck = await validateActionInBackend('batch-care', input);
    if (!backendCheck.ok) {
      return { ok: false, error: backendCheck.error, field: backendCheck.field };
    }

    if (isCloudMode && firebaseUser) {
      const createdVisits = res.nextState.careVisits.slice(0, res.data);
      try {
        const batch = writeBatch(db);
        for (const v of createdVisits) {
          batch.set(doc(db, 'careVisits', v.id), {
            id: v.id,
            tree_id: v.tree_id,
            volunteer_id: firebaseUser.uid,
            date: v.date,
            action: v.action,
            note: v.note,
            createdAt: serverTimestamp(),
          });
          batch.update(doc(db, 'trees', v.tree_id), {
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'careVisits');
      }
    } else {
      setLocalState(res.nextState);
    }

    pushToast({
      type: 'success',
      title: `Field round logged for ${res.data} trees`,
      detail: `${input.action} recorded by ${currentUser.name}`,
    });
    return { ok: true, data: res.data };
  };

  const addGrowthLog = async (
    input: AddGrowthLogInput
  ): Promise<ActionResult<GrowthLog>> => {
    const res = addGrowthRecord(activeState, input);
    if (!res.ok || !res.nextState || !res.data) {
      return { ok: false, error: res.error, field: res.field };
    }
    const backendCheck = await validateActionInBackend('growth-log', input);
    if (!backendCheck.ok) {
      return { ok: false, error: backendCheck.error, field: backendCheck.field };
    }
    const log = res.data;
    const tree = activeState.trees.find((t) => t.id === input.tree_id);

    if (isCloudMode && firebaseUser) {
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'growthLogs', log.id), {
          id: log.id,
          tree_id: log.tree_id,
          recorded_by: firebaseUser.uid,
          date: log.date,
          height_cm: log.height_cm,
          ...(log.trunk_diameter_cm !== undefined
            ? { trunk_diameter_cm: log.trunk_diameter_cm }
            : {}),
          ...(log.canopy_spread_cm !== undefined
            ? { canopy_spread_cm: log.canopy_spread_cm }
            : {}),
          ...(log.notes ? { notes: log.notes.slice(0, 400) } : {}),
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `growthLogs/${log.id}`);
      }
    } else {
      setLocalState(res.nextState);
    }

    pushToast({
      type: 'success',
      title: `Growth logged for ${tree?.tag || 'tree'}`,
      detail: `Height ${log.height_cm} cm recorded on ${log.date}`,
    });
    return { ok: true, data: log };
  };

  const scheduleTask = async (
    input: ScheduleTaskInput
  ): Promise<ActionResult<ScheduledTask>> => {
    const res = scheduleTaskRecord(activeState, input);
    if (!res.ok || !res.nextState || !res.data) {
      return { ok: false, error: res.error, field: res.field };
    }
    const backendCheck = await validateActionInBackend('schedule-task', input);
    if (!backendCheck.ok) {
      return { ok: false, error: backendCheck.error, field: backendCheck.field };
    }
    const task = res.data;
    const tree = activeState.trees.find((t) => t.id === input.tree_id);
    const assignee = getUserById(task.assigned_user_id);

    if (isCloudMode && firebaseUser) {
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'scheduledTasks', task.id), {
          id: task.id,
          tree_id: task.tree_id,
          task_type: task.task_type,
          due_date: task.due_date,
          assigned_user_id: task.assigned_user_id,
          status: 'scheduled',
          ...(task.notes ? { notes: task.notes } : {}),
          created_by: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `scheduledTasks/${task.id}`);
      }
    } else {
      setLocalState(res.nextState);
    }

    pushToast({
      type: 'success',
      title: `Scheduled ${task.task_type}`,
      detail: `${tree?.tag || 'Tree'} assigned to ${assignee?.name || 'team member'}`,
    });
    return { ok: true, data: task };
  };

  const completeTask = async (input: CompleteTaskInput): Promise<ActionResult> => {
    const res = completeTaskRecord(activeState, input);
    if (!res.ok || !res.nextState) {
      return { ok: false, error: res.error, field: res.field };
    }
    const backendCheck = await validateActionInBackend('complete-task', input);
    if (!backendCheck.ok) {
      return backendCheck;
    }
    const task = activeState.scheduledTasks.find((t) => t.id === input.task_id);
    const tree = task
      ? activeState.trees.find((tr) => tr.id === task.tree_id)
      : undefined;

    if (isCloudMode && firebaseUser && task) {
      const updatedTask = res.nextState.scheduledTasks.find(
        (t) => t.id === task.id
      )!;
      const visit = res.nextState.careVisits[0];
      const maybePhoto = input.photo_data_url ? res.nextState.photos[0] : undefined;
      const updatedTree = res.nextState.trees.find((tr) => tr.id === task.tree_id)!;

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'careVisits', visit.id), {
          id: visit.id,
          tree_id: visit.tree_id,
          volunteer_id: firebaseUser.uid,
          date: visit.date,
          action: visit.action,
          note: visit.note,
          ...(visit.recorded_status
            ? { recorded_status: visit.recorded_status }
            : {}),
          linked_task_id: task.id,
          createdAt: serverTimestamp(),
        });

        batch.update(doc(db, 'scheduledTasks', task.id), {
          status: 'completed',
          completed_at: updatedTask.completed_at,
          completion_care_visit_id: visit.id,
          updatedAt: serverTimestamp(),
        });

        if (maybePhoto) {
          batch.set(doc(db, 'photos', maybePhoto.id), {
            id: maybePhoto.id,
            tree_id: maybePhoto.tree_id,
            care_visit_id: maybePhoto.care_visit_id,
            uploaded_by: firebaseUser.uid,
            date: maybePhoto.date,
            storage_path: maybePhoto.storage_path,
            ...(maybePhoto.caption ? { caption: maybePhoto.caption } : {}),
            createdAt: serverTimestamp(),
          });
        }

        if (visit.recorded_status) {
          batch.update(doc(db, 'trees', task.tree_id), {
            status: visit.recorded_status,
            status_updated_at: updatedTree.status_updated_at,
            status_updated_by: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(doc(db, 'trees', task.tree_id), {
            updatedAt: serverTimestamp(),
          });
        }

        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `scheduledTasks/${task.id}`);
      }
    } else {
      setLocalState(res.nextState);
    }

    pushToast({
      type: 'success',
      title: `Completed ${task?.task_type || 'task'} for ${tree?.tag || 'tree'}`,
      detail: 'Task converted into a verified Care Visit history record.',
    });
    return { ok: true };
  };

  const cancelTask = async (
    taskId: string,
    reason: string
  ): Promise<ActionResult> => {
    const res = cancelTaskRecord(activeState, taskId, reason);
    if (!res.ok || !res.nextState) {
      return { ok: false, error: res.error, field: res.field };
    }
    const backendCheck = await validateActionInBackend('cancel-task', {
      taskId,
      reason,
    });
    if (!backendCheck.ok) {
      return backendCheck;
    }

    if (isCloudMode && firebaseUser) {
      const updated = res.nextState.scheduledTasks.find((t) => t.id === taskId)!;
      try {
        await updateDoc(doc(db, 'scheduledTasks', taskId), {
          status: 'cancelled',
          cancelled_at: updated.cancelled_at,
          cancellation_reason: updated.cancellation_reason,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `scheduledTasks/${taskId}`);
      }
    } else {
      setLocalState(res.nextState);
    }

    pushToast({
      type: 'info',
      title: 'Scheduled task cancelled',
      detail: reason.trim(),
    });
    return { ok: true };
  };

  return (
    <TrackerContext.Provider
      value={{
        ...activeState,
        currentUser,
        route,
        campusName,
        setCampusName,
        navigate,
        switchUser,
        switchRolePreset,
        resetDemoData,
        toasts,
        pushToast,
        dismissToast,
        isTagDuplicate,
        addTree,
        updateTreeStatus,
        recordCareVisit,
        recordBatchCareRound,
        addGrowthLog,
        scheduleTask,
        completeTask,
        cancelTask,
        verifySavedRecordsInBackend,
        getUserById,
        getZoneById,
        authReady,
        firebaseUser,
        syncMode,
        cloudLoading,
        cloudSeeded,
        isAdminUser,
        signInWithGoogle,
        signOutUser,
        initializeCloudSampleData,
        updateMemberRole,
      }}
    >
      {children}
    </TrackerContext.Provider>
  );
}

export function useTracker() {
  const ctx = useContext(TrackerContext);
  if (!ctx) throw new Error('useTracker must be used inside TrackerProvider');
  return ctx;
}
