import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const versionScript = fileURLToPath(new URL('./version.mjs', import.meta.url));

function parts(version) {
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
    throw new Error(`Invalid release version: ${version}`);
  }
  const result = version.split('.').map(Number);
  if (result[0] > 2099 || result[1] > 999 || result[2] > 999 || result.every(value => value === 0)) {
    throw new Error(`Release version is outside the supported native build numbers: ${version}`);
  }
  return result;
}

const number = version => {
  const [major, minor, patch] = parts(version);
  return major * 1_000_000 + minor * 1_000 + patch;
};

export function releasePlan(currentVersion, tags, source) {
  if (!/^[a-f0-9]{40,64}$/.test(source ?? '')) throw new Error('A source commit SHA is required.');
  const currentNumber = number(currentVersion);
  const versions = tags.flatMap(tag => {
    if (!tag.name.startsWith('v')) return [];
    try {
      return [{ ...tag, version: tag.name.slice(1), number: number(tag.name.slice(1)) }];
    } catch {
      return [];
    }
  }).sort((a, b) => b.number - a.number);

  // A retry must finish the same release, including a tag pushed before an upload failed.
  const existing = versions.find(tag => tag.source === source);
  if (existing) return { tag: existing.name, version: existing.version, existing: true, latest: existing === versions[0] };

  const latest = versions[0];
  let version = currentVersion;
  if (latest && latest.number >= currentNumber) {
    const next = parts(latest.version);
    next[2] += 1;
    if (next[2] > 999) { next[2] = 0; next[1] += 1; }
    if (next[1] > 999) { next[1] = 0; next[0] += 1; }
    version = next.join('.');
    parts(version);
  }
  return { tag: `v${version}`, version, existing: false, latest: true };
}

export function prepareRelease(cwd = process.cwd(), source = process.env.GITHUB_SHA) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  source ??= git('rev-parse', 'HEAD');
  const records = git('for-each-ref', '--format=%(refname:strip=2)%00%(contents)%00', 'refs/tags').split('\0');
  const tags = [];
  for (let index = 0; index + 1 < records.length; index += 2) {
    tags.push({
      name: records[index].trim(),
      source: records[index + 1].match(/^Source-Commit: ([a-f0-9]{40,64})$/m)?.[1],
    });
  }
  const manifest = JSON.parse(readFileSync(resolve(cwd, 'package.json'), 'utf8'));
  const plan = releasePlan(manifest.version, tags, source);
  if (plan.version !== manifest.version) {
    execFileSync(process.execPath, [versionScript, plan.version], { cwd, stdio: 'pipe' });
  }
  execFileSync(process.execPath, [versionScript, 'check', plan.tag], { cwd, stdio: 'pipe' });
  return plan;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const plan = prepareRelease();
    console.log(`${plan.existing ? 'Retrying' : 'Preparing'} Budgetry ${plan.tag}`);
    if (process.env.GITHUB_OUTPUT) {
      appendFileSync(process.env.GITHUB_OUTPUT, `tag=${plan.tag}\nexisting=${plan.existing}\nlatest=${plan.latest}\n`);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
