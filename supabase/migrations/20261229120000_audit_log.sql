-- One row for each question a signed-in user asks. Rows are never changed.

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  -- Filled in from the verified session. This doesn't reference auth.users on
  -- purpose: deleting a user must not erase the record of what they asked.
  user_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  -- Same limit as src/server/app.ts.
  question text not null check (char_length(question) between 1 and 500),
  -- A list of {name, input, result}, one for each tool call.
  tool_calls jsonb not null check (jsonb_typeof(tool_calls) = 'array'),
  -- "shown" passed the number check, "blocked" failed it, and "error" never got an answer.
  outcome text not null check (outcome in ('shown', 'blocked', 'error')),
  -- What the user saw. Empty only if something broke.
  answer text check ((outcome = 'error') = (answer is null)),
  -- What the AI wrote before the check, and the amounts that failed it.
  draft text,
  unverified_amounts text[] not null default '{}',
  error text
);

-- Speeds up listing a user's questions, newest first.
create index audit_log_user_id_created_at_idx on public.audit_log (user_id, created_at desc);

-- Remove any default access, then give back only what's needed. No role gets
-- update or delete, not even service_role, which the secret key uses.
revoke all on public.audit_log from anon, authenticated, service_role;

-- user_id and created_at are missing from this list, so nobody can fake them.
grant insert (question, tool_calls, outcome, answer, draft, unverified_amounts, error)
  on public.audit_log to authenticated;

-- draft and error are missing from this list. They're for the project owner, who
-- can see them in Supabase. Users shouldn't see unchecked numbers or error details.
grant select (id, user_id, created_at, question, tool_calls, outcome, answer, unverified_amounts)
  on public.audit_log to authenticated;

alter table public.audit_log enable row level security;

create policy "Users can read their own log"
  on public.audit_log for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can add to their own log"
  on public.audit_log for insert
  to authenticated
  with check ((select auth.uid()) = user_id);
