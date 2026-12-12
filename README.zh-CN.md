# Vibe Check

让同一条操作流程在桌面和手机宽度下分别运行。通过截图和断言，验证点击后的结果、刷新后的数据，以及页面是否出现横向溢出。

[English](README.md) · [使用说明](skills/vibe-check/SKILL.md) · [MIT](LICENSE)

![Sample report comparing desktop and phone layouts](preview.png)

## 安装 Skill

```sh
npx skills add shijiayu98-tech/vibe-check --skill vibe-check
```

> 请在本地看板添加任务，刷新后检查桌面端和手机端能否看到新任务，并附上截图。

## 运行自带示例

在仓库根目录使用 Node.js 20+。示例无需账号和额外的 AI API 密钥。

```sh
cd skills/vibe-check
npm ci --ignore-scripts
npx playwright install chromium
npm test
npm start
```

用浏览器打开 `out/report.html`，保留同目录的两张截图。另有 Markdown 和 JSON 报告。检查失败时程序返回状态码 1。页面加载时间仅供参考。

## 测试自己的项目

启动本地开发服务器。将下列内容存为 `steps.json`，按实际页面修改选择器、输入值、字幕和预期文字。在上述 Skill 目录执行命令。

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

也可以将网址换成 `sample`，对自带看板执行自定义步骤。设置环境变量 `BROWSER_CHANNEL` 为 `chrome` 即可使用已安装的 Chrome。每次运行请使用新的输出目录。

## 首版范围

每种宽度使用独立浏览器会话。点击成功只说明已完成点击，关键结果需用 expect 检查可见文字。手机视图为 390 像素宽的 Chromium 窗口。控件标签为初步检查，未覆盖真机触摸或完整无障碍测试。

仅对可信项目使用虚构数据。浏览器会拦截普通外部 HTTP 请求，远程资源可能无法加载。本地后端仍可能连接真实服务。分享前请检查录制和报告内容。
