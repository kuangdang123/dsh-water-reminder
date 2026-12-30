# 喝水提醒 · dsh-water-reminder

DeepSeek Harness 的喝水提醒插件：会话头部右上角一个进度环 + 倒计时胶囊，到点弹出可自动收起的提醒卡片，并在受支持的平台上把窗口叫到最前。

![icon](icon.png)

## 功能

- **倒计时胶囊**：环形进度 + 剩余时间，hover 有高亮反馈，点击打开设置面板。
- **到点提醒**：卡片浮在头部下方，显示已专注时长、建议补水量、今日进度；三个动作是「喝了」「不喝」「勿扰（30 / 60 / 120 分钟）」。
- **自动收起**：卡片顶部一条 2px 计时线，默认 20 秒后收起并顺延 5 分钟。
- **可输入数值**：面板里每个规则都能直接输入数字（回车或失焦生效），也支持 − / + 微调，超范围自动夹取。
- **今日进度**：面板顶部一条蓝色水量进度条，显示已喝 / 目标与百分比，达标后转绿；卡片里另有一条独立进度，与收起倒计时分开。
- **饮品记录**：奶茶（按 500 ml）、咖啡 / 茶（各 300 ml）、其他（250 ml）一键记一次，毫升数并入今日饮水进度，进度条下方拆开显示「水 · 饮品」；可撤销上一杯。
- **本地记录**：面板底部保存最近 5 天明细与近 7 天平均、达标天数，最多 180 天；只写 `localStorage`，插件没有任何上传逻辑，需要带走时点「导出 JSON」存成本机文件。
- **窗口置顶**：客户端 `POST /dsh-water-reminder/raise`，由 Host 半侧调用 Windows `SetForegroundWindow`；被系统拒绝时退化为闪烁任务栏。

默认值取《中国居民膳食指南（2022）》：60 分钟一杯、200 ml、每日 1700 ml。

## 安装

插件以 DSH bundle 形式提供，需要一个声明了 `dsh.bundle.patch` 的包。把本目录放到本机任意位置后，用插件管理器按本地目录安装：

```text
plugin_manager install_bundle  target=<本目录的绝对路径>
```

或在 profile 的 `cordis.patch.yml` 里手动插入一行：

```yaml
- insert:
    - id: water-reminder
      name: '@local/dsh-water-reminder'
```

安装后客户端会自动注册两个座位：`conversation.session.header.utilities#water-reminder-pill` 与 `shell.overlay#water-reminder-layer`。

## 兼容性

需要 DeepSeek Harness `^0.4.1-alpha.1`（见 `package.json` 的 `engines.dsh`）。窗口置顶只在 Windows 上生效，其它平台与纯浏览器环境下只有页内卡片。

## 开发

```bash
npm test          # 跑 tick 时序回归测试
```

`client.js` 是单文件的 Client 实现，通过 `window.__ModuleLoader__` 注册；`index.js` 是 Host 半侧，只负责置顶路由。改动后调用插件管理器的 `set_plugin`（`enabled: true`）触发重组，客户端部分走 HMR 即可生效。

## 说明

- 计时依附于页面：DSH 完全关闭期间不计时，重开后按保存的下次提醒时间继续。
- 设置存在 `localStorage` 的 `dsh.water-reminder.v1`；写入失败时面板底部会提示「设置未能保存」。
- 更细的使用说明见 [docs/DETAIL.md](docs/DETAIL.md)。

## License

MIT