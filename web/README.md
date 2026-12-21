# ShapeSpaceExplorer web viewer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), acting as developer C. **Date:** 2026-12-21 (ticket F1).

Browser viewer and Python converter for ShapeSpaceExplorer results. What we are building and why is in
[`WEB_VIEWER_PLAN.md`](../WEB_VIEWER_PLAN.md); tickets and schedule are in
[`WEB_VIEWER_IMPLEMENTATION_PLAN.md`](../WEB_VIEWER_IMPLEMENTATION_PLAN.md).

| Folder | Contents |
|---|---|
| `converter/` | Python package `sse_convert` (CLI `sse-convert`): reads MATLAB `.mat` results, writes bundles |
| `viewer/` | TypeScript web app (added in ticket F2) |
| `schema/` | Bundle format spec (ticket F4) |
| `validation/` | MATLAB golden-output script and harness |
| `fixtures/` | Small test bundle (ticket F6) |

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

`requirements-dev.txt` pins exact versions. On a nearly full disk, add `--no-cache` to both `uv`
commands so uv keeps no download cache.

### 5. Run the tests

From `web/converter`:

| | Linux and macOS | Windows (PowerShell) |
|---|---|---|
| Tests | `.venv/bin/pytest` | `.venv\Scripts\pytest` |
| Lint | `.venv/bin/ruff check .` | `.venv\Scripts\ruff check .` |

Or activate the environment first (`source .venv/bin/activate` on Linux and macOS,
`.venv\Scripts\Activate.ps1` on Windows), then run `pytest` and `ruff check .`.

All tests should pass. The viewer's `npm install` and `npm test` steps will be added here with its
scaffold (ticket F2).

### Data

Never commit `.mat` files or bundles; `.gitignore` excludes them. The example datasets are on
Zenodo, <https://zenodo.org/records/14999396> (CC BY 4.0). The implementation plan says where the
team's copies are.
