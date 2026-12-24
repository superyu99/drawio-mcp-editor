# v0.1.17 — Cursor 人工编辑摘要

在 Cursor 中点击 Finish editing 保存画布后，即使宿主未声明 `updateModelContext`，Viewer 也会尝试把修改摘要附到当前聊天输入框。保留附件并发送下一条消息，Agent 即可读取摘要。不会自动发送聊天消息。

- 其他 IDE 仅在声明支持时尝试发送。通知异步执行，超时 3 秒，失败仅告警、不重试，不影响画布保存。
- 同一聊天中连续编辑时，附件可能仅保留最近一次摘要。需要完整变更记录时，使用画布全名调用 `get_diagram_changes`。
- 升级前先保存临时画布。按 [README](https://github.com/superyu99/drawio-mcp-editor/blob/v0.1.17/README.md) 安装源码并复用或下载官方 Editor，重载 MCP 后用新卡片验证。无需新增配置、依赖或端口。
