-- Made-up data only. Money is in whole cents, as in the calculator.

create table public.households (
  id uuid primary key default gen_random_uuid(),
  -- "unique" means one household per user. auth.users is Supabase's sign-in table.
  user_id uuid not null unique references auth.users (id) on delete cascade,
  name text not null,
  -- Must match FilingStatus in src/calculator/taxYear2026.ts.
  filing_status text not null check (filing_status in ('single', 'marriedFilingJointly')),
  salary_cents bigint not null check (salary_cents >= 0)
);

create table public.vests (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  vest_date date not null,
  -- Same $1,000,000 limit as the calculator.
  value_cents bigint not null check (value_cents between 0 and 100000000)
);

-- Speeds up finding a household's vests.
create index vests_household_id_idx on public.vests (household_id);

-- Check 1, grants: what each role may do to a table at all.
-- Remove any default access, then give back only what's needed.
revoke all on public.households, public.vests from anon, authenticated;
grant select on public.households, public.vests to authenticated;
-- The seed script uses the secret key, which acts as service_role.
grant select, insert, update, delete on public.households, public.vests to service_role;

-- Check 2, Row Level Security: which rows a role may see.
-- With this on, no rows are visible unless a policy allows them.
alter table public.households enable row level security;
alter table public.vests enable row level security;

-- auth.uid() is the signed-in user's ID, taken from their verified session.
create policy "Users can read their own household"
  on public.households for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can read their own vests"
  on public.vests for select
  to authenticated
  using (
    household_id in (
      select id from public.households where user_id = (select auth.uid())
    )
  );
