# Vibe Check

[![Browser tests](https://github.com/shijiayu98-tech/vibe-check/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/shijiayu98-tech/vibe-check/actions/workflows/test.yml) · [简体中文](README.zh-CN.md) · [SKILL.md](skills/vibe-check/SKILL.md) · [MIT](LICENSE)

Describe a local web flow and check it at desktop, tablet and phone widths. The offline report shows failed steps, browser and network errors and visual changes.

![Desktop, tablet and phone](preview.png)

The example deliberately expects 3 of 3, while all three views show 2 of 3. Toggle Before and At failure to compare.

## Install the skill

```sh
npx skills add shijiayu98-tech/vibe-check --skill vibe-check
```

> $vibe-check Check that a new task stays complete after reload on my local board. Show any failures at all three widths.

## Try v1.0

Start in the repository root with Node.js 20+. Set `BROWSER_CHANNEL=chrome` to use installed Chrome instead of downloading Chromium.

```sh
cd skills/vibe-check
npm ci --ignore-scripts
npx playwright install chromium
npm test
npm start
node scripts/run.mjs sample - out/goal --goal 'Add "Ship notes", mark it done and refresh'
```

The built-in English and Chinese planner supports a single add form, task completion in a list, a named click with an expected result and a heading tour. Try `Add "Notes" and refresh`, `Click "Save" and expect "Saved"` or `Tour the page`. For complex requests the host agent reads the app and writes the plan. The standalone runner uses no AI key and rejects unsupported goals.

## Acceptance and visual regression

Open `out/report.html` offline or use `report.json`, `report.md`, PNGs and `plan.json`. Run `node scripts/smoke.mjs` after the sample to reproduce the failure above. Default Chromium viewports are 1280×720, 768×1024 and 390×844. These test layout only.

```sh
node scripts/run.mjs sample examples/launch.json out/base --sizes 1280x720,390x844 --mask ".clock"
node scripts/run.mjs sample examples/launch.json out/current --sizes 1280x720,390x844 --mask ".clock" --baseline out/base --threshold 0.001
```

- Actions, assertions and quality checks have separate counts. Include an assertion after the last action. A failed step skips the remaining steps at that size. Failures exit with code 1. Inspect `results[].failure` and `events`.
- Console errors, uncaught exceptions, failed requests and HTTP 4xx/5xx fail the run. Page checks cover horizontal overflow, title, broken images and potentially unnamed controls. Label checks are heuristic.
- Compare final viewport PNGs against a passing run with identical environment, plan and masks. A pixel counts if any RGB channel changes by more than 16. The default tolerance is 0.1% of pixels. Inspect the red highlights. Repeat `--mask` for dynamic regions.
- When authorized, the agent can fix the app and rerun the same plan. For scripted repairs, explicitly supply `--repair /absolute/fix.mjs`. That trusted Node script runs with your permissions, receives the absolute failing report path and implements the fix. Only use reviewed scripts. Each repair gets 120 seconds, with at most two repairs and reports in `attempt-1` through `attempt-3`.

## Shared plans

Replace the loopback URL, selectors and expected text for your app. Both projects replay [launch.json](skills/vibe-check/examples/launch.json).

```sh
node scripts/run.mjs sample examples/launch.json out/launch
node scripts/run.mjs http://127.0.0.1:3000 steps.json out/custom
```

Supply a JSON array of 1–50 steps or `{"version":"1.0","steps":[...]}`.

| Action | Fields |
| --- | --- |
| `click`, `hover`, `scroll`, `waitFor`, `expectVisible` | Use `selector` to target the control. Scroll brings it into view. Wait checks visibility. |
| `fill`, `press`, `select`, `drag` | Use `selector` plus `value` for text, key, option value or drop selector. |
| `reload`, `expectURL` | Reload takes no arguments. Supply a path or local URL in `value` for URL assertions. |
| `expect` | Use `selector` and `text`. **v1 defaults to exact text** after whitespace normalization. Set `"match":"contains"` for legacy substring behavior. |

Use trusted loopback apps and synthetic data. Ordinary external HTTP requests are blocked in the browser. Local servers can still call real services. Each run uses fresh browser storage but may share backend state. Use new output directories and review plans, screenshots and logs before sharing.

[Repo to Demo](https://github.com/shijiayu98-tech/repo-to-demo) · Replay the same JSON in the companion skill.
