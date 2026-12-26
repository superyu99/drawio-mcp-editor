# Draw.io MCP Editor

这是基于 [jgraph/drawio-mcp](https://github.com/jgraph/drawio-mcp) 的非官方本地增强版。Agent 在聊天中生成画布，用户在完整 Editor 中修改，Agent 可以读取人工改动并继续绘制。见 [发行说明](https://github.com/superyu99/drawio-mcp-editor/releases)。

## 首次安装：单机 stdio（默认，适合交给 Agent 执行）

以下步骤假设 IDE 和 MCP 在同一台机器、同一网络环境中运行。**只注册一次 stdio 服务；不运行 `npm start`，不配置转发，不手动启动 Editor。**

### 1. 准备运行环境和安装包

- 在 IDE 所用环境执行 `node -v` 和 `npm -v`。要求 Node.js 22+ 和 npm。内嵌卡片需要支持 MCP Apps 的 IDE。
- Agent 的 `get_snapshot` 和 `export_diagram(format: "png")` 需要本机可运行的 Chrome、Edge 或 Chromium，任选一种。已有 Edge 等就不用再装 Chrome。浏览器不随包分发；只使用 Viewer、Edit、工具栏 PNG 或保存 `.drawio` 不要求额外安装浏览器。
- 从 [GitHub Releases](https://github.com/superyu99/drawio-mcp-editor/releases/latest) 下载最新稳定版源码并解压，或克隆对应标签。**仓库和发行包都不含 Editor**。下文以包含 `mcp-app-server/` 的目录为仓库根目录。
- 首次安装在仓库根目录执行 `bash scripts/bundle-editor.sh`（需要 Git、Node.js 和网络；Windows 使用 Git Bash）。脚本从官方 [jgraph/drawio](https://github.com/jgraph/drawio) 固定版本下载 `src/main/webapp`，替换本机 `mcp-app-server/vendor/drawio-webapp/`。已有兼容资源可跳过下载，直接复制到该目录或使用 `DRAWIO_EDITOR_DIR`。`npm ci` 和 MCP 启动不会下载 Editor。

### 2. 安装依赖并生成本机配置

在仓库根目录依次执行（Windows 可使用 PowerShell）。首次安装 npm 依赖需要网络或预先准备的缓存。以下命令只打印配置，不修改 IDE 文件。

```sh
cd mcp-app-server
npm ci --omit=dev
node --input-type=module -e "import {findEditorDirectory} from './src/editor-host.js'; import {readOfflineViewerAssets} from './src/offline-assets.js'; readOfflineViewerAssets(process.env.DRAWIO_EDITOR_DIR || findEditorDirectory()); console.log('Editor assets OK')"
node -e "console.log(JSON.stringify({mcpServers:{drawio:{command:process.execPath,args:[require('node:path').resolve('src/index.js'),'--stdio'],env:{DRAWIO_OFFLINE:'1',DRAWIO_ICON_SERVICE_URL:'off'}}}},null,2))"
```

资源检查失败时先补全 Editor，再往下做。需要 Agent 截图时，再执行下面的检测；成功会打印浏览器路径。如果找不到，安装一种受支持的浏览器或配置 `DRAWIO_BROWSER_PATH`。

```sh
node --input-type=module -e "import {findBrowserExecutable} from './src/official-snapshot.js'; console.log(findBrowserExecutable())"
```

### 3. 注册 Cursor MCP

先备份配置。默认使用用户目录的 `~/.cursor/mcp.json`，仅当前项目使用时改用 `.cursor/mcp.json`，二选一。**只合并或更新 `mcpServers.drawio`，保留其他服务和配置**。检查插件和项目是否重复注册了同名服务。使用上一步生成的实际绝对路径；以下仅为示例：

```json
{
  "mcpServers": {
    "drawio": {
      "command": "/usr/local/bin/node",
      "args": ["/opt/drawio-mcp-editor/mcp-app-server/src/index.js", "--stdio"],
      "env": {
        "DRAWIO_OFFLINE": "1",
        "DRAWIO_ICON_SERVICE_URL": "off"
      }
    }
  }
}
```

默认保持最小配置。只有确有需要时才在 `env` 添加以下字符串：

- `DRAWIO_LOCAL_EDITOR_PORT`：默认 `41391`。端口被占用时各窗口统一改用另一个固定端口，不随机回退。
- `DRAWIO_EDITOR_DIR`：仅外置资源需要。在自检终端和生成配置的 `env` 中都设置为包含 `index.html` 的资源目录绝对路径。
- `DRAWIO_BROWSER_PATH`：浏览器可执行文件绝对路径，不是安装目录。`DRAWIO_EXPORT_DIR`：持久导出目录，默认 `~/drawio-exports`。

**本地不要设置 `DRAWIO_VIEWER_EDITOR_URL`**，设置它表示已有外部 Editor，会跳过本地检测和启动。旧配置中的 `DRAWIO_EDITOR_PORT` 也请移除。特殊部署见 [资源说明](README_BUNDLED_EDITOR.md)。可选的绘图 Skill 位于 `plugins/cursor/skills/drawio/SKILL.md`，仅需复制到 `~/.cursor/skills/drawio/SKILL.md`，不必再注册插件 MCP。

### 4. 启动和验收

1. 在 Cursor 重载 Draw.io MCP，必要时执行 `Developer: Reload Window`。查看 MCP 输出中的 `[drawio-mcp]`：`version` 应与本次安装的 `mcp-app-server/package.json` 中的 `version` 一致，`mode` 为 `stdio`，`entry` 指向本次安装目录。不要用历史卡片验收。
2. **重启电脑后，第一次启动 stdio MCP 时**，它检查固定端口上的健康接口。连接被拒绝才尝试启动一次独立 Editor；后续窗口检测到兼容服务就复用。IDE 若延迟启动 MCP，首次调用才触发。关闭首个窗口不会主动终止 Editor。Editor 只提供静态资源，画布由独立的共享 stdio 后端管理。
3. 在本机执行以下检查（自定义端口时替换数字），应返回 `service: drawio-editor`、`protocolVersion: 1`、`ready: true`。不兼容或无响应时检查占用者，勿反复刷新或直接结束未知进程。

```sh
node -e "fetch('http://127.0.0.1:41391/__drawio_health__',{signal:AbortSignal.timeout(2000)}).then(r=>r.json()).then(console.log)"
```

4. Agent 调用 `list_diagrams`，再调用 `create_diagram` 用 XML 创建 `install-check`。确认工具返回 `name` 和 `agentReminder`，用**实际返回的完整名称**调用 `get_current_diagram`。若浏览器可用，调用 `get_snapshot` 并打开返回的 PNG 检查。报告实际结果，不要把未执行的步骤标为通过。
5. 请用户在新卡片点 **Edit**，移动节点并改字，再点 **Finish editing**。Agent 用 `get_diagram_changes` 和 `get_current_diagram` 核对改动。若 IDE 支持 `updateModelContext`，还会收到变更摘要，但不保证自动触发回复。编辑器 10 秒未就绪会返回 Viewer 并提示地址；先检查健康接口，再检查 IDE 嵌入限制。

## 日常使用与升级

- 从 0.1.21 起，`--stdio` 命令不变，每条连接独立通信。同一用户、安装路径及相同 `DRAWIO_VIEWER_EDITOR_URL`、`DRAWIO_EDITOR_DIR`、`DRAWIO_OFFLINE`、`DRAWIO_SESSION_GROUP` 原值的连接默认共享临时画布。可选的 `DRAWIO_SESSION_GROUP` 用于静态分组。同组用 `list_diagrams` 查看画布，按完整名称读写。仅在内部使用 `--shared-backend`，不要写进 IDE 配置。
- 最后一个连接断开后保留 300 秒，重连会取消退出。后端退出后不会恢复临时画布。原地升级前请保存并关闭所有相关连接，等旧后端退出。设置 `DRAWIO_SHARED_STDIO=0` 并重启连接可恢复独立模式。MCP 输出中 `proxy` 的 `log` 字段指向诊断日志，只记录启动、连接、退出和错误码等元数据，不记录 XML。
- XML、Mermaid 创建及 `load_diagram` 每次都追加四位随机小写字母或数字，例如 `install-check-k9w2`。总长不超过 64；同一实例内重名会重试。不要自行拼接、去掉后缀或省略 `name`。使用 `update_diagram` 修改已有图，不要重新创建。
- `Finish editing` 只更新临时副本。关闭或重启 MCP 前显式 **Save .drawio**。下次 `load_diagram` 传入已有 `.drawio` 的绝对路径（最多 5,000,000 字节）。加载保留多页原文；显式保存时写回源文件并检查外部改动。多个窗口不要同时写同一文件，随机名不是跨进程锁。
- `get_snapshot` 返回临时 PNG。`export_diagram` 导出持久文件；同名重复导出会覆盖。每个 MCP 进程仅允许一个后台渲染任务，遇到 `RENDER_BUSY` 请等当前任务结束。离线包不保证图中外链图片和字体可用。
- 升级前先保存画布、备份配置。新包解压到新目录，按第 1 步复用或下载 Editor，再重复第 2–4 步，保留自定义导出目录。若需要更新正在使用的静态资源，先关闭相关窗口并停止确认属于旧安装的 `serve-local-editor.js`，或重启电脑。不要删除旧资源后继续复用旧服务。

开发测试：在 `mcp-app-server` 运行 `npm ci`、`npm test -- --test-concurrency=1`。Editor 安装脚本会在本地资源目录保留上游许可与修订信息。
