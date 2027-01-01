-- Task 5: credit reservation, idempotent replay, claiming, success
-- finalization and failure refund. Each transaction rolls back, so every
-- block starts from a clean migrated database.

begin;
select plan(12);

insert into auth.users(
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
) values (
  '00000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated',
  'authenticated',
  'credit-test@example.invalid',
  'not-a-real-password-hash',
  now(),
  '{}',
  '{}',
  now(),
  now()
);

select is(
  (select balance from public.credit_accounts where user_id = '00000000-0000-0000-0000-000000000001'),
  5,
  '注册送 5 分'
);

select is(
  (select count(*)::int from public.credit_ledger
   where user_id = '00000000-0000-0000-0000-000000000001'
     and kind = 'signup_bonus'),
  1,
  '只有一条赠送流水'
);

select is(
  (public.reserve_generation(
    '00000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000001',
    'fp-1',
    '{"imageType":"marketing_poster","ratio":"1:1","style":"auto","scene":"auto","whitespace":"none","subject":"一只橘猫","supplement":""}'::jsonb,
    '提示词',
    'zh',
    '2027-01-01.1',
    'mock'
  ))->>'status',
  'pending',
  '首次预留进入 pending'
);

select is(
  (public.reserve_generation(
    '00000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000001',
    'fp-1',
    '{"imageType":"marketing_poster","ratio":"1:1","style":"auto","scene":"auto","whitespace":"none","subject":"一只橘猫","supplement":""}'::jsonb,
    '提示词',
    'zh',
    '2027-01-01.1',
    'mock'
  ))->>'balance',
  '4',
  '首次预留扣 1 分'
);

select is(
  (select count(*)::int from public.generations
   where user_id = '00000000-0000-0000-0000-000000000001'),
  1,
  '首次预留创建一条任务'
);

select is(
  (public.reserve_generation(
    '00000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000001',
    'fp-1',
    '{}'::jsonb,
    '不同',
    'zh',
    'v',
    'mock'
  ))->>'status',
  'pending',
  '相同请求和指纹重放返回原状态'
);

select is(
  (public.reserve_generation(
    '00000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000001',
    'fp-1',
    '{}'::jsonb,
    '不同',
    'zh',
    'v',
    'mock'
  ))->>'balance',
  '4',
  '重放不重复扣分'
);

select is(
  (select count(*)::int from public.generations
   where user_id = '00000000-0000-0000-0000-000000000001'),
  1,
  '重放不建新任务'
);

select is(
  (public.claim_generation(
    (select id from public.generations
     where user_id = '00000000-0000-0000-0000-000000000001'
     limit 1),
    120
  ))->>'status',
  'processing',
  '可领取任务'
);

select is(
  (public.fail_and_refund_generation(
    (select id from public.generations
     where user_id = '00000000-0000-0000-0000-000000000001'
     limit 1),
    'PROVIDER_ERROR'
  ))->>'status',
  'failed',
  '失败置为终态'
);

select is(
  (select balance from public.credit_accounts
   where user_id = '00000000-0000-0000-0000-000000000001'),
  5,
  '失败退回 1 分'
);

select is(
  (public.fail_and_refund_generation(
    (select id from public.generations
     where user_id = '00000000-0000-0000-0000-000000000001'
     limit 1),
    'PROVIDER_ERROR'
  ))->>'balance',
  '5',
  '重复退款不增加余额'
);

select * from finish();
rollback;

begin;
select plan(7);

insert into auth.users(
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
) values (
  '00000000-0000-0000-0000-000000000002',
  '00000000-0000-0000-0000-000000000000',
  'authenticated',
  'authenticated',
  'credit-drain@example.invalid',
  'not-a-real-password-hash',
  now(),
  '{}',
  '{}',
  now(),
  now()
);

-- Consume the account's five credits. The account row lock means these
-- serial calls leave an unambiguous final balance of zero.
select lives_ok(
  $$select public.reserve_generation(
    '00000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000001',
    'fp-2-1',
    '{"imageType":"wallpaper_background","ratio":"16:9","style":"auto","scene":"auto","whitespace":"none","subject":"山与湖","supplement":""}'::jsonb,
    'p', 'zh', '2027-01-01.1', 'mock')$$,
  '第 1 次预留成功'
);
select lives_ok(
  $$select public.reserve_generation(
    '00000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000002',
    'fp-2-2',
    '{"imageType":"wallpaper_background","ratio":"16:9","style":"auto","scene":"auto","whitespace":"none","subject":"山与湖","supplement":""}'::jsonb,
    'p', 'zh', '2027-01-01.1', 'mock')$$,
  '第 2 次预留成功'
);
select lives_ok(
  $$select public.reserve_generation(
    '00000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000003',
    'fp-2-3',
    '{"imageType":"wallpaper_background","ratio":"16:9","style":"auto","scene":"auto","whitespace":"none","subject":"山与湖","supplement":""}'::jsonb,
    'p', 'zh', '2027-01-01.1', 'mock')$$,
  '第 3 次预留成功'
);
select lives_ok(
  $$select public.reserve_generation(
    '00000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000004',
    'fp-2-4',
    '{"imageType":"wallpaper_background","ratio":"16:9","style":"auto","scene":"auto","whitespace":"none","subject":"山与湖","supplement":""}'::jsonb,
    'p', 'zh', '2027-01-01.1', 'mock')$$,
  '第 4 次预留成功'
);
select lives_ok(
  $$select public.reserve_generation(
    '00000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000005',
    'fp-2-5',
    '{"imageType":"wallpaper_background","ratio":"16:9","style":"auto","scene":"auto","whitespace":"none","subject":"山与湖","supplement":""}'::jsonb,
    'p', 'zh', '2027-01-01.1', 'mock')$$,
  '第 5 次预留成功'
);

