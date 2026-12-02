/**
 * Deploy the cloud saves' server (DESIGN §16, 3.27.0) to your Cloudflare account, from this machine.
 *
 *   npx wrangler login        once: signs this machine in to Cloudflare (opens the browser)
 *   npm run cloud:deploy      makes the database the first time, deploys the Worker, and writes its address
 *
 * The first time it writes the database's id into cloud/wrangler.toml and the address into src/ui/cloud-url.ts:
 * commit both, then build the app again so it knows where to save. Later deploys change neither.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const cloud = join(root, 'cloud');
const toml = join(cloud, 'wrangler.toml');
const urlFile = join(root, 'src', 'ui', 'cloud-url.ts');
const DATABASE = 'the-depot-saves';
const isWindows = process.platform === 'win32';

function fail(message: string): never {
  console.error(`\n${message}`);
  process.exit(1);
}

/** Runs wrangler in cloud/, shows what it says, and returns it. */
function wrangler(args: string[], allowFail = false): string {
  console.log(`\n> wrangler ${args.join(' ')}`);
  const r = spawnSync('npx', ['--yes', 'wrangler@4', ...args], { cwd: cloud, shell: isWindows, encoding: 'utf8' });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  process.stdout.write(out);
  if (r.status !== 0 && !allowFail) fail(`wrangler ${args[0]} failed.`);
  return out;
}

const who = wrangler(['whoami'], true);
if (/not authenticated|You are not logged in/i.test(who)) fail('Sign this machine in to Cloudflare first: npx wrangler login');

// The database, the first time.
let config = readFileSync(toml, 'utf8');
if (config.includes('database_id = "not-made-yet"')) {
  const made = wrangler(['d1', 'create', DATABASE], true);
  let id = /"?database_id"?\s*[:=]\s*"([0-9a-f-]{36})"/.exec(made)?.[1];
  if (!id) {
    // Made before: find it.
    const list = wrangler(['d1', 'list', '--json'], true);
    try {
      id = (JSON.parse(list.slice(list.indexOf('['))) as { name: string; uuid: string }[]).find((d) => d.name === DATABASE)?.uuid;
    } catch {
      // Not JSON: no id.
    }
  }
  if (!id) fail(`Couldn't find the id of the database ${DATABASE}. Put it in cloud/wrangler.toml as database_id and run this again.`);
  config = config.replace('database_id = "not-made-yet"', `database_id = "${id}"`);
  writeFileSync(toml, config);
  console.log(`\nThe database's id is in cloud/wrangler.toml.`);
}

const deployed = wrangler(['deploy']);
const url = /https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev/.exec(deployed)?.[0];
if (!url) fail('Deployed, but its address wasn’t in what wrangler said. Put it in src/ui/cloud-url.ts by hand.');

const before = readFileSync(urlFile, 'utf8');
const after = before.replace(/export const CLOUD_URL = '[^']*';/, `export const CLOUD_URL = '${url}';`);
if (after !== before) {
  writeFileSync(urlFile, after);
  console.log(`\nThe address is in src/ui/cloud-url.ts: ${url}\nCommit cloud/wrangler.toml and src/ui/cloud-url.ts, then build the app again.`);
} else console.log(`\nDeployed to ${url}.`);
console.log(`The privacy policy is at ${url}/privacy`);
