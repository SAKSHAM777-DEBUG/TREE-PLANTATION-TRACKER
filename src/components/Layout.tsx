import {
  BarChart3,
  CalendarCheck2,
  Cloud,
  CloudUpload,
  LogIn,
  LogOut,
  MapPinned,
  Menu,
  Palette,
  PlusCircle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trees,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { APP_THEMES, useTheme } from '../context/ThemeContext';
import { useTracker } from '../context/TrackerContext';
import { AppRoute } from '../types/tracker';
import { FloatingReportAssistant } from './FloatingReportAssistant';

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    route,
    navigate,
    users,
    trees,
    currentUser,
    switchUser,
    campusName,
    setCampusName,
    resetDemoData,
    toasts,
    dismissToast,
    syncMode,
    firebaseUser,
    cloudLoading,
    cloudSeeded,
    isAdminUser,
    signInWithGoogle,
    signOutUser,
    initializeCloudSampleData,
    updateMemberRole,
  } = useTracker();

  const { theme, setTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [seedingCloud, setSeedingCloud] = useState(false);
  const [rolesModalOpen, setRolesModalOpen] = useState(false);

  const navItems: Array<{
    id: AppRoute['name'];
    label: string;
    icon: typeof MapPinned;
    target: AppRoute;
  }> = [
    {
      id: 'trees',
      label: 'Tree Map & List',
      icon: MapPinned,
      target: { name: 'trees' },
    },
    {
      id: 'add-tree',
      label: 'Add a Tree',
      icon: PlusCircle,
      target: { name: 'add-tree' },
    },
    {
      id: 'schedule',
      label: 'Care Schedule',
      icon: CalendarCheck2,
      target: { name: 'schedule' },
    },
    {
      id: 'reports',
      label: 'Reports',
      icon: BarChart3,
      target: { name: 'reports' },
    },
    {
      id: 'leaderboard',
      label: 'Leaderboard',
      icon: Trophy,
      target: { name: 'leaderboard' },
    },
  ];

  const isNavActive = (id: AppRoute['name']) => {
    if (id === 'trees' && route.name === 'tree-details') return true;
    return route.name === id;
  };

  const handleNav = (target: AppRoute) => {
    navigate(target);
    setMobileMenuOpen(false);
  };

  const handleSeedCloud = async () => {
    setSeedingCloud(true);
    try {
      await initializeCloudSampleData();
    } finally {
      setSeedingCloud(false);
    }
  };

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[var(--bg-sidebar)] text-[var(--sidebar-text)]">
      {/* Brand Block */}
      <div className="px-5 py-5 border-b border-white/12">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
            <Trees className="h-5 w-5 text-emerald-300" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-bold tracking-tight text-white truncate">
              Canopy
            </div>
            <div className="text-xs text-[var(--sidebar-muted)] truncate">
              GLA Campus Eco System
            </div>
          </div>
        </div>
      </div>

      {/* Campus Selector */}
      <div className="px-4 pt-4 pb-2">
        <label
          htmlFor="campus-selector"
          className="block text-xs font-semibold text-[var(--sidebar-muted)] mb-1.5"
        >
          Campus Sector
        </label>
        <select
          id="campus-selector"
          value={campusName}
          onChange={(e) => setCampusName(e.target.value)}
          className="w-full rounded-lg bg-white/10 border border-white/15 px-3 py-2 text-sm text-white focus-visible:outline-2 focus-visible:outline-emerald-300 [&>option]:bg-[#14281d] [&>option]:text-white"
        >
          <option value="GLA University · Mathura Campus">
            GLA University · Mathura Campus
          </option>
          <option value="GLA University · Residential Greens">
            GLA University · Residential Greens
          </option>
        </select>
      </div>

      {/* Primary Navigation */}
      <nav className="flex-1 px-3 py-3 space-y-1.5 overflow-y-auto" aria-label="Primary">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.target)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[15px] font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-emerald-300 ${
                active
                  ? 'bg-[var(--bg-sidebar-active)] text-white shadow-xs border border-white/15'
                  : 'text-[var(--sidebar-text)]/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}

        {/* Theme Switcher */}
        <div className="pt-4 mt-4 border-t border-white/12 px-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--sidebar-muted)] mb-2 px-1">
            <Palette className="h-3.5 w-3.5" aria-hidden="true" />
            <span>App Theme</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Select color theme">
            {APP_THEMES.map((item) => {
              const selected = theme === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTheme(item.id)}
                  aria-pressed={selected}
                  title={item.description}
                  className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors text-left border ${
                    selected
                      ? 'bg-white/16 border-emerald-300/70 text-white'
                      : 'bg-white/5 border-white/10 text-[var(--sidebar-text)]/80 hover:bg-white/12 hover:text-white'
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-white/40 shrink-0"
                    style={{
                      background: `linear-gradient(135deg, ${item.swatchBg} 50%, ${item.swatchAccent} 50%)`,
                    }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Role & Sync Footer */}
      <div className="p-4 border-t border-white/12 space-y-2.5 text-xs">
        <div className="rounded-xl bg-[var(--bg-sidebar-card)] border border-white/10 p-3 space-y-1">
          <div className="flex items-center justify-between gap-1.5 text-emerald-300 font-semibold text-xs">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {currentUser.role === 'gardener'
                  ? 'Campus Gardener'
                  : 'Eco-Club Volunteer'}
              </span>
            </span>
            {syncMode === 'cloud' && (
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-200">
                Cloud
              </span>
            )}
          </div>
          <p className="text-xs leading-relaxed text-[var(--sidebar-muted)]">
            {currentUser.role === 'gardener'
              ? 'Can assign or cancel any task and mark trees Deceased / Removed.'
              : 'Can log visits, photos, growth & self-assign tasks.'}
          </p>
        </div>

        {syncMode === 'cloud' ? (
          <>
            {isAdminUser && (
              <button
                type="button"
                onClick={() => setRolesModalOpen(true)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/8 px-3 py-2 text-xs font-semibold text-white hover:bg-white/14 transition-colors"
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Manage Team Roles ({users.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/8 px-3 py-2 text-xs font-semibold text-white hover:bg-white/14 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out ({firebaseUser?.email?.split('@')[0]})</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-600 transition-colors"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign in with Google</span>
            </button>
            <button
              type="button"
              onClick={resetDemoData}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/8 px-3 py-2 text-xs font-semibold text-white hover:bg-white/14 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Local Demo</span>
            </button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[var(--bg-canvas)] text-[var(--text-primary)] print:bg-white">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block lg:w-68 xl:w-72 shrink-0 sticky top-0 h-screen print:hidden">
        {SidebarContent}
      </aside>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-76 max-w-[88vw] h-full shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-4 right-3 p-2 rounded-lg text-white/80 hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Single-Row Top Bar */}
        <header className="sticky top-0 z-30 bg-[var(--bg-surface)]/95 backdrop-blur-sm border-b border-[var(--border-subtle)] px-4 sm:px-6 lg:px-8 py-3 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden inline-flex items-center justify-center h-10 w-10 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-base font-bold tracking-tight text-[var(--text-primary)] truncate">
                  <span>Tree Plantation Tracker</span>
                  <span className="hidden md:inline text-sm font-medium text-[var(--text-muted)]">
                    · {campusName}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-muted)] truncate">
                  {syncMode === 'cloud'
                    ? 'Cloud Synced via Firestore · Live Gemini Vision & Reports'
                    : 'Local Preview Mode · Sign in with Google for Shared Cloud Sync'}
                </p>
              </div>
            </div>

            {/* Right Controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/80 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200 whitespace-nowrap"
                title="Plant health triage and Canopy Report Assistant connect to Live Gemini API"
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <span>AI Vision &amp; Reports: Live Gemini</span>
              </div>

              {syncMode === 'cloud' ? (
                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs sm:text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                    <Cloud className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                    <span className="truncate max-w-[160px]">{currentUser.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void signOutUser()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Sign Out</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-1.5">
                    <UserCheck
                      className="h-4 w-4 text-[var(--accent-text)] shrink-0"
                      aria-hidden="true"
                    />
                    <label htmlFor="active-user-select" className="sr-only">
                      Active Demo User &amp; Role
                    </label>
                    <select
                      id="active-user-select"
                      value={currentUser.id}
                      onChange={(e) => switchUser(e.target.value)}
                      className="bg-transparent text-xs sm:text-sm font-semibold text-[var(--text-primary)] focus:outline-none py-0.5 pr-1 [&>option]:bg-[var(--bg-surface)] [&>option]:text-[var(--text-primary)]"
                    >
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.role === 'gardener' ? 'Gardener' : 'Volunteer'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] whitespace-nowrap"
                  >
                    <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Google Sign-In</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Cloud Empty Register Seed Prompt (explicit user action only) */}
        {syncMode === 'cloud' && !cloudLoading && !cloudSeeded && trees.length === 0 && (
          <div className="mx-4 sm:mx-6 lg:mx-8 mt-5 rounded-2xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/40 p-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div className="flex items-start gap-3">
              <CloudUpload className="h-5 w-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  Your shared GLA University cloud register is ready
                </p>
                <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                  Register trees from scratch or populate 8 starter GLA campus trees across all 6 zones.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleSeedCloud()}
              disabled={seedingCloud}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
            >
              <CloudUpload className="h-4 w-4" aria-hidden="true" />
              <span>
                {seedingCloud ? 'Syncing Sample Trees...' : 'Sync Sample GLA Trees to Cloud'}
              </span>
            </button>
          </div>
        )}

        {/* Page Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-7 max-w-[1400px] w-full mx-auto print:p-0 print:max-w-none">
          {children}
        </main>
      </div>

      {/* Admin Member Roles Modal */}
      {rolesModalOpen && isAdminUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="roles-modal-title"
          onClick={() => setRolesModalOpen(false)}
        >
          <div
            className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-2xl max-w-lg w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
              <div>
                <h2 id="roles-modal-title" className="text-base font-bold text-[var(--text-primary)]">
                  Campus Team Roles
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Promote Eco-Club Volunteers to Campus Gardeners for full horticulture privileges.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRolesModalOpen(false)}
                aria-label="Close team roles modal"
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 max-h-[60vh] overflow-y-auto divide-y divide-[var(--border-subtle)]">
              {users.map((member) => (
                <div
                  key={member.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {member.name}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] truncate">
                      {member.department}
                    </p>
                  </div>
                  <select
                    aria-label={`Role for ${member.name}`}
                    value={member.role}
                    onChange={(e) =>
                      void updateMemberRole(
                        member.id,
                        e.target.value as 'volunteer' | 'gardener'
                      )
                    }
                    className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    <option value="volunteer">Eco-Club Volunteer</option>
                    <option value="gardener">Campus Gardener</option>
                  </select>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Floating AI Report Assistant */}
      <FloatingReportAssistant />

      {/* Non-blocking Toast Feedback */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-20 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0 print:hidden"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-start justify-between gap-3 rounded-xl border px-4 py-3 shadow-lg bg-[var(--bg-surface)] ${
                t.type === 'error'
                  ? 'border-red-300 dark:border-red-700'
                  : t.type === 'success'
                  ? 'border-emerald-300 dark:border-emerald-700'
                  : 'border-[var(--border-subtle)]'
              }`}
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {t.title}
                </p>
                {t.detail && (
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">{t.detail}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
