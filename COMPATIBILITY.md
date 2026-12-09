# 兼容性与验证范围

| 系统 | 安装 / 后台发现 | 验证范围 |
| --- | --- | --- |
| Windows | Python / PowerShell，CIM 筛选 standalone + 单次 netstat PID 所属监听端口 | Windows 11 / 桌面 App 2.21.1、2.22.0；真实对话上下文、合并悬浮卡已实机验证并验收；CI 生命周期与数据测试 |
| Linux | Python3 / POSIX shell，当前用户 `/proc` + TCP/TCP6 socket inode | Ubuntu CI 原生端口测试、安装生命周期、官方 2.21.1 资源与 SDK 检查；完整登录 App GUI 待用户实机验证 |
| macOS | Python3 / POSIX shell，当前用户 `ps` + `lsof` PID 所属端口 | macOS CI 原生端口测试、安装生命周期、官方 2.21.1 资源与 SDK 检查；完整登录 App GUI 待用户实机验证 |

上表面向 **Antigravity 桌面 App 2.21.1 / 2.22.0**。CLI 使用独立 statusLine 适配；v0.7.0 新增自带 IDE 的独立 VSIX。VS Code、Visual Studio、JetBrains、Zed、Xcode 中的 Antigravity 扩展以及 iOS 尚未兼容。表中保留早期桌面 App 2.21.1 的资源验证记录；v0.8.13 的资源检查目标更新为 2.28.2，仍不等同于 IDE 或登录后 GUI 验收。
Python 3.10+ 仅用于生命周期，无 pip 依赖；后台使用宿主 Node，内嵌桥接需原生 WebSocket，建议 Node 24。Linux/macOS 架构跟随宿主，不分发平台二进制。官方系统要求见 [Antigravity 下载页](https://antigravity.google/download)。

2026-10-28 补充：Windows 11 / 桌面 App **2.28.0** 已实机验证修复后的单份控件、历史会话速率／Token／上下文恢复、详情卡、用量窗口、额度和会话往返切换。延迟回调与重复挂载的浏览器回归纳入三系统 CI；这不等同于 Linux/macOS 2.28.0 或新版独立 IDE 的登录后实机验收。安装后需要完整退出并重开宿主一次。

2026-10-29 / **v0.8.12**：App 与独立 IDE 共用有限历史队列、显式 `usageSync` 门控、同步所有权缓存及异步边界复核。普通轮询、普通卡片刷新和额度重置不启动历史补录；打开「查看用量统计」或点击其右上角「刷新用量」才发起导入。失权后的排队写入在提交前取消；队列／检查点超出预算或记录不可读取时，保留已有统计并报告部分覆盖。

本次本地验证：Node 334 项通过、1 项跳过；Python 81 项通过、1 项跳过（共 82 项）；IDE 11 项通过，相关浏览器回归通过。新版三系统发布 CI 会在发布流程中分别执行，不能将这些本地／浏览器结果视作 Linux/macOS 登录后原生 GUI 已验收。

2026-10-30 / App **2.28.2** 排查：官方发行列表确认版本与构建号；对官方 Linux 发行包只读检查，SDK 能提取并加载，Electron 默认调试端口和主要输入框标记仍存在。Windows 本机 2.28.2 的现有控件可见速率、缓存与上下文，使用仓库 v0.8.12 采集代码只读取得相应统计。实机已安装插件清单仍为 v0.8.9，因此不能据此宣称完整的 v0.8.12 安装、所有平台和所有用户环境均已验收。尚未复现反馈者的「完全不生效」场景，需要区分控件缺失与数据未连接，并核对实际加载版本、宿主类型及集成状态。官方资源 CI 配置改查 2.28.2，历史 2.21.1 的验证记录保留。

2026-10-30 / **v0.8.13**：修复 Windows 用户目录 Junction 导致的在线更新失败，支持逻辑路径与物理路径并保留运行时路径校验；补充旧数据布局的备份隔离、过期计划重查及三语言错误分类。本地 Node 340 项通过、1 项跳过；Python 93 项通过、1 项跳过（共 94 项）；三语言更新 UI 和三种真实进程升级场景通过。三系统完整回归及官方 2.28.2 资源检查作为发布前门禁。

2026-10-30 / **v0.8.14**：修复 App 侧栏子代理误取主会话统计，按官方 2.28.2 的消息区／输入框兄弟结构识别局部会话；未知身份保持为空，仅内联请求禁止自动选择最近会话。Node 346 项通过、1 项跳过；中英文侧栏、Full View、原有 Teamwork、子代理、生命周期及 IDE 浏览器回归通过。新场景为使用生产控件的合成 DOM 验证，不等于反馈者原始会话或各系统登录后的实机验收。

2026-10-30 / **v0.8.15**：超长会话可使用资源受控的后台任务补全，完成前保留上次完整数据；无法继续时显示原因。此路径需要可用的 `node:sqlite`（Node 22.13+ 或等效宿主），推荐 Node 24；不支持时维持原保护。Windows 的合成真实进程实验不等同于反馈者原始会话或 Linux/macOS 登录后的实机验收；子代理覆盖未完成时标记为部分。详见 [超长会话限制与验证](docs/LONG_CONVERSATIONS.md)。

2026-10-31 / **Issue #26 本地修复**：Antigravity IDE 2.6.0 的后台从 `language_server_* --subclient_type ide` 迁移到严格的 `agy --hub` 形式。进程发现现在同时支持两种形式，并限制在拥有当前 renderer 调试端口的 IDE 根进程的有界进程链内。renderer 的 CDP 挂载不再等待指标服务发现；指标服务暂不可用时，控件仍可挂载并返回离线状态。新增 Windows/POSIX、普通 `agy`、LSP、多实例、helper lineage 和挂载失败回归。当时的后台进程发现修复尚未覆盖 2.6.0 的 Webview 挂载；该问题在 v0.8.20 中处理。

## Antigravity 自带 IDE

2026-11-01 / **v0.8.17（Issue #27）**：Windows App 与 IDE 共用本机端口发现，排除 TUN 产生的伪监听行；备用查询兼容报告中的 `State: 0`，同时验证 PID、环回／通配地址、未连接远端及有效端口，拒绝 `Bound`、`Closed` 等状态。HTTP 日志与 renderer 端口只作为补查提示，不能代替进程归属证明；最新端口缺失时，不再被其他监听端口或复用的旧端口掩盖。正常路径保留 netstat，异常路径一次批量 PowerShell 查询，沿用超时、输出上限及客户端退避。本地合成回归与真实 Windows netstat／CIM 检查通过，已安装代码成功发现 App 接口并取得 `GetUserStatus` 响应；宿主停在登录引导页，未完成登录后控件验收。报告者的 TUN `State: 0` 原始环境仍需其复测。

2026-12-09 / **v0.9.25（Issue #37 第三方主题与扩展集成 API 及零 `!important` 样式变量覆盖）**：在 `compat/inline-widget.cjs` 公开冻结的 `window.antigrativeDashboard`（`version: 1`）与 `antigrative-dashboard:ready` 事件，不增加插件前端冗余选项，支持按 `speed` / `cache` / `context` / `quota` 四模块独立控制运行时显隐（不改写用户 `preferences.json`；隐藏 `quota` 时跳过悬停额度刷新；隐藏 `context` 时自动将页脚设置栏迁移至可见卡片底部；全隐藏时干净折叠宿主释放空间），并提供 `setTheme` / `resetTheme`、`getState`、`subscribe`；在 `compat/theme.cjs` 将嵌入模式自动派生的宿主主题变量从宿主内联 `style` 迁入 Shadow DOM 内部 `<style data-ag-pulse-theme-vars>` 并同步 `data-pulse-theme-rev` 至 `compat/usage-ui.cjs` 与 `compat/context-ui.cjs`，使第三方主题通过 `[data-ag-pulse-bar]` 即可无 `!important` 覆盖亮/暗 `--pulse-*` 变量并透传至弹窗，同时开放稳定 `::part()` 钩子与 `docs/INTEGRATION.md` 文档。已在 Windows 11 本机完成全量 Node（583 用例）、IDE（81 用例）、无头 Chromium 外部接口与主题/布局/用量回归及 `.zip`/`.vsix` 产物完整性校验。

2026-12-04 / **v0.9.24（Issue #33 Token 缓存平均/最新切换、上下文趋势图叠加缓存曲线与提问节点、按需全量缩放平移及弹窗销毁释放）**：在 `metrics.mjs` 与 `history.mjs` 记录并校验 `cache.latestHitRate`（子代理聚合任务保持聚合口径不混用），通过 `PreferencesStore` 新增 `cacheRateMode`（`avg` / `latest`）实现内嵌状态条与侧边栏跨窗口持久化同步；在 `composition.mjs` 叠加单次 `cacheHits` 与双指针 `USER_INPUT` `turns` 映射（兼容 `#36` 失败请求过滤）；常规快照与 `history-v1` 严格保持 64 点 / 64 KiB 上限不变，`MetricsStore` 与 `DiskStatistics` 通过有界 LRU（最多 4 会话、单会话上限 2048 点）仅在弹窗触发 `includeComposition: true` 时按需返回 `fullContextTrend`，并在弹窗关闭时自动销毁 `<dialog>`、SVG、全局事件监听与全量趋势引用；弹窗趋势图默认聚焦最近 64 次并支持 `全览` / `最近 64`、滚轮锚点缩放、拖拽/触控板平移与独立明细行。已在 Windows 11 本机完成 Node 单测、无头 Chromium 交互回归、Antigravity Desktop 2.38.0 实机更新及 `.zip`/`.vsix` 产物校验。

2026-12-04 / **v0.9.23（Issues #34 / #35 / #36 内嵌分段进度条、manifest 元数据与失败请求上下文回退修复）**：在 `compat/inline-widget.cjs` Shadow DOM 样式表补齐 `[hidden]{display:none!important}`，修复加载上下文构成后 `#context-fill` 占位把 `#context-segments` 挤出 `overflow: hidden` 轨道导致进度条仅剩空槽的问题（#34）；在 `plugin.json` 补充标准 `repository` 与 `homepage` 字段（保持内部 `name: "antigravity-pulse"` 向后兼容）并在中英文 README 明确全局同名插件冲突处理（#35）；修复长会话因额度耗尽失败或换号重开后末尾无 `usage` 的失败尝试用偏高宿主预估值覆盖最近已完成 API 实报用量导致占比异常飙升（如 117%）的问题，统一前台 `metrics.mjs` 与后台 `disk-statistics.mjs` 口径，并在 `composition.mjs` 的 `contextTrendMetrics()` 中过滤非运行态失败预估尖峰（#36）。已在 Windows 11 本机完成 Node、Python 生命周期、无头 Chromium 几何断言及 `.zip`/`.vsix` 产物完整性校验。

2026-12-02 / **v0.9.22（移除超长对话 8 MiB 前台采集硬上限 + 修复 v0.9.20 升级与后台 Worker 回归）**：取消当前活跃超长会话的 `8 MiB` 前台保留量/序列化硬拦截（`sidecars/panel/trajectory-json.mjs` 与 `sidecars/panel/trajectory-reader.mjs` 默认 `Infinity`，保留非活跃会话 `32 MiB` LRU 淘汰上限、大正文流式跳过、64 层深度与 16,384 字符单字段护栏），精简 `retryInfos[*].usage` 仅保留 3 个输出计数用于重试判定，并将大轨迹投影接口与流式后台读取的 socket 空闲超时放宽至 `60s`（墙钟 `120s`）。同时修复 `v0.9.15 → v0.9.20` 升级与超长会话后台回归：`disk-statistics.mjs` 与 `usage-disk-worker.mjs` 将高频 `Atomics.wait` 改为 `25ms` 时间片让出（Windows 16,000 步归约由 `15.0s` 降至 `0.94s`），`usage-index.mjs` 旧版 schema 改为事务内就地重建避免 Windows `EBUSY` 删文件失败，放宽后台 Worker 堆上限（`128 MB` / `160 MB`），`background-worker.mjs` 容忍流式拉取途中活跃会话新增步骤（`steps > expected`）并支持手动刷新 10s 后重试，`store.mjs` 的 `refreshIdentity()` 防止瞬态空 `{}` 响应误清已登录身份，并精简 `.github/workflows/release.yml` 发版流水线。已在 Windows 11 本机完成全量 Node、IDE、Python 生命周期、无头 Chromium UI、640 MiB/957M-token 压测及 `.zip`/`.vsix` 产物完整性校验。

2026-12-02 / **v0.9.21（Issue #32 上下文构成检查器与可自定义底栏 + API 实报上下文占比 + Issues #30/#31 IDE 2.9+ 与 Windows `.lnk` 修复）**：新增按需加载的上下文构成与占用趋势检查器（`compat/context-ui.cjs`、`sidecars/panel/composition.mjs`、`sidecars/panel/client.mjs`、`sidecars/panel/store.mjs`、`sidecars/panel/app.js`）：日常轮询零额外开销，点击上下文卡「查看构成 ›」或原生侧边栏展开入口时才懒拉取 `StreamAgentStateUpdates` 首帧（流式 `TrajectoryJson` 投影支持高达 `256 MiB` 线上传输帧、常驻内存 `<= 256 KiB`）与 `GetTokenBase` 明细，展示分类占比、可折叠 Skills/Rules 等逐项排行与零额外 RPC 的请求级占用趋势折线及压缩节点（持久化于 `history.mjs`），读取成功时同步将上下文卡 4px 进度条升级为分段色条，未返回时静默收束为单栏趋势视图；以卡片底栏原地变形设置条（`⚙`、`+0px`）取代旧版固定完整/极简切换，支持独立显隐速度/缓存芯片（`barHidden`，始终保留上下文圆环入口并自动迁移旧版 `stripMode: 'minimal'`）及主对话行内/底行位置切换（`barPlacement`，子代理/窄窗/IDE 自动安全回退行内）。上下文窗口占比分子改为优先取已完成请求的 API 实报 Prompt Token（`usage.inputTokens + cacheReadTokens + cacheWriteTokens`），请求中或字段缺失/为 0 时安全回退宿主 `estimatedTokensUsed` 并在悬停提示保留预估对照（`sidecars/panel/context.mjs`、`sidecars/panel/metrics.mjs`）。兼容独立 Antigravity IDE 2.9+ 的 `#t=<hex>` 引导片段（含拆分 CDP `frame.url` + `urlFragment`，`ide/webview-targets.mjs`、`compat/runtime-ui.mjs`），并修复 Windows `.lnk` 快捷方式拼接 `LocalBasePath` + `CommonPathSuffix`、`EnvironmentVariableDataBlock`（`0xA0000001`）及相对路径回退解析（`compat/launch-config.mjs`、`compat/launch_config.py`）。已在 Windows 11 本机 **Antigravity Desktop 2.37.0** 实机验收上下文构成读取、底栏定制与安装运行，并完成全量 Node、IDE、Python 生命周期、无头 Chromium UI 及 `.zip`/`.vsix` 产物完整性校验。

2026-11-30 / **v0.9.20（多账号用量严格隔离与历史回填归属改造 + Issue #29 周额度防抖与估算优化）**：改造 Token 用量统计的多账号隔离与历史回填归属策略：`sidecars/panel/usage.mjs` 的 `runSync()` / `ingestBackfill()` 不再把缺乏账号归属字段的本机历史对话归入首个登录的账号目录，统一回填至 `LOCAL_SCOPE`（仅计入「本机全部」），并配合 `liveAttributionGraceMs`（启动 15m / 热切号 30s）与 `isLiveActive()` 防止旧对话打开或回填竞态误归属；`sidecars/panel/usage-index.mjs`（schema v3）自动排除 `v0.9.16` 前跨多个登录账号桶重复写入的冲突 `request_id`（单账号统计与周额度窗口均自动净化，同时在「本机全部」去重保留一份，并在弹窗底部提示未归属历史条数）；大对话后台采集 `ingestDisk()` / `usage-disk-worker.mjs` 补齐跨账号过滤并通过 `_indexQueue` / `diskIndexPending` 消除 SQLite 并发锁冲突；`sidecars/panel/store.mjs` 拆分 5s 短 TTL 的 `refreshIdentity()` 解决 60s 额度缓存期热切号漏检；`compat/usage-ui.cjs`、`compat/inline-widget.cjs` 与 `compat/i18n.cjs` 默认范围改为「当前账号」并在账号切换时清空全部 `scopeCache`。同时修复 Issue #29 常规 0.5%–0.9% 上游截断抖动反复误触发 `midCycleReset` 导致周满额估算失真的问题：`sidecars/panel/quota-estimator.mjs` 将 `MID_CYCLE_BOUNCE_DELTA` 从 `0.005` 提高至 `0.03` 并增加 `pendingBounce` 双读数确认，启动时自动自愈 `v0.9.17–v0.9.19` 已被抖动污染的本地校准记录，在真实中途重置后的小样本阶段用二次平滑权重保护 `windowRate` 换算单价（保留 Issue #26 跨档切换响应），并将 `SAMPLE_MIN_STEP` / `slopeMinPairDu` 提升至 `0.005` / `0.01`。已在 Windows 本机完成全量 Node、IDE、Python 生命周期、真实 Chromium CDP 端到端测试及 `.zip`/`.vsix` 产物完整性校验。

2026-11-26 / **v0.9.19（Issues #26 / #28 周额度重置单价边界与 macOS IDE 2.8+ 进程识别修复）**：修复 Google 全局配额重置后周额度参考满额（`约 XXX 满额`）与本周期实测用量/已用比例冲突的问题（#26）：`sidecars/panel/usage.mjs` 的 `finalizeQuotaWindows()` 不再使用跨重置边界、且在「本机全部」视图下跨账号混算的 7 个自然日 `familyRate` 覆盖换算单价；`sidecars/panel/quota-estimator.mjs` 在常规周期按当前窗口自身 `observedCostUsd / observedTokens`、在周期内重置（`midCycleReset`）优先按锚点后 `effCost / effTokens` 将美元满额反推回 Token；`compat/usage-ui.cjs` 概览弹窗同步优先复用 `win.estimatedFullTokens` 并在 `weeklyQuotaSig` 补齐 `estimatedFullUsd` 与 `usedFraction`，保持状态条、侧栏与概览弹窗口径完全一致。同时修复 macOS 独立 Antigravity IDE 2.8.0+ 提示「当前调试端口不属于 Antigravity IDE」的问题（#28）：`ide/discovery.mjs` 新增未加引号空格路径解析（`commandExecutable()` / `isMacosIdeBundlePath()`），在可执行路径位严格匹配 `Antigravity IDE.app/Contents/MacOS/(Antigravity IDE|Electron)` 及包内带空格路径的 `agy --hub` / `language_server_macos_*`，同时继续排除 `Contents/Frameworks/... Helper`、桌面版 `Antigravity.app`、嵌套 `.app/` 伪造及参数注入；`compat/launch-config.mjs` 的 macOS IDE 启动器检测与 `is_running()` 同步兼容 `Contents/MacOS/Electron`。已在 Windows 本机完成 Node、IDE、Python 生命周期、真实浏览器 UI 校验及 `.zip`/`.vsix` 产物完整性检查；macOS 2.8.0 实机 GUI 验收仍待反馈确认。

2026-11-25 / **v0.9.18（Issue #25 Remote-SSH 探测热修）**：修复 `v0.9.17` 远端 SSH 探测在 Linux（含默认 `bash` / `zsh`）及独立 IDE Remote-SSH 2.35+ 场景下 `daemonFiles` 始终为空的问题（#25）：`buildRemoteProbeArgs()` / `probeRemoteSshHost()`（`sidecars/panel/ssh-remote.mjs`）去掉 `-n` 并改为 `ssh -T ... -- <destination> sh -s` 通过 `stdin` 喂入脚本（保留全部 `BatchMode=yes` 非交互认证限制并吞掉早期退出 `EPIPE`），使探测脚本不再出现在远端 `/proc/<pid>/cmdline` 与 `ps` 中，且兼容 `zsh`/`bash`/`fish`/`csh` 等默认登录 shell；`REMOTE_DISCOVERY_SCRIPT` 同步补充自排除、`/proc` 换行折叠与无通配符 `ls -1t` + `while IFS= read -r`（消除 `zsh` `NOMATCH` 与 `IFS` 分词差异，完整保留防 symlink、16 KiB、64 文件上限）；`parseRemoteSshDiscovery()` 改为整行锚定顺序匹配 `===AGP_PS===` → `===AGP_DAEMON===` → `===AGP_LOGS===` 与文件块标记。已在 Windows 本机完成全量 Node、IDE、Python 生命周期、真实 POSIX `sh` 执行测试及 `.zip`/`.vsix` 产物完整性校验。

2026-11-25 / **v0.9.17（Issue #23 SSH 远程增强与独立 IDE 启动自愈）**：新增零依赖回环 SOCKS5 客户端（`sidecars/panel/socks5.mjs`）与本机 `ssh -D` 隧道/远端非交互 `ssh -T -n -o BatchMode=yes` 发现模块（`sidecars/panel/ssh-remote.mjs`），使 Antigravity 桌面 App 的 `(SSH: <host>)` 窗口可通过内嵌状态条实时获取远端会话速率、缓存与上下文，并在 `sidecars/panel/main.mjs` 拆出隔离的 `remoteContexts`（禁用本地磁盘扫描、共享本机 `UsageLedger` 合并同账号用量、密码/2FA 主机退避静默降级）；独立 IDE 侧在 `ide/webview-targets.mjs` 放行经校验的 `vscode-remote+ssh-002dremote-002b...` authority 与官方远端 `.antigravity-ide-server/{bin/*,cli/servers/*/server}/extensions/agy/bridge.js` 路径，在 `ide/remote-client.mjs` / `ide/main.mjs` 读取远端多行 `daemon/{hub,ls}_*.json` 并对本地转发 `backendPort` 探测配对；同时在 `compat/launch-config.mjs` / `ide/launch-self-heal.mjs` / `ide/extension.cjs` 中增加 `DevToolsActivePort` 轻量回环 TCP 探活与跨平台 IDE 快捷方式/`.desktop`/macOS 启动器自愈（`antigrativeDashboard.ide.autoConfigureLaunch`：`prompt`/`auto`/`off` 及手动修复命令），解决 IDE 自动升级覆写快捷方式后残留死端口静默卡在 `reconnecting` 的问题。已在 Windows 本机通过全量 Node、IDE、Python 生命周期、解包 VSIX 导入与发版校验；真实远程 Linux SSH 主机实机 GUI 验收仍欢迎社区反馈确认。

2026-11-24 / **v0.9.16（Issues #19 / #20 / #21 + 2.34 Daemon/SSH Hub + CLI 全面升级）**：修复独立 Antigravity IDE VSIX 打包白名单（`ide/package.py`）遗漏 `compat/host-theme.mjs` 导致 IDE 后台采集进程启动即以 `ERR_MODULE_NOT_FOUND` 退出的问题（#19），同步在 `tools/publish-release.py` 增加 `compat/host-theme.mjs`、`compat/pricing.cjs` 与新 CLI 运行时文件产物门禁，并在 `tests/test_ide.py` 新增解包后全量相对 `import`/`require`/`new URL` 完整性扫描与 `node extension/ide/main.mjs` 实机 ESM 导入冒烟测试；新增内嵌状态条手动折叠至「极简模式」（`< ○ 47%`，支持状态条一键折叠与上下文卡底部切换并持久化，窄窗/子代理可平滑压缩至 `24px`，#20）；抽取桌面/IDE 共用的定价单源 `compat/pricing.cjs`，在 USD 成本空间直接估算额度周期满额（`observedCostUsd` / `estimatedFullUsd`，避免多模型混用导致估算偏移，#21）；新增 Antigravity 2.34.0+ 守护进程发现文件（`~/.gemini/antigravity/daemon/{ls,hub}_*.json`）与远程 SSH/WSL Hub 识别（远程环境不误写本地启动快捷方式，侧栏显示明确提示并保持完整统计可用）；全面升级 Antigravity CLI（`agy`）状态栏：新增优先级响应式排版（会话 Token、全版本缓存率、估算速率 `≈ t/s`、花费、`本轮/上轮` 小结，保留 Argon 周额度与英/简/繁三语）、单向哈希本地用量账本与 `#usage`（`#u`/`#用量`/`##`）零额度本机 `PreInvocation` hook、`manage.py usage-cli [--watch]`、Termux `android` 路径兼容、旧版 Windows 控制台自动 ASCII 符号回退、安全路径 `.cmd` 轻量启动器、异常输入 exit 0 降级、`--doctor` 自检与浏览器预览工具 `tools/preview-cli.mjs`。

2026-11-23 / **v0.9.15**：用量详情改为单色仪表（`compat/usage-ui.cjs`：冰山图按水线拆分新增与缓存读取、模型 × 时间打孔卡、明细表以缓存率和官网 API 标价换算金额取代缓存写入列，Orchestrator 并入基础模型）；表格数字 ≥ 1,000 时以 3 位有效数字加 K/M/B/T 显示、金额 ≥ $1,000 同理，悬停显示精确值；`compat/inline-widget.cjs` 冷启动未水合时收到瞬态离线显示「连接 Antigravity… / 读取额度…」；`sidecars/panel/usage.mjs` 对 `> 16` 个文件的前台汇总即使索引已存在也下放 disk worker（在 `maxWaitMs` 内等待结果、转交脏文件、过期重试 `2s`）；`sidecars/panel/usage-index.mjs` 新增 `idx_source_rows_acct_at` 并改用 `IN` 子查询，账号额度窗口查询不再全表扫描。本版运行文件（`compat`、`sidecars`、`assets`）与 Windows 11 / Antigravity Desktop 2.34.0 上的当前安装版逐字节一致。本机回归：Node 单元 524 项中 522 通过、1 项跳过、`ui-browser.test.mjs` 1 项失败（`Renderer command failed: -32000`，在未修改的 v0.9.14 标签上同样失败，属本机 Chromium 环境问题，非本版引入）；24 项 Playwright UI 检查（含新增 `check-usage-mono-ui.mjs`）、IDE 单元及 Python 生命周期测试全部通过。

2026-11-22 / **v0.9.14**：修复长对话或高负载下内嵌状态栏突然消失的问题（`compat/runtime-ui.mjs` 桥接层 15s 超时/队列满/绑定异常不再返回 `enabled: false`，`inflight >= 8` 即时回包；`compat/inline-widget.cjs` 收到瞬态离线时保留已有指标且不在卡片内弹重连提示；桌面端 CDP 心跳单次 5s 超时容错且无损重连不销毁活 DOM）；消除主线程 SQLite 5s 锁阻塞（主线程 `busy_timeout` 降至 `250ms`、`SQLITE_BUSY` 禁止误删健康索引、冷建下放后台 worker、`usage.snapshot()` 异常兜底）；恢复 `TrajectoryReader` 默认 `cacheBudgetBytes = budgetBytes`（`8 MiB`）并在 `trim()` 中优先淘汰已结束会话以保护运行中的长对话。已完成 Windows 11 实机验收及全量 Node / IDE 回归测试。

2026-11-21 / **v0.9.13**：新增三层混合额度满额估算器（`sidecars/panel/quota-estimator.mjs`）：周窗口冷启动门槛降至 `2%`（且新增请求 `>= 5`），支持中途重置后全量按新锚点隔离（含请求数锚点）、Theil-Sen 中位数斜率纠偏、跨周期经验贝叶斯收缩（`quota-calibration-v1.json` 原子持久化）以及“展示即时跟随 + 双段不重叠确认才快速更新先验”的官方调额变点检测；桌面端（`sidecars/panel/main.mjs`）与 IDE（`ide/main.mjs`）常规轮询统一设置 `maxWaitMs: 350` 前台上限，彻底消除首次冷建 `.usage-index-v1.sqlite` 阻塞上下文与 5h/周额度首包的问题；修复 Windows 中文用户名/中文重定向桌面/`Antigravity (代理).lnk` 等非 ASCII 路径在 CP936/GBK 代码页下 PowerShell stdin 乱码导致的快捷方式写入失败（#14）。已完成 Windows 11 本机实机测试、`.zip`/`.vsix` 产物完整性校验及 Node / IDE / Python 回归测试。

2026-11-21 / **v0.9.12**：彻底重构历史用量聚合为持久化增量 SQLite 索引（`.usage-index-v1.sqlite`，8 MiB 固定页缓存、未改动历史文件零重读、>1 MiB 遗留 JSON 流式原子入库、索引损坏自愈），为 `MetricsStore.sessions` 与 `TrajectoryReader` 非活跃缓存补齐 LRU 上限并新增 128 MiB 堆水位反压，同时移除 `sidecar.json` / `ide/extension.cjs` 中的 `--max-old-space-size=192` 硬崩溃上限（20 万条历史记录实测 V8 堆仅 8–11 MB）；用量统计看板（`compat/usage-ui.cjs`）默认按严格白名单合并同一模型的思考/努力档位（`XHigh` / `High` / `Medium` / `Low` / `Minimal` / `Thinking` / `Max` / `Tiered` / `-n`），保持底层账本不变且不误合并 `Orchestrator (...)`、`Mini` 等独立变体，并在多档位明细行悬停时展示档位占比分布（#13）；修复空闲额度组滑动 `resetAt` 反复击穿缓存与前端周期用量偶发回落导致的上下文卡高度弹变；Windows 启动入口发现兼容重定向桌面与开始菜单路径及 `OneDrive*\Desktop`（#9）。已完成 Windows 11 本机实机测试及全套 Node / Python / IDE 回归。

2026-11-21 / **v0.9.11**：适配 **Antigravity Desktop 2.34.0+**（`language_server.exe` 命令行已移除 `--csrf_token` 并启用 `principal="sidecar"` Scoped Token）：`AntigravityClient` 与 `IdeClient` 在命令行缺失 `--csrf_token` 时自动回退至宿主注入的 `ANTIGRAVITY_CSRF_TOKEN`（日志缺失时支持经 PID 归属校验的 loopback HTTP `ANTIGRAVITY_LS_ADDRESS`）；在已验证健康的端点上将单接口 HTTP `403` 识别为 `RPC_RESTRICTED` 不清空端点并补充三语受限提示；新增 `TranscriptReader.readMetrics()` 解析 2.34.0 `transcript.jsonl` 中的 `input_tokens` / `cache_read_tokens` / `output_tokens` 作为轨迹接口受限时的只读兜底；`quotaModelFamily` 与 `quotaGroupKind` 补充 `neon` 归属 `gemini` 额度组。已在 Windows 11 本机 **Antigravity Desktop 2.34.0** 实机验证上下文窗口、5h/周额度、实时 TPS 与缓存率全部恢复，并完成全套 Node / IDE / Python 单元测试。

2026-11-20 / **v0.9.10**：在上下文卡片（内嵌悬浮卡与原生侧边面板）及芯片/标签页提示中展示基于宿主真实遥测的对话压缩次数（`transcriptStats.compactionMarkers > 0` 时显示 `🗜`，支持英/简/繁三语），上下文占用环与进度条新增 `>= 75%` 警告色与 `>= 90%` 危险色，并修复 `localize()` 轮询覆盖动态芯片 `title` 的抖动问题（#4、#7）；Windows 快捷方式自动注入逻辑（`compat/launch-config.mjs` 与 `compat/launch_config.py`）同步兼容 `yuaotian/antigravity-proxy` 的 `AntigravityLauncher.exe` 桌面快捷方式并继续排除 IDE 快捷方式（#3、#6）。两项改动均已通过 Windows / Ubuntu / macOS 三平台完整 `Verify` CI（含 `tools/check-ide-ui.mjs` 与全部单元测试）。

2026-11-20 / **v0.9.9**：修复 Windows 空闲期每 15 秒触发 `powershell.exe Get-CimInstance` 超时并在中简界面重复暴露原始命令行的问题。`AntigravityClient` 与 `IdeClient` 在 15 秒租期到期后优先通过本机 PID 存活检测（`process.kill(pid, 0)`）与 loopback 端口探活直接续租，避免空闲重扫 PowerShell/WMI；进程发现命令超时与解析异常统一脱敏为可读错误，简中 `errorMessage()` 补齐白名单兜底，内嵌额度卡全局错误收敛至单一 `#quota-error` 提示不再于 5h 与周额度下重复展示。本地验证：Node 499/499（498 pass, 1 skip）、IDE 68/68、Edge CDP 端到端及 Windows 本机实机续租验证通过。

2026-11-19 / **v0.9.8**：彻底移除 Neon（氖龙）毛绒彩蛋代码、内嵌 WebP 资源与开关，确保默认下载与应用内更新保持纯净轻量，同时保留 v0.9.6 macOS 启动器与 v0.9.5 内存/历史补录优化；需要氖龙彩蛋的用户可继续使用专属 `v0.9.7` 彩蛋版。

2026-11-19 / **v0.9.7（Neon 彩蛋版）**：在 `compat/inline-widget.cjs` 新增 **Neon（氖龙）毛绒玩偶交互彩蛋**：切换到含 Neon 的模型时，通过独立 Shadow DOM 裁剪舞台在会话栏外框右上角弹出内联双帧毛绒 WebP（约 `10.8 KB`，零外链、零宿主样式侵入），支持定制 `✦ 氖龙` 微磨砂气泡、按住摸头揉捏与阻尼果冻回弹、单击切换「缩回偷看 / 坐出来」（`localStorage` 持久化）、近场歪头、打字节奏陪伴及深色霓虹紫轮廓光；碰撞避让仅针对真实浮动/固定控件（忽略滚动消息区内的普通链接与按钮），并在窄窗、子代理及用量弹窗打开时自动安全隐藏。

2026-11-19 / **v0.9.6**：完善 **macOS Antigravity Desktop 2.33.0+** 启动与恢复体验：`manage.py install` 与运行中 sidecar 自动创建并自愈用户自有启动器 `~/Applications/Antigravity (Dashboard).app`（保留 `/Applications/Antigravity.app` 原签名与公证、复制图标、设置 `LSUIElement`，且在旧进程未开调试端口时弹窗支持一键退出重开）；`manage.py launch` 新增运行中实例检测、`--restart` 优雅重开、优先通过 `/usr/bin/open -a` 启动、自动复用已保存的 `appResources`/`profile`，并提供已安装目录兜底命令 `compat/launch_config.py launch`。

2026-11-18 / **v0.9.5**：优化数百个历史会话环境下的内存与宿主负载：历史 Token 用量补录（`DesktopUsage` / `TrajectoryReader.readUsage`）改走仅元数据轻量通道（`GetCascadeTrajectoryGeneratorMetadata({ includeMessages: false })`），不再全量反序列化 `GetCascadeTrajectorySteps(verbosity: 3)` 或挤占前台 8 MiB 缓存（仅在缺失 `chatStartMetadata.createdAt` 时按 `[minStep..maxStep]` 懒读必要步骤），过滤未入列的孤儿 `brain/<id>` 目录并将已稳定（`>= 60s`）的 0 请求 `.db` 标为 `complete`，配合分片流控（`1500ms` 预算、单片最多 `8` 个、单条间隔 `80ms`、片间 `1200ms`）与同步期 `UsageLedger.summary()` 扫描节流；日常待机共享 `GetAllCascadeTrajectories` 摘要缓存并放宽稳态 TTL（`12s–15s`），健康 HTTP 200 连接续期免去 `15s` 全量进程/日志扫描，日志发现改用 `256 KiB` 尾部逆向分块（`readLogTail`），内置 SDK 提取改用 `2 MiB` 滑动窗口分块（`extractBundledSdkFromFile`），并为 App/IDE 采集器主进程配置 `--max-old-space-size=192`。本地验证：Node 494/495 通过（1 skip）、IDE 67/67 通过、Python 102/102 通过（1 skip）。

2026-11-18 / **v0.9.4（含 v0.9.2–v0.9.3）**：适配 **Antigravity Desktop 2.33.0+**。从 `2.33.0` 起，桌面宿主默认不再开启 `--remote-debugging-port`，未传该参数时会调用 `removeStaleActivePortFile` 删除 `DevToolsActivePort`。为在不修改 `resources/app.asar`、保留签名与跨更新稳定性的前提下恢复内嵌状态条：
- `manage.py install` 与运行中 sidecar 会自动为用户自有启动入口配置 `--remote-debugging-port=0 --remote-debugging-address=127.0.0.1`（Windows `.lnk` 快捷方式、Linux `~/.local/share/applications/antigravity.desktop`、macOS 用户自有轻量启动器 `~/Applications/Antigravity (Dashboard).app`，不触碰原版 `/Applications/Antigravity.app` 签名），并在宿主自动升级或插件在线更新后自动自愈；`manage.py uninstall` 与 `--panel-only` 仅撤回插件受管的启动参数、`.desktop` 覆盖文件或启动器 `.app`。
- 提供 `python[3] manage.py launch`（支持 `--exe` / `--workspace` / `--app-path` / `--restart`），自动复用已保存的 `appResources` 与 `profile`；macOS 上会检测是否已有未开调试端口的运行中实例（避免未先 `⌘Q` 导致无感失效），支持 `--restart` 优雅退出并重开，且优先使用 `/usr/bin/open -a` 通过 LaunchServices 启动。即使删除源码目录，也可运行 `~/.gemini/config/plugins/antigravity-pulse/compat/launch_config.py launch`。
- `manage.py status`、`integration-state.json` 与侧边面板同步报告 `hostVersion`、`hostRequiresDebugFlag`、`launchConfiguration` 及 `reason: "debug-port-disabled"` 诊断。已在 Windows 11 本机 **Antigravity Desktop 2.33.0** 实机验证挂载与连接；社区用户实测确认 macOS **2.33.0** 带参数启动后 `DevToolsActivePort` 连接与 `#ag-pulse-status-bar` 挂载正常（完整交互 GUI 验收仍待继续补充）。

2026-11-17 / **v0.9.1**：项目维护与 App 更新源迁移至 `ATtacK030130/antigrative-dashboard`（保留原有 IDE 扩展标识 `you-should-know-me.antigrative-dashboard-ide` 与本地数据目录）。新增像素猫 / 简约速度卡样式切换、额度消耗速率状态与重置前余量线性预测、当前额度周期实测用量参考、Token 用量「本机全部 / 当前账号」范围切换、以及跟随宿主 Appearance 字体的 `--pulse-font` / `--pulse-font-mono` 同步。已在 Windows 11 本机 **Antigravity Desktop 2.32.2** 通过宿主资源/SDK 检查与插件挂载（`v0.9.1`），并完成 Node 482/483（1 skip）、IDE 67/67、Python 95/95（1 skip）及 Edge CDP 端到端浏览器测试。

专用包为 `antigrative-dashboard-ide-0.9.23.vsix`，安装入口与桌面 App 独立。
Windows 11 / IDE 2.5.5（VS Code base 1.107.0）已用真实对话验证速率、缓存、上下文、重启历史恢复和窄宽布局。IDE 2.6.0 的控件挂载和真实对话数据已由用户验收；Linux/macOS 的登录后 IDE 界面仍待实机验证。
Linux/macOS 的 IDE 进程筛选、端口归属、安装打包和 Trusted Types 浏览器 fixture 纳入 CI；登录后的 IDE GUI 仍待实机验收。
当前仅支持默认用户 profile；私有 Preact/DOM 或 RPC 变化可能需要适配，不能保证未来 IDE 版本无需维护。
插件需通过 loopback renderer 端口挂载：完整退出后带 `--remote-debugging-port=0 --remote-debugging-address=127.0.0.1` 参数启动。普通启动不会自动打开此端口。
不修改应用归档或 CSP，扩展启动／停止后台，并按 profile 协调多窗口所有权。用户数据保存在 IDE 自己的 extension global storage，与桌面 App 的历史和语言设置独立。
完整安装、升级、数据清理与撤回流程见 [ide/README.md](ide/README.md)。

## 安装与自定义位置

Windows：`python manage.py install` / `./install.ps1`。
Linux/macOS：`python3 manage.py install` / `sh install.sh`。
启停、状态、卸载同样使用 `python3 manage.py <action>`，或 `sh uninstall.sh`。不要使用 sudo，否则会安装到错误用户目录。

默认查找 Windows 用户安装目录、macOS `/Applications/Antigravity.app` 与 `~/Applications/Antigravity.app`、Linux `/opt/Antigravity`、`/opt/antigravity`、`/usr/share/antigravity`，以及 PATH 中启动器所在目录。
自定义安装：`python3 manage.py install --app-path '/path/to/resources/app.asar'`；安装器记住资源位置供 SDK 发现。
`AG_PULSE_APP_ASAR` 可覆盖生命周期检测位置；`AG_PULSE_PROFILE` 可在安装时指定用户配置目录并保存。
如果宿主省略 SDK 解析与语言服务器路径，可用 `ANTIGRAVITY_AGENTAPI_EXE` 指定其已安装的语言服务器，或 `AG_PULSE_APP_RESOURCES` 指定资源目录。环境变量应传给启动 App 的环境。

语言服务日志：Windows/Linux 默认读取 `<profile>/logs/language_server.log`；macOS 优先读取 `~/Library/Logs/Antigravity/language_server.log`，缺失或不能匹配当前 PID 端口时回退到 profile 日志。`AG_PULSE_LOG` 可显式指定唯一日志位置。回退仍校验当前进程拥有该 HTTP 端口，不连接旧日志中的失效接口。

## 独立用户数据目录

| 内容 | Windows | Linux | macOS |
| --- | --- | --- | --- |
| App profile | `%APPDATA%/Antigravity` | `${XDG_CONFIG_HOME:-~/.config}/Antigravity` | `~/Library/Application Support/Antigravity` |
| 插件设置 | `%LOCALAPPDATA%/AntigravityPulse/settings.json` | `${XDG_DATA_HOME:-~/.local/share}/AntigravityPulse/settings.json` | `~/Library/Application Support/AntigravityPulse/settings.json` |
| 语言选择 | `%LOCALAPPDATA%/AntigravityPulse/preferences.json` | `${XDG_DATA_HOME:-~/.local/share}/AntigravityPulse/preferences.json` | `~/Library/Application Support/AntigravityPulse/preferences.json` |
| 备份 | `%LOCALAPPDATA%/AntigravityPulseBackups` | `${XDG_DATA_HOME:-~/.local/share}/AntigravityPulseBackups` | `~/Library/Application Support/AntigravityPulseBackups` |

三系统插件均在 `~/.gemini/config/plugins/antigravity-pulse`；历史均在 `~/.gemini/antigravity/sidecar_data/antigravity-pulse/panel/data/history-v1/<account-hash>/<conversation-id>.json`（宿主可覆盖 data 目录）。
更新、重装、卸载保留统计数据，不保留已卸载的运行代码。设置开关保留其他插件和自定义字段。

## 上下文数值的含义

分母取最近一次 chat model 的 `chatStartMetadata.contextWindowMetadata.maxContextTokens`（宿主真实上限，与自动压缩参考线一致）。分子优先取该请求已完成后的 API 实报 Prompt Token（`usage.inputTokens + cacheReadTokens + cacheWriteTokens`），仅在请求尚在进行中、未返回有效输入用量或遇到空/0 异常记录时，回退到宿主请求前本地预估 `estimatedTokensUsed`；存在宿主预估值时会在悬停提示（Tooltip）中保留对照。
这是最近单次请求的上下文窗口占用，非会话累计 Token，非实时流式计数。没有宿主容量就不显示百分比，不通过模型名称猜容量；新模型没有元数据就不沿用旧模型窗口。超过容量的值显示真实比例，进度环最大填满。压缩后允许下降。

## 更新与失败恢复

默认安装不修改 `resources/app.asar`，由用户插件中的运行时适配器通过宿主现有 loopback 调试通道挂载。每 3 秒重试端口变化、文档替换与窗口重启。只允许 loopback 主 frame，通过受限桥接传递白名单统计。后台凭据仅在内存使用，匹配当前 PID 所属 HTTP 端口。

三系统共用同一套合并布局和 V4 桥接协议。每个宿主后台具有独立实例标识与绑定；data 目录中的 `active-sidecar.json` 由新实例原子接管，文件变更通知使旧实例的同步所有权缓存失效，每 2 秒的异步检查作为兜底，确认接管后解绑退出。采集和分页热路径只读取内存布尔值，不反复读取所有权／设置文件；运行边界仍异步复核。启动接管用短期文件锁串行化，异常退出的锁可恢复；不终止无关 PID。退出时只清理自身脚本和绑定，提交前取消旧实例的排队统计写入；已经交给操作系统的原子提交无法撤回。首次从没有接管保护的旧版升级，仍应完全退出宿主并清理已确认的旧插件后台；之后新实例可自动退役旧实例。

内嵌悬浮卡通过浏览器原生 popover 顶层展示，避免输入区层叠上下文导致宿主按钮遮挡；不支持该 API 的旧宿主回退为普通固定定位。

强调色优先跟随宿主当前生效的 `--primary` / `--color-primary`；配置中的 `userSettings.customThemeSeedsDark.primary` 与 `customThemeSeedsLight.primary` 提供深浅主题回退。切换主题或强调色无需重启；上下文环、上下文与额度进度条共用主色，小字号强调文字另行保证可读对比度。后台只传递有效颜色与主题模式，不传递完整配置，也不修改宿主设置。缺失或非法颜色恢复默认配色。

背景与文字同样跟随实际生效的 `--background`、`--popover` / `--card`、`--foreground`；只保存背景 seed 时，从同色系派生卡片、菜单、控件和轨道。配置中仅白名单传递 `background`、`foregroundOverride` 色值作为回退。支持宿主的 color-mix、OKLCH 等有效不透明颜色；文字与背景过于接近时调整对比度，移除颜色后清理旧覆盖值。

v0.5.2 的发布检查在三系统分别运行 Node 数据/路径/后台接管测试、Python 生命周期测试，以及 Chromium 中的主题切换、汉化布局和跨端口语言持久化测试。浏览器使用示意宿主和示例数据；它们不能证明 Linux/macOS 的已登录 App 界面已经实机验收。Windows 本轮修复已在当前真实 App 中验证；Linux/macOS 完整 App GUI 仍待实机确认。

汉化兼容：优先用 `role="combobox"` / `role="textbox"` 与 `contenteditable="true"` 识别输入区，用模型选择器的稳定 `data-testid` 定位；沿 DOM 包含关系找输入区与工具栏的共同父容器，不依赖发送、录音或取消按钮的英文/中文文案。旧版缺少语义属性时保留原英文标识回退。隐藏或存在歧义的候选不随意挂载；宿主若同时改变这些结构或标识，仍可能需要适配。

子代理 / Agent Manager 安全布局（#5）：共同父容器还必须是输入区附近的水平 flex 操作行，应用标题栏、远离输入区的工具栏和不支持的布局不挂载。监控条使用可收缩的有限宽度，不修改宿主模型按钮的 flex 或最小宽度，也不提高条本身的层级。完整内容放不下先保留三个图标，连图标都放不下或与实际可点击控件相交才隐藏并关闭悬浮卡；滚动消息中被遮盖的按钮不算可见碰撞；窗口变宽、按钮移开后自动恢复。浏览器测试覆盖中英文、300–1100px 窗宽、绝对定位按钮、点击命中、重挂载与宿主样式保留。拒绝内嵌挂载时可使用原生侧面板（需要宿主 SDK 兼容）；不保证未知子代理布局中仍有内嵌条。

v0.6.1 子代理展示：在 `[data-testid="agent-input-box"]` 内定位唯一编辑器、发送按钮和静态子代理身份标签，校验其水平操作行与编辑器的邻近关系后挂载。标签文字允许汉化，右侧文件面板的 combobox 不作为子代理锚点。数据请求使用当前 `/c/<id>`，只接收该 ID 的统计；切换父/子会话立即清空旧值，晚到或 ID 不匹配的响应被拒绝。窄窗口先保留速度、缓存和上下文三个图标，仍可打开各自详情；语言可在上下文卡中切换，详情注明“当前子代理统计”和账号共享额度。尚不支持任意浮动子代理窗口或同一页面多个会话同时展示各自监控条。

`python[3] manage.py status` 显示运行模式与健康状态：`mounted`、`waiting-for-composer`、`reconnecting`；检查 `checkedAt` 是否新鲜，历史文件不能证明当前后台仍在运行。原生侧面板是 SDK 兼容时的回退。

未来关闭调试通道、改变 DOM、SDK 或 RPC 仍可能需要适配，不保证所有未来版本无故障。`--legacy-loader` 仅为 Windows 2.19.1 历史迁移，不用于 Linux/macOS。未知归档修改不会被覆盖。

只保存白名单统计、模型/状态，不保存正文、标题、邮箱、凭据、原始上下文或 token breakdown。账号未确认不加载其他账号数据，缺失旧元数据不能凭空重建。完整故障矩阵见 [ROBUSTNESS.md](docs/ROBUSTNESS.md)。

v0.6.3 密度过渡：共享 desktop renderer 使用 Chromium Web Animations API 的 transform/opacity 过渡，只在完整统计与图标模式切换时创建视觉副本。连续调整宽度只更新安全裁剪范围，不重建动画；三图标模式恢复完整统计保留 12px 余量，减少临界抖动。宿主控件仍保留原布局和点击响应。Windows 本地验收已通过；Windows/Linux/macOS 的浏览器 fixture 纳入发布 CI，登录后的 Linux/macOS 实机 GUI 验收仍单独处理。
