# Canopy — Supabase backend integration

Postgres + Auth + private Storage on Supabase. All authorization is enforced in the database
(RLS policies, triggers, RPC checks); frontend `permissions.ts` only hides controls.

## 1. Setup
```bash
npm i @supabase/supabase-js
cp .env.example .env.local            # fill VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY (anon key only!)
npx supabase login && npx supabase link --project-ref <ref>
npx supabase db push                  # applies supabase/migrations/*.sql in order
```
Wrap your app root in `<AuthProvider>` (src/auth/AuthProvider.tsx). Routes `/login` and `/setup` are provided
(`src/routes/`); run your TanStack route generator so they register.

**Manual Supabase steps**
1. Dashboard > Authentication > Providers: keep Email enabled. Set *Site URL* to your deployed URL.
   Decide on "Confirm email" (on = safer; off = easier viva demo). Self-signups only ever get role `viewer`.
2. Dashboard > Storage: the `tree-photos` bucket is created (private, 5 MB, jpeg/png/webp) by migration 4 — verify it is **not** public.
3. **First admin** (no credentials in code): in the SQL editor run once, with your own long random code:
   ```sql
   insert into private.setup_codes (code_hash)
   values (extensions.crypt('PUT-A-LONG-RANDOM-CODE-HERE', extensions.gen_salt('bf')));
   ```
   Sign up in the app → open `/setup` → enter the code. It promotes only that user, once, locks after 5 wrong tries, and is
   rejected forever after an admin exists. (Admins then change roles via `setUserRole`.)
4. Zones: `supabase/seed.sql` (zones only, idempotent) runs on local `supabase db reset`. For a hosted project paste it
   into the SQL editor once, or create zones as admin. Optional demo trees: `supabase/dev_seed/trees.sql` (manual, dev only, needs an admin first).
5. Optional: `npx supabase gen types typescript --linked > src/types/database.ts` (keep the exported alias types).

## 2. Schema (migrations 1–5)
`profiles` (→ auth.users; role admin|gardener|volunteer|viewer) · `zones` (name, description, `map_layout` {x,y,w,h} % for the SVG map, optional lat/lng/boundary) ·
`trees` (`code` = physical tag, unique on `upper(btrim(code))`, auto-generated `GLA-0001…` from a sequence if blank; species, zone, planted_on, status, lat/lng, `map_x/map_y`, location_description, height, trunk circumference, notes, planting_source, status_updated_by/at, created/updated_by) ·
`care_visits` · `scheduled_tasks` (separate from visits; `overdue` is derived) · `tree_photos` · `activity_log` (append-only, trigger-written).
Views: `tree_list_view`, `scheduled_tasks_view`. Functions: `tree_summary`, `task_summary`, `list_species`.
RPCs (atomic): `update_tree_status`, `record_care_visit`, `complete_scheduled_task`, `cancel_scheduled_task`, `setup_required`, `claim_first_admin`.
FKs are `ON DELETE RESTRICT`; no one can hard-delete trees (soft deactivation via Deceased/Removed).

## 3. Permissions (enforced by RLS/triggers/RPCs)
| Action | anon | viewer | volunteer | gardener | admin |
|---|---|---|---|---|---|
| Read trees/zones/visits/tasks/activity | ✔ | ✔ | ✔ | ✔ | ✔ |
| View photos (signed URLs) | ✖ | ✔ | ✔ | ✔ | ✔ |
| Create tree | ✖ | ✖ | ✔ | ✔ | ✔ |
| Edit tree record | ✖ | ✖ | own, active | any | any |
| Status → healthy/needs_attention/critical | ✖ | ✖ | ✔ (RPC) | ✔ | ✔ |
| Status → deceased/removed, reactivate | ✖ | ✖ | ✖ | ✔ | ✔ |
| Record visit / upload photo / complete task | ✖ | ✖ | ✔ | ✔ | ✔ |
| Schedule task | ✖ | ✖ | self only | any assignee | any |
| Cancel task | ✖ | ✖ | own only | any | any |
| Zones, user roles | ✖ | ✖ | ✖ | ✖ | ✔ |

