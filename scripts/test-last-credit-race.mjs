#!/usr/bin/env node
/**
 * Real two-connection proof for the last-credit race.
 *
 * Requires psql and a LOCAL or disposable database. It creates one random
 * authenticated test user, spends four of the five signup credits, then keeps
 * one transaction open through reserve_generation while a second independent
 * session calls the same RPC. PostgreSQL must serialize them on the account
 * row: exactly one reserves the final credit and the other is insufficient.
 */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is required (use the local Supabase database URL).');
  process.exit(2);
}

const userId = randomUUID();
const requests = Array.from({ length: 6 }, () => randomUUID());
const inputJson = JSON.stringify({
  imageType: 'marketing_poster',
  ratio: '1:1',
  style: 'auto',
  scene: 'auto',
  whitespace: 'none',
  subject: 'last credit race probe',
  supplement: '',
});

function sqlText(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

function reserveCall(requestId, fingerprint) {
  return `select public.reserve_generation(${sqlText(userId)}::uuid, ${sqlText(requestId)}::uuid, ${sqlText(fingerprint)}, ${sqlText(inputJson)}::jsonb, 'race probe', 'en', '2027-01-01.1', 'mock')`;
}

function runPsql(sql) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'psql',
      ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '--dbname', databaseUrl, '-c', sql],
      { env: process.env, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', (error) => reject(new Error(`Could not start psql: ${error.message}`)));
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

function requireSuccess(label, result) {
  if (result.code !== 0) {
    throw new Error(`${label} failed (${result.code}): ${result.stderr.trim()}`);
  }
  return result.stdout;
}

function jsonResults(stdout) {
  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line));
}

const cleanup = `delete from auth.users where id = ${sqlText(userId)}::uuid;`;
let exitCode = 0;

try {
  const setup = `
    insert into auth.users (
      id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    ) values (
      ${sqlText(userId)}::uuid,
      '00000000-0000-0000-0000-000000000000'::uuid,
      'authenticated', 'authenticated', ${sqlText(`race-${userId}@example.invalid`)},
      null, now(), '{}'::jsonb, '{}'::jsonb, now(), now()
    );
  `;
  requireSuccess('race fixture setup', await runPsql(setup));

  // Start from the real signup balance of 5 and spend four through the RPC.
  for (let index = 0; index < 4; index += 1) {
    const stdout = requireSuccess(
      `warm-up reservation ${index + 1}`,
      await runPsql(reserveCall(requests[index], `race-warm-${index}`)),
    );
    const result = jsonResults(stdout)[0];
    if (!result?.ok || result.balance !== 4 - index) {
      throw new Error(`Warm-up reservation ${index + 1} returned unexpected result: ${stdout.trim()}`);
    }
  }

  // Session A reserves the last credit, then deliberately sleeps before COMMIT
  // while still holding credit_accounts FOR UPDATE. Session B starts later and
  // must block on that row, then observe balance 0 after A commits.
  const sessionA = runPsql(`begin; ${reserveCall(requests[4], 'race-a')}; select pg_sleep(2); commit;`);
  await new Promise((resolve) => setTimeout(resolve, 350));
  const sessionB = runPsql(reserveCall(requests[5], 'race-b'));
  const [a, b] = await Promise.all([sessionA, sessionB]);
  const results = [
    ...jsonResults(requireSuccess('race session A', a)),
    ...jsonResults(requireSuccess('race session B', b)),
  ];

  const winners = results.filter((result) => result.ok === true);
  const losers = results.filter((result) => result.ok === false);
  if (
    results.length !== 2
    || winners.length !== 1
    || winners[0].balance !== 0
    || losers.length !== 1
    || losers[0].error_code !== 'INSUFFICIENT_CREDITS'
  ) {
    throw new Error(`Expected one win at balance 0 and one insufficient result; got: ${JSON.stringify(results)}`);
  }

  const auditSql = `
    select json_build_object(
      'balance', (select balance from public.credit_accounts where user_id = ${sqlText(userId)}::uuid),
      'generations', (select count(*)::int from public.generations where user_id = ${sqlText(userId)}::uuid),
      'charges', (select count(*)::int from public.credit_ledger where user_id = ${sqlText(userId)}::uuid and kind = 'generation_charge')
    );
  `;
  const audit = jsonResults(requireSuccess('race audit', await runPsql(auditSql)))[0];
  if (!audit || audit.balance !== 0 || audit.generations !== 5 || audit.charges !== 5) {
    throw new Error(`Race audit failed: ${JSON.stringify(audit)}`);
  }
  console.log(`last-credit race passed: ${JSON.stringify({ results, audit })}`);
} catch (error) {
  exitCode = 1;
  console.error(error instanceof Error ? error.message : String(error));
} finally {
  // Best effort cleanup; the random auth user is harmless in a disposable CI DB.
  await runPsql(cleanup).catch(() => undefined);
}

process.exit(exitCode);
