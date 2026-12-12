# Vibe Check

[![Browser tests](https://github.com/shijiayu98-tech/vibe-check/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/shijiayu98-tech/vibe-check/actions/workflows/test.yml) · [English](README.md) · [SKILL.md](skills/vibe-check/SKILL.md) · [MIT](LICENSE)

在桌面和手机宽度各跑一次同样的操作。哪一步失败、预期看到什么、实际显示什么，都能在一份离线 HTML 报告里查看。

![An intentional mismatch at step six on desktop and mobile](preview.png)

这里故意把预期进度写成 3/3。报告显示两个视口实际都是 2/3。点击 Before 或 At failure 切换截图。

## 安装 Skill

```sh
npx skills add shijiayu98-tech/vibe-check --skill vibe-check
```

> 在本地看板添加任务并刷新。如果任务没有保存，告诉我哪个步骤失败，并给我看操作前后的截图。

## 试跑内置看板

在仓库根目录开始。需要 Node.js 20+。 示例不需要账号或额外的 AI API 密钥。

```sh
cd skills/vibe-check
npm ci --ignore-scripts
npx playwright install chromium
npm test
npm start
```

单独打开 `out/report.html` 即可切换前后截图。`report.json` 适合程序读取，`report.md` 需与四张 PNG 放在一起。运行 `node scripts/smoke.mjs` 可复现上图的预期错误，查看 `out/failure/report.html`。

## 为自己的项目编写步骤

第一条命令重放内置示例。要使用第二条命令，先启动本地项目，把 [examples/launch.json](skills/vibe-check/examples/launch.json) 复制为 `steps.json`，按实际页面修改选择器、文字和端口。

```sh
node scripts/run.mjs sample examples/launch.json out/launch
node scripts/run.mjs http://127.0.0.1:3000 steps.json out/custom
```

| 检查 | 如何解读 |
| --- | --- |
| 操作结果 | `expect` 等待可见元素包含指定文字。点击成功只说明执行了点击。 |
| 失败定位 | 报告列出步骤、选择器和预期文字。可读取时显示实际文字，最多 120 个字符。失败后跳过该视口的后续操作。 |
| 页面检查 | 检查初始和最终横向溢出、控件标签、损坏图片和标题。失败时尽量列出相关元素。 |

任一检查失败时退出码为 1。390 像素宽的 Chromium 窗口只能模拟窄屏布局。标签检查属于初步筛查，加载耗时仅供参考。

可设置环境变量 `BROWSER_CHANNEL=chrome` 使用已安装的 Chrome。每次使用新的输出目录。只在可信的本地项目中使用虚构数据。浏览器会拦截普通外部 HTTP 请求，本地后端仍可能访问真实服务。分享前请检查截图、文字和输出文件。

---

同一份 JSON 可以交给 [Repo to Demo](https://github.com/shijiayu98-tech/repo-to-demo) 把已验证的流程录成演示视频。
