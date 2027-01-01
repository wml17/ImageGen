begin;
select plan(4);
select has_table('public', 'credit_accounts', '积分账户存在');
select has_table('public', 'credit_ledger', '积分流水存在');
select has_table('public', 'generations', '生成任务存在');
select is((select public from storage.buckets where id = 'generations'), false, '生成桶私有');
select * from finish();
rollback;
