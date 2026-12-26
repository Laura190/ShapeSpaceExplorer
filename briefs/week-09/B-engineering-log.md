# Week 9 engineering log: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as B. **Started:** 2026-12-26.
- **Brief:** `briefs/week-09/B-frontend-developer.md`. Branch `b9-real-browsers` from `master` `6f51c64`.

## 2026-12-26

### What each runner offers (R4, look first)
**Source:** a throwaway probe workflow on the branch `b9-runner-probe` (never merged), runs
[51924752403](https://github.com/Laura190/ShapeSpaceExplorer/actions/runs/51924752403) and
[51925195855](https://github.com/Laura190/ShapeSpaceExplorer/actions/runs/51925195855).
- It printed each installed browser's version.
- It then opened a small page in each browser, through Playwright and through WebDriver. The page reports:
  - `getContext('webgl2')`, the unmasked renderer, the extensions the plot uses, and `deviceMemory`;
  - which files arrive when a folder is set on `<input webkitdirectory>`.
- WebDriver was spoken with plain `fetch`, so no WebDriver client was needed for the probe.

Every answer below comes from that output, unless it names another source.

| Runner image | Browser (how driven) | Version | WebGL2 | Renderer | Folder on `webkitdirectory` |
|---|---|---|---|---|---|
| `ubuntu-24.04` (ubuntu24 20261129.29.1) | Google Chrome (Playwright `channel: 'chrome'`) | 158.0.8127.88 | yes, headless | SwiftShader (ANGLE, Vulkan) | yes |
| | Microsoft Edge (`channel: 'msedge'`) | 158.0.4370.45 | yes, headless | SwiftShader | yes |
| | Playwright's Firefox | 162.0.1 | **no** headless; **yes under Xvfb** (`xvfb-run`), headed or headless | llvmpipe (Mesa) | yes |
| | Installed Firefox (geckodriver 0.37.1) | 161.0 | the same: no, yes under Xvfb | llvmpipe | **no**: "invalid argument: File not found" (a single file works) |
| | Playwright's Chromium, WebKit | 161.0.8219.4, 27.2 | yes | SwiftShader; "Apple GPU" (masked) | yes |
| `windows-latest` (win25-vs2026 20261213.340.1, Windows Server 2025) | Google Chrome | 159.0.8154.59 | yes, headless and headed | SwiftShader | yes |
| | Microsoft Edge | 159.0.4402.55 | yes, headless and headed | SwiftShader | yes |
| | Playwright's Firefox | 162.0.1 | **no**, headless or headed | — | yes |
| | Installed Firefox (geckodriver 0.37.1) | 162.0 | **no**, headless or headed | — | **no** ("File not found") |
| `macos-latest` | *waiting for a runner* | | | | |

Every runner reported 4 cores and 16 GB. Chrome and Edge reported `deviceMemory` 16; the others don't report it.

What this means:
- **Chrome and Edge:** both are on the Linux and Windows images. Windows has the newer ones (159 against 158), so the job runs on both. WebGL2 comes from SwiftShader, a software renderer, so their frame rates mean nothing about real hardware.
- **Firefox with WebGL2: Linux, under Xvfb.** Firefox needs a display to start its GL. Under `xvfb-run` it gets Mesa's llvmpipe, headless or not. Windows' Firefox has no WebGL2 at all; I assume its blocklist refuses the runner's basic display driver, but didn't check. So the specs that skip without WebGL2 can run in Playwright's Firefox on `ubuntu-24.04` under `xvfb-run`.
- **The installed Firefox** can't be driven by Playwright, which only drives its own patched build. geckodriver refuses a folder for `webkitdirectory`, as Safari may. So the WebDriver way into the app, if it works, also covers the installed Firefox.
