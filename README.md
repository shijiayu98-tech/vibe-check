# Vibe Check

[![Browser tests](https://github.com/shijiayu98-tech/vibe-check/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/shijiayu98-tech/vibe-check/actions/workflows/test.yml) · [简体中文](README.zh-CN.md) · [SKILL.md](skills/vibe-check/SKILL.md) · [MIT](LICENSE)

**Find the step that broke.** Replay the same flow at desktop and phone widths. Compare screenshots and see the expected and observed text in one offline HTML report.

![An intentional mismatch at step six on desktop and mobile](preview.png)

This example deliberately expects 3 of 3 tasks done. The app shows 2 of 3. Toggle **Before** and **At failure** in the HTML report to inspect the difference.

## Install the agent skill

```sh
npx skills add shijiayu98-tech/vibe-check --skill vibe-check
```

> Add a task on my local board and refresh. If it disappears, show me the failed step and the screenshots.

## Try the bundled board

Start in a checkout of this repository with Node.js 20+. The sample needs no account or AI API key.

```sh
cd skills/vibe-check
npm ci --ignore-scripts
npx playwright install chromium
npm test
npm start
```

Open `out/report.html` on its own. It embeds all four screenshots. Use `report.json` in scripts or keep the PNGs next to `report.md`. Run `node scripts/smoke.mjs` after the sample to reproduce the intentional mismatch above in `out/failure/report.html`.

## Adapt the flow to your app

The first command replays the included example. For the second, start your local web server, copy [examples/launch.json](skills/vibe-check/examples/launch.json) to `steps.json` and adapt the selectors, text and port.

```sh
node scripts/run.mjs sample examples/launch.json out/launch
node scripts/run.mjs http://127.0.0.1:3000 steps.json out/custom
```

| Check | How to interpret it |
| --- | --- |
| User outcome | `expect` waits for visible text containing the supplied substring. Follow important clicks with an assertion. |
| Failed step | Inspect `results[].failure` for the step, selector, expectation and up to 120 characters of observed text when available. Remaining steps in that viewport are skipped. |
| Page quality | Initial and final horizontal overflow, possible missing control names, broken images and document title. Element hints are included where possible. |

Failed checks exit with code 1. A narrow 390 px Chromium viewport tests layout only. Label checks are heuristic and load time is informational.

Set `BROWSER_CHANNEL=chrome` to use an installed Chrome. Use a fresh output folder for each run. Work with trusted local apps and synthetic data. Ordinary external HTTP requests are blocked in the browser. Local backends can still affect real services. Review outputs before sharing.

---

Reuse the same JSON with [Repo to Demo](https://github.com/shijiayu98-tech/repo-to-demo) to turn the verified steps into a demo video.
