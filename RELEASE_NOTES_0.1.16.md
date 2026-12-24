# v0.1.16 — 共享 Editor 与随机画布名

本版仅发布源码，不含 Editor。首次安装需 Node.js 22+、npm、Git 和 Bash。在源码根目录运行 `bash scripts/bundle-editor.sh` 从官方 `jgraph/drawio` 下载固定版本资源，或通过 `DRAWIO_EDITOR_DIR` 复用已有资源。然后进入 `mcp-app-server` 执行 `npm ci --omit=dev`，按 [README](https://github.com/superyu99/drawio-mcp-editor/blob/v0.1.16/README.md) 配置。Agent 截图与 PNG 导出需要可用的 Chrome、Edge 或 Chromium。

- 单机 stdio 首次启动检测并按需启动 `127.0.0.1:41391`，后续窗口复用兼容的 Editor。无须开机启动项。端口冲突不会改用随机端口；编辑器加载超时会返回 Viewer 并显示错误。
- 从老版本升级：先显式保存画布。单机配置移除 `DRAWIO_VIEWER_EDITOR_URL` 和旧的 `DRAWIO_EDITOR_PORT`，重载 MCP 后用新卡片测试。显式外部地址仍支持；此模式的后台截图改用 CDP 从本地读取 Editor 资源，不再常驻第二个 Editor HTTP 服务。浏览器仍有临时调试端口，单个 MCP 进程一次只渲染一张图。
- XML、Mermaid 创建和加载每次追加四位随机后缀。Agent 必须使用工具结果的完整 `name`，结果附带 `agentReminder`。保留人工编辑摘要和 `get_diagram_changes` 查询。
- 共享的是 Editor 静态资源。工作副本仍按 MCP 进程隔离，重启前请保存。随机名只在当前实例内检查冲突，不提供跨进程文件锁。
