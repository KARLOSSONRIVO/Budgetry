import { readFileSync, writeFileSync } from 'node:fs';

function parseVersion(version) {
  if (typeof version !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
    throw new Error('Use a version with three numbers, such as 0.1.0.');
  }
  const parts = version.split('.').map(Number);
  const [major, minor, patch] = parts;
  if (major > 2099 || minor > 999 || patch > 999 || parts.every(part => part === 0)) {
    throw new Error('Use major 0–2099 and minor/patch 0–999, starting at 0.0.1.');
  }
  return parts;
}

function buildNumber([major, minor, patch]) {
  return major * 1_000_000 + minor * 1_000 + patch;
}

function main() {
  const [action, tag, ...extra] = process.argv.slice(2);
  const manifestText = readFileSync('package.json', 'utf8');
  const configText = readFileSync('app.json', 'utf8');
  const manifest = JSON.parse(manifestText);
  const config = JSON.parse(configText);
  const current = parseVersion(manifest.version);
  if (manifest.version !== config.expo.version) {
    throw new Error('package.json and app.json must have the same version.');
  }
  if (extra.length || (tag && action !== 'check')) throw new Error('Pass one version or bump type.');

  if (action === 'check') {
    if (tag && tag !== 'v' + manifest.version) {
      throw new Error('The tag must match app version v' + manifest.version + '.');
    }
    const code = buildNumber(current);
    if (config.expo.android.versionCode !== code || config.expo.ios.buildNumber !== String(code)) {
      throw new Error('Native build numbers must match the release version. Run release:version with a higher version.');
    }
    console.log('Budgetry v' + manifest.version + ', build ' + code);
    return;
  }

  if (!action) throw new Error('Use npm run release:version -- patch, minor, major, or a version.');
  const bumpIndex = ['major', 'minor', 'patch'].indexOf(action);
  let next;
  if (bumpIndex >= 0) {
    next = current.map((part, index) => index > bumpIndex ? 0 : part);
    next[bumpIndex] += 1;
  } else {
    next = parseVersion(action);
  }
  const version = next.join('.');
  parseVersion(version);
  if (buildNumber(next) <= buildNumber(current)) throw new Error('Choose a version higher than the current version.');

  manifest.version = version;
  config.expo.version = version;
  config.expo.android.versionCode = buildNumber(next);
  config.expo.ios.buildNumber = String(buildNumber(next));
  try {
    writeFileSync('package.json', JSON.stringify(manifest, null, 2) + '\n');
    writeFileSync('app.json', JSON.stringify(config, null, 2) + '\n');
  } catch (error) {
    writeFileSync('package.json', manifestText);
    writeFileSync('app.json', configText);
    throw error;
  }
  console.log('Budgetry v' + version + '. Commit both version files before creating tag v' + version + '.');
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
