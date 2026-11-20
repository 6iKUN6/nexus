# 0021 系统通知：权限等待、运行完成与失败

日期：2026-11-20

## 背景

v0.2 验收通过后进入内测。IM 式界面的核心回路依赖用户看到权限卡片，但用户切到别的应用后，run 停在授权请求或已经完成，Nexus 没有任何提醒。计划 §10.5 曾把通知列为可选项，内测前的实际取舍是：它决定了后台运行是否可信。

## 决定

- **触发**：会话状态发生迁移时通知三种情况——`waiting_user`（需要你处理）、`completed`（已完成）、`failed`（运行失败）。首次出现（启动恢复、新建）不算迁移，不通知。
- **静默条件**：窗口聚焦且正是当前会话时不通知——屏幕上的卡片本身就是提醒。后台会话在窗口聚焦时照常通知（与 IM 一致）。
- **判定位置**：UI 侧的纯函数 `conversationNotices(previous, next, { activeId, focused })`（`packages/ui/src/model/notifications.ts`），不依赖 DOM、可单测。core 与 protocol 不参与，因此不涉及协议变更。
- **展示**：renderer 经 preload 的 `notify()` 交给主进程，主进程用 `Notification` 展示；点击聚焦窗口并把 `nexus:notification-click` 发给 renderer，UI 打开对应会话。
- **防护**：主进程只用 `isAppUrl` 认可的页面发来的请求；payload 校验类型、空标题并截断到 200 字符；`NEXUS_NOTIFY=0` 关闭通知（smoke/perf 自动化运行使用）。

## 后果

- 系统通知权限首次展示时由 macOS 询问；用户拒绝后静默，应用内状态不受影响。
- 窗口关闭后 renderer 不存在，不会产生通知；托盘与后台常驻后移。
- preload 白名单新增两个窄通道（`notify`、`onNotificationClick`），只接受字符串参数，主进程重复校验。
