import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { test } from 'node:test';
import { prepareRelease, releasePlan } from '../scripts/auto-release.mjs';

const source = 'a'.repeat(40);
const tag = (name, commit) => ({ name, source: commit });

test('first release uses the configured app version', () => {
  assert.deepEqual(releasePlan('0.1.1', [], source), { tag: 'v0.1.1', version: '0.1.1', existing: false, latest: true });
});

test('new pushes increment the highest version even when main has an older manifest', () => {
  const tags = [tag('v0.1.9'), tag('v0.1.10'), tag('v0.1.2')];
  assert.equal(releasePlan('0.1.1', tags, source).tag, 'v0.1.11');
});

test('a manually configured higher minor or major version is respected', () => {
  assert.equal(releasePlan('0.2.0', [tag('v0.1.9')], source).tag, 'v0.2.0');
});

test('unrelated tags and prerelease tags do not affect app versioning', () => {
  const tags = ['backup', 'v0.2.0-beta.1', 'v01.2.3', 'v99999.0.0', 'v0.1.1'].map(name => tag(name));
  assert.equal(releasePlan('0.1.1', tags, source).tag, 'v0.1.2');
});

test('retrying a source commit reuses its tag even after a newer release', () => {
  const tags = [tag('v0.1.2', source), tag('v0.1.3', 'b'.repeat(40))];
  assert.deepEqual(releasePlan('0.1.1', tags, source), { tag: 'v0.1.2', version: '0.1.2', existing: true, latest: false });
});

test('patch rollover keeps native build numbers increasing', () => {
  assert.equal(releasePlan('0.1.1', [tag('v0.1.999')], source).tag, 'v0.2.0');
  assert.equal(releasePlan('0.1.1', [tag('v0.999.999')], source).tag, 'v1.0.0');
});

test('invalid versions and exhausted native build numbers stop the release', () => {
  assert.throws(() => releasePlan('bad', [], source), /Invalid release version/);
  assert.throws(() => releasePlan('0.0.0', [], source), /supported native build numbers/);
  assert.throws(() => releasePlan('0.1.1', [tag('v2099.999.999')], source), /supported native build numbers/);
});

function fixture(t) {
  const temporaryRoot = realpathSync(tmpdir());
  const cwd = mkdtempSync(join(temporaryRoot, 'budgetry-release-test-'));
  t.after(() => {
    assert.equal(dirname(realpathSync(cwd)), temporaryRoot);
    assert.ok(basename(cwd).startsWith('budgetry-release-test-'));
    rmSync(cwd, { recursive: true, force: true });
  });
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
  git('init', '--quiet');
  git('config', 'user.name', 'Release test');
  git('config', 'user.email', 'release-test@example.invalid');
  writeFileSync(join(cwd, 'package.json'), JSON.stringify({ version: '0.1.1' }));
  writeFileSync(join(cwd, 'app.json'), JSON.stringify({ expo: {
    version: '0.1.1', android: { versionCode: 1001 }, ios: { buildNumber: '1001' },
  } }));
  git('add', 'package.json', 'app.json');
  git('commit', '--quiet', '-m', 'App source');
  return { cwd, git, source: git('rev-parse', 'HEAD') };
}

test('release preparation updates both manifests and both native build numbers', t => {
  const repo = fixture(t);
  repo.git('tag', 'v0.1.1');
  const plan = prepareRelease(repo.cwd, repo.source);
  assert.equal(plan.tag, 'v0.1.2');
  const manifest = JSON.parse(readFileSync(join(repo.cwd, 'package.json'), 'utf8'));
  const { expo } = JSON.parse(readFileSync(join(repo.cwd, 'app.json'), 'utf8'));
  assert.equal(manifest.version, '0.1.2');
  assert.equal(expo.version, '0.1.2');
  assert.equal(expo.android.versionCode, 1002);
  assert.equal(expo.ios.buildNumber, '1002');
  assert.equal(repo.git('tag', '--list'), 'v0.1.1', 'preparing a build must not create a release tag');
});

test('annotated release tags let a fresh checkout retry an interrupted publish', t => {
  const repo = fixture(t);
  repo.git('tag', 'v0.1.1');
  repo.git('tag', '-a', 'v0.1.2', '-m', 'Budgetry v0.1.2', '-m', `Source-Commit: ${repo.source}`);
  const plan = prepareRelease(repo.cwd, repo.source);
  assert.deepEqual(plan, { tag: 'v0.1.2', version: '0.1.2', existing: true, latest: true });
});

test('inconsistent app versions fail before a tag can be created', t => {
  const repo = fixture(t);
  const path = join(repo.cwd, 'app.json');
  const config = JSON.parse(readFileSync(path, 'utf8'));
  config.expo.version = '0.1.0';
  writeFileSync(path, JSON.stringify(config));
  assert.throws(() => prepareRelease(repo.cwd, repo.source));
  assert.equal(repo.git('tag', '--list'), '');
});