select is(
  (public.reserve_generation(
    '00000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000006',
    'fp-2-6',
    '{"imageType":"wallpaper_background","ratio":"16:9","style":"auto","scene":"auto","whitespace":"none","subject":"山与湖","supplement":""}'::jsonb,
    'p', 'zh', '2027-01-01.1', 'mock'
  ))->>'error_code',
  'INSUFFICIENT_CREDITS',
  '余额为 0 时拒绝'
);

select is(
  (select count(*)::int from public.generations
   where user_id = '00000000-0000-0000-0000-000000000002'),
  5,
  '余额不足不创建任务'
);

select * from finish();
rollback;

begin;
select plan(3);

insert into auth.users(
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
) values (
  '00000000-0000-0000-0000-000000000003',
  '00000000-0000-0000-0000-000000000000',
  'authenticated',
  'authenticated',
  'credit-conflict@example.invalid',
  'not-a-real-password-hash',
  now(),
  '{}',
  '{}',
  now(),
  now()
);

select is(
  (public.reserve_generation(
    '00000000-0000-0000-0000-000000000003',
    '30000000-0000-0000-0000-000000000001',
    'fp-3-original',
    '{"imageType":"avatar_character","ratio":"1:1","style":"auto","scene":"auto","whitespace":"none","subject":"角色","supplement":""}'::jsonb,
    'p', 'zh', '2027-01-01.1', 'mock'
  ))->>'status',
  'pending',
  '原始请求创建成功'
);

select is(
  (public.reserve_generation(
    '00000000-0000-0000-0000-000000000003',
    '30000000-0000-0000-0000-000000000001',
    'fp-3-different',
    '{"imageType":"avatar_character","ratio":"1:1","style":"auto","scene":"auto","whitespace":"none","subject":"角色","supplement":""}'::jsonb,
    'p', 'zh', '2027-01-01.1', 'mock'
  ))->>'error_code',
  'IDEMPOTENCY_CONFLICT',
  '不同指纹重放返回冲突'
);

select is(
  (select count(*)::int from public.generations
   where user_id = '00000000-0000-0000-0000-000000000003'),
  1,
  '冲突不创建任务'
);

select * from finish();
rollback;

begin;
select plan(7);

insert into auth.users(
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
) values (
  '00000000-0000-0000-0000-000000000004',
  '00000000-0000-0000-0000-000000000000',
  'authenticated',
  'authenticated',
  'credit-finalize@example.invalid',
  'not-a-real-password-hash',
  now(),
  '{}',
  '{}',
  now(),
  now()
);

select lives_ok(
  $$select public.reserve_generation(
    '00000000-0000-0000-0000-000000000004',
    '40000000-0000-0000-0000-000000000001',
    'fp-4',
    '{"imageType":"marketing_poster","ratio":"1:1","style":"auto","scene":"auto","whitespace":"none","subject":"成功登记","supplement":""}'::jsonb,
    'p', 'zh', '2027-01-01.1', 'mock')$$,
  '成功登记前置预留成功'
);

select throws_ok(
  $$select public.finalize_generation_success(
    (select id from public.generations where user_id = '00000000-0000-0000-0000-000000000004'),
    'u4/g.svg', 'image/svg+xml', 1024, 1024, 'mock:g')$$,
  'P0001',
  '未领取的 pending 任务不能直接成功'
);

select lives_ok(
  $$select public.claim_generation(
    (select id from public.generations where user_id = '00000000-0000-0000-0000-000000000004'),
    120)$$,
  '成功前先领取'
);

select is(
  (public.finalize_generation_success(
    (select id from public.generations where user_id = '00000000-0000-0000-0000-000000000004'),
    'u4/g.svg', 'image/svg+xml', 1024, 1024, 'mock:g'
  ))->>'status',
  'succeeded',
  '领取后成功登记'
);

select is(
  (public.finalize_generation_success(
    (select id from public.generations where user_id = '00000000-0000-0000-0000-000000000004'),
    'u4/g.svg', 'image/svg+xml', 1024, 1024, 'mock:g'
  ))->>'status',
  'succeeded',
  '相同结果重复成功登记幂等'
);

select is(
  (select count(*)::int from public.credit_ledger
   where generation_id = (select id from public.generations where user_id = '00000000-0000-0000-0000-000000000004')),
  1,
  '成功登记不新增积分流水'
);

select throws_ok(
  $$select public.fail_and_refund_generation(
    (select id from public.generations where user_id = '00000000-0000-0000-0000-000000000004'),
    'LATE_FAILURE')$$,
  'P0001',
  '已成功任务不能退款'
);

select * from finish();
rollback;

-- Concurrency note: reserve_generation holds each user's credit_accounts row
-- with FOR UPDATE before checking balance and inserting, so two concurrent
-- reservations competing for one remaining credit serialize on that row and
-- only the first can observe a positive balance. This is enforced by the
-- migration and cannot be demonstrated inside a single pgTAP transaction.
