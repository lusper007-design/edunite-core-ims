-- Restore the role-assignment activation flag that the task-access and
-- executive-authority functions already reference. Without it every
-- "is_active" filter on role assignments fails, which made executive task
-- assignment report "requires an active executive role".
alter table public.emis_staff_role_assignments
  add column if not exists is_active boolean not null default true;

-- Backfill is idempotent: existing assignments are active.
update public.emis_staff_role_assignments set is_active = true where is_active is null;

create index if not exists emis_role_assignments_active_idx
  on public.emis_staff_role_assignments(staff_id, role_code) where is_active;

notify pgrst, 'reload schema';