## 4. Connecting your existing components (swap demo state for these)
| UI control | Call |
|---|---|
| Summary cards (/trees) | `useTreeSummary()` → `total/active/healthy/needs_attention/critical/care_due_this_week` |
| Map pins + list + all filters + search | `useTreeRegistry({search,status,zoneId,species,activity,page,pageSize})` → `.markers.data.rows` (pins) and `.list.data` (rows,total) — same filters, so counts match. Zone dropdown `useZones()`, species `useSpecies()`. Pin position from `map_x/map_y`; zone rectangle from `zone.map_layout`. |
| Drag/set pin location | `updateTreeLocation(id,{mapX,mapY,latitude?,longitude?})` |
| Row/pin click | route to `/trees/${tree.code}` (UUID also accepted by `getTree`) |
| Add Tree | `isTagTaken(tag)` on blur, `validateNewTree`, `createTree` (DB 23505 → "Physical tag already exists." with `field:'code'`), then navigate to the new tree |
| Tree Details | `useTree(ref)` (`not_found` ⇒ "Tree Not Found" screen), `useCareVisits(id)`, `useTreePhotos(id)`, `useTreeActivity(id)` |
| Status update modal | `updateTreeStatus(id,status,note)` |
| Record Care Visit (+AI Apply-to-Form only fills fields) | `recordCareVisit({...})`, then `uploadTreePhoto({treeId,file,careVisitId})` |
| Care Schedule cards / list | `useTaskSummary()`, `useTasks({status,assignee:'me',currentUserId,taskType,zoneId,search,page})` |
| Schedule / Complete / Cancel | `scheduleTask`, `completeTask`, `cancelTask`; assignee list `useAssignableUsers()` |
| Role switcher | Replace with real sign-in: `useAuth()` (`profile`, `role`, `readOnly`, `signOut`). Use `lib/permissions.ts` to hide/disable controls. |
| "Demo data · not saved" banner | Remove. For signed-out users show a "Read-only — sign in to edit" banner (`useAuth().readOnly`). |

Every write exposes pending/error via `useAction(fn)`; every read via `useAsync` (`loading`, `error`, `reload` for Retry).
All thrown errors are `AppError` (safe `message`, `kind`, optional `field` for inline field errors).

## 5. Behaviour notes / decisions
* The PRD (volunteer/gardener) and the backend brief (admin/volunteer/viewer) were merged: roles are `admin, gardener, volunteer, viewer`; `gardener` = PRD Campus Gardener, `admin` ⊇ gardener.
* The PRD's "physical tag" is `trees.code` (one column, so the public ID and the tag can't diverge); generated only when left blank.
* "Care visits due this week" = distinct active trees with an open task due within today…+6 days (or overdue), or whose latest visit has a `next_due_date` in that window with no open task.
* "Today" is IST (`campus_today()`), not UTC, so deadlines don't flip at 05:30 local.
* Photo completion is two steps (RPC, then upload). If the upload fails the visit stays saved — surface that as a partial-success message.
* Migration 5 (mine) closes a hole: direct INSERT into `care_visits` is admin-only so volunteers must use the RPCs; tightens storage insert/delete; rejects past due dates.

## 6. Manual verification against the PRD test cases (run against the hosted project)
TC-01 create `GLA-ASHOKA-101` as volunteer → row exists, redirected. TC-02 re-submit ` gla-ashoka-101 ` → inline error; with a REST/psql insert expect SQLSTATE 23505.
TC-03 future date and `2025-02-30` → blocked in UI; REST insert with future date → P0400. TC-04 visit with status Needs Attention → tree status + "Updated by" change.
TC-05 gardener schedules Mulching for a volunteer, volunteer completes → task `completed`, `completion_care_visit_id` set, visit in history; second completion → P0409.
Also: volunteer `update_tree_status(..,'deceased')` → P0403; anon insert → permission denied.

## 7. Not done / known limits
* SQL was syntax-parsed and the TypeScript type-checked, but the migrations have **not been executed on a live Supabase project** — run `db push` and the checks above.
* No unit/integration tests; no AI endpoint (the mock assistant remains frontend-only, as per the PRD default).
* Deleting a user with history is blocked by RESTRICT FKs (deactivate by setting role `viewer` instead).
* Setup-code attempts are counted in the DB; there is no IP rate limiting beyond Supabase Auth's own limits.
