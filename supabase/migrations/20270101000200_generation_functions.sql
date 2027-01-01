create or replace function public.reserve_generation(
  p_user_id uuid,
  p_client_request_id uuid,
  p_request_fingerprint text,
  p_input jsonb,
  p_prompt text,
  p_prompt_locale text,
  p_prompt_version text,
  p_provider_mode text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account public.credit_accounts%rowtype;
  v_existing public.generations%rowtype;
  v_generation public.generations%rowtype;
  v_balance integer;
begin
  if p_user_id is null
     or p_client_request_id is null
     or p_request_fingerprint is null
     or p_input is null
     or p_prompt is null
     or p_prompt_locale is null
     or p_prompt_locale not in ('zh', 'en')
     or p_prompt_version is null
     or p_provider_mode is null
     or p_provider_mode not in ('mock', 'live') then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_ARGUMENT');
  end if;

  -- The account row lock serializes all generations for one user, which also
  -- closes the race where two identical request IDs arrive at the same time.
  select * into v_account
  from public.credit_accounts
  where user_id = p_user_id
  for update;

  if not found then
    raise exception 'ACCOUNT_NOT_FOUND' using errcode = 'P0001';
  end if;

  select * into v_existing
  from public.generations
  where user_id = p_user_id
    and client_request_id = p_client_request_id
  order by created_at
  limit 1;

  if found then
    if v_existing.request_fingerprint <> p_request_fingerprint then
      return jsonb_build_object('ok', false, 'error_code', 'IDEMPOTENCY_CONFLICT');
    end if;

    return jsonb_build_object(
      'ok', true,
      'generation_id', v_existing.id,
      'status', v_existing.status,
      'balance', v_account.balance,
      'replayed', true,
      'record', to_jsonb(v_existing)
    );
  end if;

  -- Validate the new-task payload only after the idempotent replay path. A
  -- retry is identified by its request fingerprint; the replay body itself
  -- need not be revalidated or charged again.
  if coalesce(trim(p_input->>'subject'), '') = '' then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_ARGUMENT');
  end if;

  if v_account.balance < 1 then
    return jsonb_build_object(
      'ok', false,
      'error_code', 'INSUFFICIENT_CREDITS',
      'balance', v_account.balance
    );
  end if;

  insert into public.generations(
    user_id,
    client_request_id,
    request_fingerprint,
    image_type,
    ratio,
    style,
    scene,
    whitespace,
    subject,
    supplement,
    prompt_locale,
    prompt,
    prompt_version,
    provider_mode
  ) values (
    p_user_id,
    p_client_request_id,
    p_request_fingerprint,
    p_input->>'imageType',
    p_input->>'ratio',
    p_input->>'style',
    p_input->>'scene',
    p_input->>'whitespace',
    p_input->>'subject',
    coalesce(p_input->>'supplement', ''),
    p_prompt_locale,
    p_prompt,
    p_prompt_version,
    p_provider_mode
  )
  returning * into v_generation;

  update public.credit_accounts
  set balance = balance - 1,
      updated_at = now()
  where user_id = p_user_id
  returning balance into v_balance;

  insert into public.credit_ledger(
    user_id,
    generation_id,
    kind,
    amount,
    idempotency_key
  ) values (
    p_user_id,
    v_generation.id,
    'generation_charge',
    -1,
    'charge:' || v_generation.id::text
  );

  return jsonb_build_object(
    'ok', true,
    'generation_id', v_generation.id,
    'status', 'pending',
    'balance', v_balance,
    'replayed', false,
    'record', to_jsonb(v_generation)
  );
end;
$$;

create or replace function public.claim_generation(
  p_generation_id uuid,
  p_lease_seconds integer default 120
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_generation public.generations%rowtype;
  v_balance integer;
begin
  if p_generation_id is null then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_ARGUMENT');
  end if;

  if p_lease_seconds is null or p_lease_seconds < 1 or p_lease_seconds > 86400 then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_ARGUMENT');
  end if;

  select * into v_generation
  from public.generations
  where id = p_generation_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error_code', 'NOT_FOUND');
  end if;

  select balance into v_balance
  from public.credit_accounts
  where user_id = v_generation.user_id;

  if v_generation.status = 'processing'
     and v_generation.lease_expires_at is not null
     and v_generation.lease_expires_at >= now() then
    return jsonb_build_object(
      'ok', true,
      'claimed', false,
      'generation_id', v_generation.id,
      'status', v_generation.status,
      'balance', v_balance,
      'record', to_jsonb(v_generation)
    );
  end if;

  if v_generation.status not in ('pending', 'processing') then
    return jsonb_build_object(
      'ok', true,
      'claimed', false,
      'generation_id', v_generation.id,
      'status', v_generation.status,
      'balance', v_balance,
      'record', to_jsonb(v_generation)
    );
  end if;

  update public.generations
  set status = 'processing',
      attempt_count = attempt_count + 1,
      started_at = coalesce(started_at, now()),
      lease_expires_at = now() + make_interval(secs => p_lease_seconds)
  where id = p_generation_id
  returning * into v_generation;

  return jsonb_build_object(
    'ok', true,
    'claimed', true,
    'generation_id', v_generation.id,
    'status', v_generation.status,
    'balance', v_balance,
    'record', to_jsonb(v_generation)
  );
end;
$$;

create or replace function public.finalize_generation_success(
  p_generation_id uuid,
  p_result_path text,
  p_result_mime text,
  p_result_width integer,
  p_result_height integer,
  p_provider_job_id text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_generation public.generations%rowtype;
  v_balance integer;
begin
  if p_generation_id is null
     or coalesce(p_result_path, '') = ''
     or coalesce(p_result_mime, '') = ''
     or p_result_width is null or p_result_width <= 0
     or p_result_height is null or p_result_height <= 0 then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_ARGUMENT');
  end if;

  select * into v_generation
  from public.generations
  where id = p_generation_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error_code', 'NOT_FOUND');
  end if;

  if v_generation.status = 'succeeded' then
    if v_generation.result_path = p_result_path
       and v_generation.result_mime = p_result_mime
       and v_generation.result_width = p_result_width
       and v_generation.result_height = p_result_height then
      select balance into v_balance
      from public.credit_accounts
      where user_id = v_generation.user_id;
      return jsonb_build_object(
        'ok', true,
        'generation_id', v_generation.id,
        'status', v_generation.status,
        'balance', v_balance,
        'record', to_jsonb(v_generation)
      );
    end if;
    raise exception 'INVALID_STATE_TRANSITION' using errcode = 'P0001';
  end if;

  if v_generation.status = 'failed' then
    raise exception 'INVALID_STATE_TRANSITION' using errcode = 'P0001';
  end if;

  if v_generation.status <> 'processing' then
    raise exception 'INVALID_STATE_TRANSITION' using errcode = 'P0001';
  end if;

  update public.generations
  set status = 'succeeded',
      result_path = p_result_path,
      result_mime = p_result_mime,
      result_width = p_result_width,
      result_height = p_result_height,
      provider_job_id = p_provider_job_id,
      finished_at = now(),
      lease_expires_at = null
  where id = p_generation_id
  returning * into v_generation;

  select balance into v_balance
  from public.credit_accounts
  where user_id = v_generation.user_id;

  return jsonb_build_object(
    'ok', true,
    'generation_id', v_generation.id,
    'status', v_generation.status,
    'balance', v_balance,
    'record', to_jsonb(v_generation)
  );
end;
$$;

create or replace function public.fail_and_refund_generation(
  p_generation_id uuid,
  p_error_code text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_generation public.generations%rowtype;
  v_balance integer;
begin
  if p_generation_id is null or coalesce(p_error_code, '') = '' then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_ARGUMENT');
  end if;

  select * into v_generation
  from public.generations
  where id = p_generation_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error_code', 'NOT_FOUND');
  end if;

  if v_generation.status = 'succeeded' then
    raise exception 'INVALID_STATE_TRANSITION' using errcode = 'P0001';
  end if;

  if v_generation.status = 'failed' then
    select balance into v_balance
    from public.credit_accounts
    where user_id = v_generation.user_id;
    return jsonb_build_object(
      'ok', true,
      'generation_id', v_generation.id,
      'status', v_generation.status,
      'balance', v_balance,
      'record', to_jsonb(v_generation)
    );
  end if;

  if v_generation.status not in ('pending', 'processing') then
    raise exception 'INVALID_STATE_TRANSITION' using errcode = 'P0001';
  end if;

  update public.generations
  set status = 'failed',
      error_code = p_error_code,
      finished_at = now(),
      lease_expires_at = null
  where id = p_generation_id
  returning * into v_generation;

  -- Lock the account after the task so a concurrent reservation serializes
  -- cleanly through this user's account row.
  select balance into v_balance
  from public.credit_accounts
  where user_id = v_generation.user_id
  for update;

  update public.credit_accounts
  set balance = balance + 1,
      updated_at = now()
  where user_id = v_generation.user_id
  returning balance into v_balance;

  insert into public.credit_ledger(
    user_id,
    generation_id,
    kind,
    amount,
    idempotency_key
  ) values (
    v_generation.user_id,
    v_generation.id,
    'generation_refund',
    1,
    'refund:' || v_generation.id::text
  );

  return jsonb_build_object(
    'ok', true,
    'generation_id', v_generation.id,
    'status', v_generation.status,
    'balance', v_balance,
    'record', to_jsonb(v_generation)
  );
end;
$$;

revoke all on function public.reserve_generation(uuid, uuid, text, jsonb, text, text, text, text) from public, anon, authenticated;
revoke all on function public.claim_generation(uuid, integer) from public, anon, authenticated;
revoke all on function public.finalize_generation_success(uuid, text, text, integer, integer, text) from public, anon, authenticated;
revoke all on function public.fail_and_refund_generation(uuid, text) from public, anon, authenticated;

grant execute on function public.reserve_generation(uuid, uuid, text, jsonb, text, text, text, text) to service_role;
grant execute on function public.claim_generation(uuid, integer) to service_role;
grant execute on function public.finalize_generation_success(uuid, text, text, integer, integer, text) to service_role;
grant execute on function public.fail_and_refund_generation(uuid, text) to service_role;
