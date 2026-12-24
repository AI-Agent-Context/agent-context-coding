# Agent Context Coding

Install the shared Core context, coding context, and coding skills into the current project.

## Install

Run from the root of the project where you want the files:

    npx --package="git+https://github.com/AI-Agent-Context/agent-context-coding.git#main" -- agent-context-coding

The command downloads Coding and its Core dependency from GitHub. Use `npx.cmd` in PowerShell if script execution is disabled. After preflighting Coding destinations, the installer runs Core's `--project` installer, then rechecks Coding destinations before copying Coding files. Core installs its Global context, modules, bundled skills and skill-check scripts, and initializes missing shared profile files under the current user's `~/.agents/profile/`. Core does not configure the agent host to load the project context.

The Coding installer then copies:

- `CODING_CONTEXT.md` into the project root.
- The included skills into `.agents/skills/<skill-name>/`.

Requires Node.js `^18.17.0` or `>=20.5.0`. The Coding installer does not change agent-wide settings or load context automatically. If Core reports differing existing Core files, it lists them and asks `Do you want to continue? [y/N]`; `y` or `yes` confirms, and any other response, Enter, or closed input cancels. If canceled or Core fails, Coding files are not written, though Core may have installed some files before an interruption; inspect the project before retrying.

## Included skills

The package installs all of these skills:

| Skill | What it does |
|---|---|
| `diagnose-bug` | Investigates a reported bug, verifies its root cause, and checks an authorized fix. |
| `graphify` | Builds or queries a local code graph to locate relevant source. |
| `implement-feature` | Implements an agreed feature and verifies its acceptance criteria. |
| `karpathy-guidelines` | Keeps coding work simple, focused, and explicit about assumptions. |
| `optimize-performance` | Measures a performance bottleneck and checks an optimization against a baseline. |
| `plan-feature` | Turns a feature request into an evidence-based plan before implementation. |
| `refactor-code` | Restructures code while preserving observable behavior and checking regressions. |
| `review-architecture` | Assesses system boundaries, dependencies, and failure scenarios against project goals. |
| `review-code` | Reviews a concrete code change for correctness and regression defects. |
| `review-security` | Reviews a specified code or configuration area for security weaknesses. |
| `setup-project` | Sets up or repairs the local development environment and verifies the setup path. |
| `write-tests` | Adds behavior-focused automated tests for requirements, regressions, or coverage gaps. |

## Load context for a session

At the start of each session, load or attach `GLOBAL_WORKING_CONTEXT.md`. For software engineering work, also load `CODING_CONTEXT.md` and use the relevant coding skills from `.agents/skills/`.

## Portable skills directory

To put Coding skills under `skills/` instead of `.agents/skills/`, run:

    npx --package="git+https://github.com/AI-Agent-Context/agent-context-coding.git#main" -- agent-context-coding --target portable

Only the Coding skill destination changes. Core still runs with `--project` and installs its own files under the standard project paths, including Core skills in `.agents/skills/`. Context files remain in the project root.

## Existing files

Coding checks `CODING_CONTEXT.md` and each packaged Coding skill file before starting Core. It reuses identical files and installs missing ones. If a Coding file differs, installation stops before Core runs. Preserve your edits and resolve the conflict before retrying. Unrelated files in existing skill directories are preserved.

Core manages `GLOBAL_WORKING_CONTEXT.md` in the project root, its modules, skills and scripts. It reuses identical files and asks before replacing differing files. Back up any customizations before approving an update. If Core is cancelled or fails, Coding writes no files. After Core succeeds, Coding rechecks its destinations. If a Coding copy fails, Core remains installed. Inspect any reported partial installation before retrying.

## Install only Core

To install the shared Global Working Context as user-level instructions, run:

    npx --package="git+https://github.com/AI-Agent-Context/agent-context-core.git#main" -- agent-context-core

This does not install `CODING_CONTEXT.md` or coding skills.

## Use Graphify

The Coding installer includes the Graphify skill. Install the [official Graphify CLI](https://github.com/Graphify-Labs/graphify) separately when needed.

```sh
uv tool install graphifyy
```

From the project root, query an existing graph with `graphify query "<question>"`. To build a local graph of the project's code, use `graphify extract . --code-only`. Open the relevant source to verify important relationships and use targeted source searches when the graph is unavailable or incomplete. See the [Graphify skill](skills/graphify/SKILL.md) for details.
