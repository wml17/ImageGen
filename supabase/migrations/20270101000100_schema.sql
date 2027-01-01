create table public.credit_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);

create table public.generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_request_id uuid not null,
  request_fingerprint text not null,
  status text not null default 'pending' check (status in ('pending','processing','succeeded','failed')),
  image_type text not null,
  ratio text not null,
  style text not null,
  scene text not null,
  whitespace text not null,
  subject text not null,
  supplement text not null default '',
  prompt_locale text not null check (prompt_locale in ('zh','en')),
  prompt text not null,
  prompt_version text not null,
  reserved_credits smallint not null default 1 check (reserved_credits = 1),
  provider_mode text not null default 'mock' check (provider_mode in ('mock','live')),
  provider_job_id text,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  lease_expires_at timestamptz,
  error_code text,
  result_path text,
  result_mime text,
  result_width integer,
  result_height integer,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  unique (user_id, client_request_id),
  check (status <> 'succeeded' or (result_path is not null and result_mime is not null and result_width > 0 and result_height > 0 and finished_at is not null))
);

create table public.credit_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  generation_id uuid references public.generations(id) on delete restrict,
  kind text not null check (kind in ('signup_bonus','generation_charge','generation_refund')),
  amount smallint not null,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  check ((kind = 'signup_bonus' and amount = 5 and generation_id is null)
      or (kind = 'generation_charge' and amount = -1 and generation_id is not null)
      or (kind = 'generation_refund' and amount = 1 and generation_id is not null))
);

create unique index one_signup_bonus_per_user on public.credit_ledger(user_id) where kind = 'signup_bonus';
create unique index one_charge_per_generation on public.credit_ledger(generation_id) where kind = 'generation_charge';
create unique index one_refund_per_generation on public.credit_ledger(generation_id) where kind = 'generation_refund';
create index generations_user_created_idx on public.generations(user_id, created_at desc);
create index ledger_user_created_idx on public.credit_ledger(user_id, created_at desc);

alter table public.credit_accounts enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.generations enable row level security;

create policy "read own account" on public.credit_accounts for select to authenticated using ((select auth.uid()) = user_id);
create policy "read own ledger" on public.credit_ledger for select to authenticated using ((select auth.uid()) = user_id);
create policy "read own generations" on public.generations for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.credit_accounts, public.credit_ledger, public.generations from anon, authenticated;
grant select on public.credit_accounts, public.credit_ledger, public.generations to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('generations', 'generations', false, 10485760, array['image/svg+xml','image/png','image/webp','image/jpeg'])
on conflict (id) do update set public = false;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.credit_accounts(user_id, balance) values (new.id, 5);
  insert into public.credit_ledger(user_id, kind, amount, idempotency_key)
  values (new.id, 'signup_bonus', 5, 'signup:' || new.id::text);
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
revoke all on function public.handle_new_user() from public, anon, authenticated;
