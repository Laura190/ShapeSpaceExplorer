# ShapeSpaceExplorer web viewer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), acting as developer C. **Date:** 2026-12-21 (ticket F1).
- **Updated 2026-12-21** by Claude (Opus 5.5, `claude-opus-5-5`), working as A (ticket F2): the
  converter install now installs the package itself, and the viewer's set-up and tests are added
  (steps 6 and 7).
- **Updated 2026-12-21** by Claude (Opus 5.5, `claude-opus-5-5`), working as A (ticket F3): the
  `tools/` folder and the "Continuous integration" section.

Browser viewer and Python converter for ShapeSpaceExplorer results. What we are building and why is in
[`WEB_VIEWER_PLAN.md`](../WEB_VIEWER_PLAN.md); tickets and schedule are in
[`WEB_VIEWER_IMPLEMENTATION_PLAN.md`](../WEB_VIEWER_IMPLEMENTATION_PLAN.md).

| Folder | Contents |
|---|---|
| `converter/` | Python package `sse_convert` (CLI `sse-convert`): reads MATLAB `.mat` results, writes bundles |
| `viewer/` | TypeScript web app: Vite, Vitest unit tests, Playwright browser tests |
| `schema/` | Bundle format spec (ticket F4) |
| `validation/` | MATLAB golden-output script and harness |
| `fixtures/` | Small test bundle (ticket F6) |
| `tools/` | Repository checks run by CI: the large-file guard and the dependency licence report |

## Set-up

You need **Node.js 24 LTS** (for the viewer) and **Python 3.12** (for the converter). Everything below
installs into your user account; no administrator rights are needed. Run the commands from the
repository root unless a step says otherwise.

### 1. Get the code

```bash
git clone https://github.com/Laura190/ShapeSpaceExplorer.git
cd ShapeSpaceExplorer
```

### 2. Install Node.js 24 LTS

Check first: if `node --version` prints `v24.x`, skip this step.

