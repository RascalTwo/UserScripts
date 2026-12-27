# Build shared code into each script

Status: Accepted, 2026-12-27

## Context and Problem Statement

People should be able to install one script for one site, so the IMDb and YouTube copy buttons are separate scripts. They need the same clipboard queue, and the YouTube scripts all need the same way to find the player. A userscript is installed as a single file, so it can't import from its neighbours.

## Decision

Shared code lives in `shared/`, each script's own code in `src/`, and `build.mjs` pastes the shared parts in to produce the installable scripts. The build only pastes text: no bundler, no dependencies and no minifying, so people can still read what they install.

The generated scripts are committed at the repo root, because the install and update links point straight at them. The cost is that a change to `src/` or `shared/` reaches nobody until the build is run, the version in each affected script is raised, and the result is committed.

## Alternatives Considered

- One script for both sites: no build and no duplication, but someone who only wants the IMDb button has to run it on YouTube too.
- Loading the shared file with `@require`: no build, but each script then depends on a second download, and managers keep their own copy of it, so a fix to the shared file alone may not reach people.
- Copying the code into each script by hand: no build, but the clipboard queue has browser-specific workarounds that would have to be fixed twice.
- A bundler such as esbuild: handles real imports, but adds a dependency and rewrites the code for what is only text pasting.
- Publishing the generated files as GitHub release assets instead of committing them: keeps generated code out of the repo, but adds a release workflow.
