# Android CI/CD

Push committed changes to `main` to test, build, and release Budgetry:

```sh
git push origin main
```

Watch **Actions → Android CI/CD**. No manual version command or tag is required.

## Release gates

1. Install exactly the dependencies in `pnpm-lock.yaml`.
2. Check that app versions and native build numbers agree.
3. Run TypeScript, ESLint, and `pnpm test`.
4. Export the Android JavaScript bundle to catch Metro and asset errors. The later native build compiles Hermes bytecode.
5. Calculate the release version and generate the Android project.
6. Run the native release unit-test task and build the signed APK.
7. Save the APK as a workflow artifact, create its tag, upload the APK and checksum to a draft, and publish it as the latest GitHub release.

Any failed command stops the pipeline. Tests, bundling, or build failures create neither a tag nor a release. If publishing fails after the tag is pushed, rerun the workflow to finish that same version. An existing published release is left unchanged.

Pull requests into `main` run the app checks only. They cannot run the signing or publishing job. A manual run is also available on `main` for retries. Main releases are serialized to prevent version collisions; when several pushes arrive during a build, GitHub keeps the newest pending run.

## Versioning

Versions increase automatically from existing `vMAJOR.MINOR.PATCH` tags. For example, with `v0.1.1` already present, the next successful main build becomes `v0.1.2`, then `v0.1.3`. An explicitly configured higher version is respected. Tags with prerelease suffixes or unrelated names are ignored.

CI updates `package.json`, `app.json`, Android `versionCode`, and iOS `buildNumber` for the build. After the build passes, it creates a release commit containing those exact version files and tags that commit. The release commit is a child of the tested main commit; CI pushes only the tag. It does not push version-bump commits to `main`, so local pushes do not require pulling bot commits. The tag and release notes record the original source commit.

Version files on `main` therefore describe the development baseline. The generated release tag contains the actual published version. To intentionally start a higher minor or major version, use `pnpm release:version 0.2.0` (or another higher version), commit both version files, and push normally.

Automatic releases are regular releases, including `0.x` versions, and appear with the **Latest** badge. Preserve the same Android signing key to allow installations to update without losing local data.

## Repository setup

Keep these existing repository Actions secrets configured:

- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`

The publishing job requests `contents: write` on its built-in `GITHUB_TOKEN`; no personal access token is needed. Repository or organization policies must allow that permission and creation of `v*` tags. No write access to the protected `main` branch is needed.

## Local checks

Use Node 22.18 or newer for the built-in TypeScript support used by the tests.

```sh
pnpm release:check
pnpm typecheck
pnpm lint
pnpm test
pnpm exec expo export --platform android --no-bytecode --max-workers 2 --output-dir .qa/ci-export
```

The app tests cover amount entry, expense summaries, Manila dates, calendar boundaries, budget proration, and effective budget rules. Release tests cover version selection, retries, and native build numbers using temporary Git repositories. These checks do not replace device or UI testing; the pipeline does not currently run an Android emulator or iOS distribution.