- **Linux:** download the "Linux Binaries (x64)" `.tar.xz` of the latest v24 release from
  <https://nodejs.org/en/download>, check it against that release's `SHASUMS256.txt`, unpack it and
  put its `bin/` folder on your `PATH`:
  ```bash
  V=v24.24.0   # or the latest v24.x
  curl -fO https://nodejs.org/dist/$V/node-$V-linux-x64.tar.xz
  curl -fO https://nodejs.org/dist/$V/SHASUMS256.txt
  grep " node-$V-linux-x64.tar.xz\$" SHASUMS256.txt | sha256sum -c -
  mkdir -p ~/.local/opt ~/.local/bin
  tar -xJf node-$V-linux-x64.tar.xz -C ~/.local/opt
  for b in node npm npx; do ln -sf ~/.local/opt/node-$V-linux-x64/bin/$b ~/.local/bin/$b; done
  ```
  Ubuntu puts `~/.local/bin` on the `PATH` by default; open a new terminal if `node` is not found.
  A version manager such as [nvm](https://github.com/nvm-sh/nvm) (`nvm install 24`) also works.
- **macOS:** the v24 macOS installer (`.pkg`) from <https://nodejs.org/en/download>, or
  `nvm install 24`, or `brew install node@24`.
- **Windows:** the v24 Windows installer (`.msi`) from <https://nodejs.org/en/download>, or
  `winget install OpenJS.NodeJS.LTS`.

### 3. Install uv and Python 3.12

We use [uv](https://docs.astral.sh/uv/) to get Python 3.12 without touching the system Python.

- **If Python 3 is already installed:** `python3 -m pip install --user uv`
  (on Windows: `py -m pip install --user uv`).
- **Otherwise:** follow <https://docs.astral.sh/uv/getting-started/installation/>.

Then:

```bash
uv python install 3.12
```

### 4. Create the converter environment

```bash
cd web/converter
uv venv --python 3.12 .venv
uv pip install --python .venv -r requirements-dev.txt
```

`requirements-dev.txt` pins exact versions, and its last line installs the converter itself in
editable mode, so the `sse-convert` command works and code changes take effect without
reinstalling. `pyproject.toml` declares the same dependencies as minimum versions. On a nearly
full disk, add `--no-cache` to both `uv` commands so uv keeps no download cache.

### 5. Run the converter tests

From `web/converter`:

| | Linux and macOS | Windows (PowerShell) |
|---|---|---|
| Tests | `.venv/bin/pytest` | `.venv\Scripts\pytest` |
| Lint | `.venv/bin/ruff check .` | `.venv\Scripts\ruff check .` |

Or activate the environment first (`source .venv/bin/activate` on Linux and macOS,
`.venv\Scripts\Activate.ps1` on Windows), then run `pytest` and `ruff check .`.

All tests should pass.

### 6. Install the viewer's tools

```bash
cd web/viewer
npm ci
```

`npm ci` installs the exact versions in `package-lock.json` into `node_modules/` (about 115 MB).
Use `npm install <package>` only when adding or upgrading a dependency, and commit the changed
`package-lock.json`.

### 7. Run the viewer's checks

From `web/viewer`:

| Command | What it does |
|---|---|
| `npm test` | Unit tests (Vitest) |
| `npm run lint` | oxlint, with type-aware rules (`oxlint --type-aware`; the rules are in `.oxlintrc.json`) |
| `npm run typecheck` | TypeScript strict check of `src/` and of the Node-side files |
| `npm run build` | Production build into `dist/` |
| `npm run dev` | Development server with live reload; open the address it prints |
| `npm run test:e2e` | Browser tests (Playwright) against the production build: Chromium, Firefox and WebKit; with `SSE_INSTALLED_BROWSERS=1`, also the installed Chrome and Edge (projects `chrome`, `msedge`) |

The browser tests need the browsers once: `npx playwright install chromium firefox webkit`
(about 1.4 GB, in `~/.cache/ms-playwright` on Linux). WebKit on Linux also needs system libraries;
`npx playwright install-deps webkit` lists them and installs them with `sudo`. To run one browser:
`npm run test:e2e -- --project=chromium`. The projects `chrome` and `msedge` use the Google Chrome and
Microsoft Edge installed on the machine (Playwright's `channel`). They're listed only when
`SSE_INSTALLED_BROWSERS` is set, so a bare `npm run test:e2e` runs just the three engines:
`SSE_INSTALLED_BROWSERS=1 npm run test:e2e -- --project=chrome`.

**Real Safari and the installed Firefox** (R4), which Playwright can't drive, have a smoke set run
over WebDriver by our own small client: `npm run build`, then
`node e2e/webdriver/smoke.mjs --browser firefox` (needs geckodriver) or `--browser safari` (macOS,
after `sudo safaridriver --enable` once). The top of `e2e/webdriver/smoke.mjs` says what it covers
and what it leaves out. `node scripts/check-dist-clean.mjs` checks that none of it is in `dist/`.

**Test bundles.** `node scripts/make-test-bundle.mjs bundles/test-50` writes a small, valid,
synthetic bundle (no real data) into the git-ignored `bundles/` folder. Add `--shapes` for outline
chunks; `--points 40960 --shapes` gives 40 chunks of 4 MiB (162 MiB in all). `--broken bytes` or
`--broken version` writes a bundle a reader must reject. Tests can import `makeTestBundle` from the
same file. The options are listed at the top of the script.

**Real data in the browser tests.** `SSE_EXP3_BUNDLE=<folder> npm run test:e2e` also opens that
Experiment 3 bundle (on the development machine: `/home/camdu/Documents/sse_example_data/bundles/exp3`);
without the variable that test is skipped, as in CI. Headless browsers may have no WebGL (headless
Firefox here): the tests then check the viewer's "could not start WebGL" message instead of the
drawing. Add `--headed` to draw on the real GPU.

### Data

Never commit `.mat` files or bundles; `.gitignore` excludes them. The example datasets are on
Zenodo, <https://zenodo.org/records/14999396> (CC BY 4.0). The implementation plan says where the
team's copies are.

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and on each push to `master`. Its jobs, and
how to run the same checks locally (from the repository root):

| Job | What it checks | Locally |
|---|---|---|
| Converter and tools | ruff, then pytest for `converter/` and `tools/` | `cd web/converter`, then `.venv/bin/ruff check . ../tools`, `.venv/bin/pytest` and `.venv/bin/pytest ../tools` |
| Viewer | oxlint, TypeScript, Vitest, build, and a check that the build holds no test-only code (`scripts/check-dist-clean.mjs`) | steps 6 and 7 above |
| Viewer in chromium / firefox / webkit | Playwright, one job per browser | `npm run test:e2e -- --project=webkit` in `web/viewer` |
| *Real browsers* (`real-browsers.yml`; not on pull requests, not required) | Chrome and Edge on Ubuntu and Windows, Firefox with WebGL2 under Xvfb, and the WebDriver smoke set in real Safari and the installed Firefox; on pushes to `master` that touch the viewer, weekly, and by hand | as above, with `--project=chrome` or `msedge`; the smoke set as above |
| Large-file guard | No committed file over 5 MB, except under `web/fixtures/` and the exemptions listed in the script | `web/converter/.venv/bin/python web/tools/check_file_sizes.py` |
| Licence report | Every Python and npm dependency, development tools included, has an allowed licence | `web/converter/.venv/bin/python web/tools/check_licences.py python`, and the same with `npm web/viewer` |

The licence allow-list, and the few per-package exceptions with their reasons, are in
`web/tools/licence_policy.toml`. When a new dependency fails the report, change the dependency, or
add a reviewed entry there with its reason. The report also appears on the run's summary page on
GitHub.
