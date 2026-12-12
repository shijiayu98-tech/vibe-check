# Vibe Check

[![Browser tests](https://github.com/shijiayu98-tech/vibe-check/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/shijiayu98-tech/vibe-check/actions/workflows/test.yml) · [English](README.md) · [SKILL.md](skills/vibe-check/SKILL.md) · [MIT](LICENSE)

用一句话描述验收目标，在桌面、平板和手机宽度回放操作。离线报告会标出失败步骤、浏览器错误、网络异常和画面变化。

![Desktop, tablet and phone](preview.png)

图中故意将预期进度写成 3/3。三个视口都捕获到实际进度 2/3，可切换查看操作前和失败时的截图。

## 安装 Skill

```sh
npx skills add shijiayu98-tech/vibe-check --skill vibe-check
```

> $vibe-check 验收本地看板新增任务、勾选和刷新保存，在三种尺寸下检查并附上失败截图。

## 试跑 v1.0

从仓库根目录开始。需要 Node.js 20+。已安装 Chrome 时可设置 `BROWSER_CHANNEL=chrome`，跳过 Chromium 安装。

```sh
cd skills/vibe-check
npm ci --ignore-scripts
npx playwright install chromium
npm test
npm start
node scripts/run.mjs sample - out/goal --goal '新增任务“发布公告”，勾选完成并刷新验证'
```

命令行内置中英文规则支持单个新增表单、列表任务勾选、点击并检查结果、按标题浏览页面。例如 `添加“周报”并刷新验证`、`点击“保存”后显示“已保存”`、`展示页面`。复杂需求交给宿主 Agent 查看源码和界面后生成步骤。独立脚本无需 AI 密钥，无法推断时会提示使用明确的计划。

## 验收与视觉回归

打开 `out/report.html` 离线对比截图，或使用 `report.json`、`report.md`、PNG 和 `plan.json`。可运行 `node scripts/smoke.mjs` 重现上图。默认检查 1280×720、768×1024 和 390×844 三种 Chromium 视口。视口模拟无法覆盖真机行为。

```sh
node scripts/run.mjs sample examples/launch.json out/base --sizes 1280x720,390x844 --mask ".clock"
node scripts/run.mjs sample examples/launch.json out/current --sizes 1280x720,390x844 --mask ".clock" --baseline out/base --threshold 0.001
```

- 操作、断言和页面质量分开统计。最后一个操作之后必须存在断言。失败退出码为 1，该视口后续步骤跳过。查看 `results[].failure` 和 `events`。
- 控制台错误、未捕获异常、失败请求和 HTTP 4xx/5xx 会导致失败。页面检查包括横向溢出、标题、损坏图片和疑似缺失标签。标签检查仅供参考。
- 请使用相同环境、计划和遮罩的成功报告作为基线。对比最终视口 PNG，任一 RGB 通道相差超过 16 即计入变化，默认允许 0.1% 的像素变化。差异图在报告中用红色标示。可重复指定 `--mask` 遮住动态内容。
- 只有获得修改授权后，Agent 才会根据证据修复应用并复测。命令行也可显式指定 `--repair /absolute/fix.mjs`。该本地 Node 脚本拥有当前用户权限，接收失败报告的绝对路径，须自行完成修复。只使用已审查的可信脚本。每次限时 120 秒，最多修复两次，报告分存于 `attempt-1` 至 `attempt-3`。

## 共用操作脚本

将本地应用地址、选择器和目标文字替换成自己的内容。两个项目都能重放 [launch.json](skills/vibe-check/examples/launch.json)。

```sh
node scripts/run.mjs sample examples/launch.json out/launch
node scripts/run.mjs http://127.0.0.1:3000 steps.json out/custom
```

脚本支持 1–50 步的 JSON 数组或 `{"version":"1.0","steps":[...]}`。

| 操作 | 字段 |
| --- | --- |
| `click`、`hover`、`scroll`、`waitFor`、`expectVisible` | `selector` 指向目标。滚动至目标或等待可见。 |
| `fill`、`press`、`select`、`drag` | `selector` 加 `value`，分别表示输入内容、按键、选项值、拖放终点选择器。 |
| `reload`、`expectURL` | 刷新无需参数。网址断言使用 `value`，支持相对路径。 |
| `expect` | `selector` 和 `text`。**v1 默认精确匹配**，合并连续空白。旧脚本要部分匹配需写 `"match":"contains"`。 |

仅在可信本地项目中使用合成数据。浏览器拦截普通外部 HTTP 请求，本地后端仍可能访问真实服务。多次回放使用独立浏览器上下文，后端状态可能共享。请使用新的输出目录，分享前检查计划、截图和日志。

[Repo to Demo](https://github.com/shijiayu98-tech/repo-to-demo) · 可直接复用同一份 JSON。
