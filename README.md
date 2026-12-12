# Vibe Check

**Your agent says it works. Replay the flow at two widths.** Check what actually survives a refresh, see the last browser state, and share the evidence with your team.

[简体中文](README.zh-CN.md) · [Skill instructions](skills/vibe-check/SKILL.md) · [MIT](LICENSE)

![Sample report comparing desktop and phone layouts](preview.png)

## Install the agent skill

```sh
npx skills add shijiayu98-tech/vibe-check --skill vibe-check
```

> Add a task to my local board, refresh and check it is still visible on desktop and mobile. Show the screenshots.

## Try the bundled board

From a checkout of this repository, use Node.js 20+. No app credentials or AI API key are needed for the sample.

```sh
cd skills/vibe-check
npm ci --ignore-scripts
npx playwright install chromium
npm test
npm start
```

Open `out/report.html` alongside the two PNGs. Markdown and JSON are included. Failed checks exit with status 1. Each viewport gets a fresh browser context. The runner checks horizontal overflow, likely missing control labels, broken images and the document title. Load time is informational.

## Use your own local app

Save the following as `steps.json`, replacing selectors and expected text to match your app. Start your development server, then run the command from the same skill directory.

```json
[
  {"action":"fill","selector":"input","value":"Ship it","caption":"Name a task"},
  {"action":"click","selector":"#add","caption":"Add it"},
  {"action":"reload","caption":"Refresh the board"},
  {"action":"expect","selector":"li:first-child","text":"Ship it","caption":"Saved"}
]
```

```sh
node scripts/run.mjs http://127.0.0.1:3000 steps.json out/custom
```

Use `sample` in place of the URL to run the plan against the bundled board. Set `BROWSER_CHANNEL=chrome` to use installed Chrome in place of managed Chromium. Use a fresh output directory for each run.

### Scope of v0.1

An expect step checks a visible text substring. Use assertions after each important action. The 390 px view simulates a narrow layout in Chromium. Touch behavior, browser compatibility, accessibility compliance and backend correctness require separate testing.

Use trusted projects and disposable data. Ordinary browser HTTP requests to external hosts are blocked, which may affect CDN assets. A local backend can still affect real services. Review all outputs before sharing them.

[MIT license](LICENSE)
