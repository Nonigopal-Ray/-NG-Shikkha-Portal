-- =====================================================================
-- NG Shikkha Portal — Migration 002 (run AFTER 001)
--  1. routines table            (live "Now Running" widget)
--  2. attendance: shift + marked_at + 2-hour edit lock
--  3. claim_parent_access()     (parent links own child after OTP login)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. ROUTINES
-- ---------------------------------------------------------------------
create table public.routines (
  id              uuid primary key default gen_random_uuid(),
  institution_id  uuid not null references public.institutions(id) on delete cascade,
  day_of_week     smallint not null check (day_of_week between 0 and 6),  -- 0=Sunday ... 6=Saturday
  class_no        smallint check (class_no between 1 and 10),
  subject         text not null,
  teacher_name    text,
  room            text,
  start_time      time not null,
  end_time        time not null,
  created_at      timestamptz not null default now(),
  check (end_time > start_time)
);
comment on table public.routines is
  'Weekly class routine. The dashboard compares current Dhaka time with start/end to show the class running now.';
create index routines_inst_day_idx on public.routines(institution_id, day_of_week, start_time);

alter table public.routines enable row level security;

create policy routines_admin_all on public.routines
  for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

create policy routines_head_all on public.routines
  for all to authenticated
  using (public.current_user_role() = 'head' and institution_id = public.current_institution_id())
  with check (public.current_user_role() = 'head' and institution_id = public.current_institution_id());

create policy routines_member_select on public.routines
  for select to authenticated
  using (institution_id = public.current_institution_id());

-- ---------------------------------------------------------------------
-- 2. ATTENDANCE: shift + marked_at + edit lock
-- ---------------------------------------------------------------------
alter table public.attendance
  add column shift text not null default 'morning' check (shift in ('morning','afternoon')),
  add column marked_at timestamptz not null default now();

comment on column public.attendance.shift is 'morning | afternoon (সকাল / বিকাল).';
comment on column public.attendance.marked_at is
  'When the teacher first marked this row. Starts the 2-hour edit lock. Set by trigger enforce_attendance_lock; never changes afterwards.';

alter table public.attendance drop constraint attendance_student_id_attendance_date_key;
alter table public.attendance add constraint attendance_student_date_shift_key
  unique (student_id, attendance_date, shift);

create or replace function public.enforce_attendance_lock()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- offline entries may carry an older client time; clamp to [now()-1 day, now()]
    new.marked_at := greatest(least(coalesce(new.marked_at, now()), now()), now() - interval '1 day');
    return new;
  end if;

  -- UPDATE
  new.marked_at := old.marked_at;               -- immutable

  -- trusted: SQL editor / service role, admin, head
  if auth.uid() is null or public.current_user_role() in ('admin','head') then
    return new;
  end if;

  if new.student_id is distinct from old.student_id
     or new.attendance_date is distinct from old.attendance_date
     or new.shift is distinct from old.shift then
    raise exception 'Attendance key fields cannot be changed.' using errcode = '42501';
  end if;

  -- teachers: status is locked 2 hours after first marking
  -- (absent_called / call_note stay editable for the call tracker)
  if new.status is distinct from old.status
     and now() - old.marked_at > interval '2 hours' then
    raise exception 'হাজিরা সংরক্ষণের ২ ঘণ্টা পার হয়েছে, এখন শুধু প্রধান শিক্ষক সংশোধন করতে পারবেন।'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger enforce_attendance_lock
  before insert or update on public.attendance
  for each row execute function public.enforce_attendance_lock();
comment on trigger enforce_attendance_lock on public.attendance is
  'Sets marked_at on insert and blocks teachers from changing status more than 2 hours after first marking. Head/admin are exempt.';

-- ---------------------------------------------------------------------
-- 3. PARENT SELF-LINKING (after OTP login)
-- Parent proves knowledge of EIIN + student ID + guardian phone that the
-- institution saved. Runs as definer because a new parent has no profile yet.
-- ---------------------------------------------------------------------
create or replace function public.claim_parent_access(
  p_eiin text, p_student_code text, p_guardian_phone text, p_name text default null
) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_inst    uuid;
  v_student uuid;
  v_digits  text := regexp_replace(coalesce(p_guardian_phone, ''), '\D', '', 'g');
  v_role    text;
begin
  if auth.uid() is null then
    raise exception 'Login required.' using errcode = '42501';
  end if;
  if length(v_digits) < 10 then
    raise exception 'তথ্য মেলেনি।' using errcode = 'P0001';
  end if;

  select id into v_inst from public.institutions
   where eiin = upper(trim(p_eiin)) and is_active;

  select s.id into v_student from public.students s
   where s.institution_id = v_inst
     and s.student_id = upper(trim(p_student_code))
     and right(regexp_replace(coalesce(s.guardian_phone, ''), '\D', '', 'g'), 10) = right(v_digits, 10);

  if v_student is null then
    raise exception 'তথ্য মেলেনি। EIIN, Student ID ও অভিভাবকের মোবাইল নম্বর আবার দেখুন।' using errcode = 'P0001';
  end if;

  select role into v_role from public.profiles where id = auth.uid();
  if v_role is not null and v_role <> 'parent' then
    raise exception 'এই অ্যাকাউন্ট অভিভাবকের নয়।' using errcode = '42501';
  end if;

  insert into public.profiles (id, institution_id, role, full_name)
  values (auth.uid(), v_inst, 'parent', coalesce(nullif(trim(p_name), ''), 'অভিভাবক'))
  on conflict (id) do nothing;

  insert into public.parent_student_links (parent_id, student_id, institution_id)
  values (auth.uid(), v_student, v_inst)
  on conflict do nothing;
end;
$$;

revoke all on function public.claim_parent_access(text, text, text, text) from public, anon;
grant execute on function public.claim_parent_access(text, text, text, text) to authenticated;

-- new functions: keep anon locked out
revoke all on all functions in schema public from anon;
revoke all on all tables    in schema public from anon;
