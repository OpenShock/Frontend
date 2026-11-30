# Patches

This folder holds patches for npm packages, applied by pnpm on install. Each patch is registered under `patchedDependencies` in [`pnpm-workspace.yaml`](../pnpm-workspace.yaml).

Patches are a last resort. Prefer an upstream fix, a version bump or an `overrides` entry when one of those solves the problem.

## Adding a patch

```sh
# 1. Extract the package into a temporary directory (the path is printed)
pnpm patch <package>@<version>

# 2. Edit the files in that directory

# 3. Write the patch here and register it in pnpm-workspace.yaml
pnpm patch-commit <printed-path>
```

Commit the generated `.patch` file together with the `pnpm-workspace.yaml` and `pnpm-lock.yaml` changes.

## Updating a patch

A patch is pinned to an exact package version, so a dependency bump leaves it unapplied. When that happens:

1. Check whether the new version still needs the fix. If not, remove the patch.
2. Otherwise, re-run the steps above against the new version and delete the old patch file.

## Removing a patch

```sh
pnpm patch-remove <package>@<version>
```

This deletes the patch file and its `patchedDependencies` entry. Run `pnpm install` afterwards to refresh the lockfile.

## Guidelines

- Keep each patch as small as possible, and patch the files that are actually shipped (usually `dist/`), not the sources.
- Explain why the patch exists in the commit message, and link the upstream issue or pull request so it is clear when the patch can be dropped.
