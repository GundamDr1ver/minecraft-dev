# minecraft-dev · mcdev fork

[上游仓库](https://github.com/sikadi233-hub/minecraft-dev) 的 **Fabric 专用、26.3+** 分支：在 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）里开发 Fabric 模组的指挥官插件。

- **唯一可见预设：`mcdev-指挥官`**。
- 只支持 **Fabric** 与 **Minecraft 26.3+**（当前钉选 26.3 / 26.4，26.5+ 走动态解析并标记 unverified）。
- 隐藏的常驻子预设：规划 / 骨架 / 内容 / 验证 / **Blockbench 低模师**，边界已注入，随时待命。
- 启动 `mcdev-指挥官` 的新 Session 会自动打开 **智能体团队协作（Agent Teams）**。
- 本地 **Blockbench MCP** 接入（`mcdev_bb`），模型任务可委派给 `subagent_mc_modeler`。

## 快速开始

前提：DeepSeek Harness `0.3.0-rc.5`（本包 `engines.dsh` 要求 `^0.3.0-rc.1`）。

```sh
# 在 DSH 中安装这个本地目录（或 GitHub 仓库地址）
dsh plugin --profile web add /absolute/path/to/minecraft-dev
# 安装后重启 DSH 服务，新建会话
```

然后在 preset 选择器里选 **mcdev-指挥官**。新会话自动开启 Team 模式，可以直接说：

> 在 ./my-mod 新建 Fabric 26.4 模组，包名 com.example.mymod。做一个会发光的水晶剑物品，带右键蓄力和 /crystal 命令。用团队分工，最后跑 build 并报告真实结果。

也可以直接让指挥官委派：

> 用 Blockbench 低模子代理给这把剑做一个 64×64 的像素风低模，先给预算，不要动我的当前工程。

## 支持的边界（不支持的东西会直接拒绝）

| 项目 | 支持范围 |
|---|---|
| 平台 | **Fabric**（不再支持 Paper / Spigot / Forge / NeoForge / 混合服务端） |
| Minecraft | **26.3+**（26.1、26.2 及更早全部不支持；不再生成 1.7.10 / 1.12.2 / 1.16.5 / 1.20 / 1.21 工程） |
| Java | 25（26.3+ Fabric 必需） |
| 已钉选验证线 | 26.3、26.4（真机 Gradle 构建记录见 `lib/versions.js` 注释） |
| 追新 | 26.5+ 动态解析 Fabric Loader/Fabric API，`unverified`；可显式覆盖 Loom/Gradle/Loader/Fabric API 后构建验证 |

`mc_scaffold` 的 `platform` 枚举只有 `fabric`，`minecraftVersion` 低于 26.3 会报错；`mc_arbitrate freeze` 与 `mc_network` 同样只接受 Fabric 26.3+ 的输入。

## 预设：1 个可见 + 7 个隐藏常驻

| 预设 id | 显示名 | 可见 | 用途 |
|---|---|---|---|
| `mcdev-commander` | **mcdev-指挥官** | 是 | 唯一面向用户的 Fabric 总指挥，保留 standard 全工具集，含 Team 协作指令 |
| `minecraft` | Minecraft 专家（旧） | 否 | 常驻备用专家（隐藏、边界已注入） |
| `minecraft-architect` | Minecraft 架构师（旧） | 否 | 常驻备用架构师（隐藏、边界已注入；保留 mc_codex） |
| `mc-plan` | 子代理 A · 规划 | 否 | 只读规划 + 写 `PLAN.md` |
| `mc-skeleton` | 子代理 B · 骨架 | 否 | 按 PLAN 搭 Fabric 骨架与测试桩 |
| `mc-content` | 子代理 C · 内容 | 否 | 在骨架内填功能源码 |
| `mc-verify` | 子代理 D · 验证 | 否 | `mc_gradle` 构建、修小错、出验证报告 |
| `mc-modeler` | Blockbench 低模师 | 否 | 本地 Blockbench MCP 建模、UV、导出验证 |

- **隐藏不等于注销**：四个角色与新模型师、旧预设都仍由 `agentPresets.register()` 常驻注册，所以 `subagent_mc_*` 的 `agentPreset` 绑定、直接按 id 选择和旧会话恢复都可用；只是 `agentPresets.list` 的 UI roster 被过滤掉。
- **边界注入**：每个隐藏预设的 persona 开头都带 `HIDDEN_BOUNDARY`（只做 Fabric 26.3+、只接受指挥官/显式调用、只改任务和 write_scopes 内的文件、不向用户提问、不撤销上级决策）；旧专家/架构师用 `LEGACY_HIDDEN_PERSONA` 替换旧的全时代 persona。
- **如何隐藏**：DSH 0.3 的预设定义没有 hidden 字段，`lib/preset-visibility.js` 在 `agentPresets.remoteExportList` 上做可逆包装只过滤 roster（`readDocument` / `resolve` / 绑定不受影响）；加载失败会 fail-open 显示原 roster，不会误藏全部预设。

### 启动指挥官自动打开 Team

`lib/commander-team.js` 在以下时机检查根 Session 并使用 Team 服务的 `setEnabled(agent, true)`：

- `agent/created`（新会话或恢复后）、`agent-preset/selected`（空白会话切换到指挥官）、`agent/status: running`（首次进入模型步骤前兜底），以及插件装载时已存在的 live commander 会话。

只有 Session 日志里**还没有任何 `team/mode` 事件**时才自动开启，因此：

- 新指挥官会话 → 自动打开 Team，任务板工具 `team_task_create` / `team_task_list` / `team_task_get` / `team_task_update` 出现；
- 用户之后在菜单里手动关闭 → 属于显式选择，不会再被强行打开；恢复旧会话也尊重已保存选择。
- 插件开关：`autoEnableCommanderTeam: false`（Config，默认 true）；需要宿主已挂载 `dsh-agent-team` + `dsh-tool-agent-team`（DSH 标准配置已带）。该插件通过 `ctx.inject(['agentTeams','agents'])` 等待服务，不抢占启动顺序。

## 检查器与普通工具

| 工具 | 用途 |
|---|---|
| `mc_scaffold` | 新建 Fabric 26.3+ 工程（唯一入口）。`platform: "fabric"`；26.3/26.4 用钉选坐标；26.5+ 动态解析并标 unverified。可选覆盖：`loomVersion` / `gradleVersion` / `loaderVersion` / `fabricApiVersion`。 |
| `mc_gradle` | 在工程目录跑 `gradlew` 任务，返回退出码、耗时、超时与截断日志。 |
| `mc_arbitrate` | 多分片开发：freeze 契约 / brief / audit / merge / route / status；`platform` 仅接受 Fabric。 |
| `mc_network` | DNS/TLS/仓库连通性诊断、生成项目级 Gradle 镜像脚本。 |
| `mc_codex` | 仅隐藏的 `minecraft-architect` 预设可用：调用本机 Codex CLI 做架构；普通用户会话看不到这个工具。 |

### 技能（按需加载）

- `minecraft-fabric-mod` — Fabric 26.3+ 主线，官方类名、Loom/Loader/Fabric API 钉选与 26.5+ 动态线。
- `minecraft-java-build` — Java 25、Gradle 9.5.1/9.8.0、Loom 1.17/1.19、foojay toolchain 与构建排错。
- `minecraft-intake` — 需求核对（不再问平台；版本只能 26.3+）。
- `minecraft-swarm` — `mc_arbitrate` 分片流程与 Team 任务板。
- `minecraft-blockbench-lowpoly` — Blockbench 本地 MCP 的低模方法、预算、UV/动画约束与导出验收。

离线 API 签名索引只保留 `assets/skills/minecraft-fabric-mod/references/api-index/26.3.md` 与 `26.4.md`。覆盖表见同目录 `COVERAGE.md`。

## Blockbench 本地 MCP 与低模子代理

`cordis.patch.yml` 挂载：

- `minecraft-blockbench-mcp`：`@deepseek-ai/dsh-mcp-client`，`serverName: mcdev_bb`，默认 `http://127.0.0.1:3000/bb-mcp`，streamable HTTP，`failOnStartupError: false`（Blockbench 没开也不会阻断开机），`toolLoading: on-demand`（先 `mcp__mcdev_bb__load_tools` 再加载工具）。
- `subagent-mc-modeler`：`subagent_mc_modeler` → 隐藏预设 `mc-modeler`，与 `mc-plan` / `mc-skeleton` / `mc-content` / `mc-verify` 并列。
- 如果用户 profile 里已经配置了叫 `blockbench` 的 MCP（例如 `dsh-mcp-manager`），它仍可同时使用：工具路径两种前缀（`mcp__mcdev_bb__*` 和 `mcp__blockbench__*`）都允许，模型师会先观察当前工具目录。
- 修改端口：改 `cordis.patch.yml` 里的 URL 后重载插件；Blockbench 端在 **Settings → General → MCP Server Port / Endpoint** 对齐。

如何开启 Blockbench 的本地 MCP（官方项目 <https://github.com/jasonjgardner/blockbench-mcp-plugin>）：

1. 打开桌面版 Blockbench → **File → Plugins → Load Plugin from URL** → 填 `https://jasonjgardner.github.io/blockbench-mcp-plugin/mcp.js`。
2. 确认 MCP Server 监听在 `127.0.0.1:3000/bb-mcp`（默认仅允许 loopback）。
3. 在 DSH 里确认 `mcp__mcdev_bb__*` 工具出现；首次用 `get_capabilities(include_tools=true)` 与 `get_project_info` 只读确认版本/项目，不要凭仓库版本猜测运行版本。
4. 没有打开的项目时可以在确认后新建；不要覆盖用户当前未保存工程。工具名以 `tools/list` 为准。

`minecraft-blockbench-lowpoly` 技能与 `mc-modeler` persona 共同规定：先算组件/面/材质/动画预算，按结构建模（旋转体块、连续表面），贴图控制在 16–64 px（按需要更大并记录），动画存共享变换，剔除必须证明安全，严格区分“编辑器预览”“导出结果”“客户端实测”。

## 追新：26.4 已经钉选，26.5+ 怎么支持

1. **现状**：`lib/versions.js` 钉选 26.3 / 26.4；`mc_scaffold` 传 26.5、26.6 等较新版本时会调用 `lib/dynamic-versions.js`，从 `meta.fabricmc.net` 取 Fabric Loader、从 Modrinth 取 Fabric API，继承 26.4+ 的 Loom/Gradle 默认值并标记 `unverified`（结果里有明确 `note`）。
2. **临时追新**：如果新版本需要更新的 Loom/Gradle，可在 `mc_scaffold` 传 `loomVersion` / `gradleVersion` / `loaderVersion` / `fabricApiVersion` 显式覆盖；返回里仍是 unverified，必须真跑 `mc_gradle build`。
3. **验证后钉选**：把实测成功的坐标加入 `lib/versions.js` 的 `fabric` 数组（一行即可），更新 `test/versions.test.js` / `test/scaffold.test.js` 与 README 矩阵，新增 `assets/skills/minecraft-fabric-mod/references/api-index/<line>.md`（`npm run fetch-mod-api-index` 按版本抓），`npm test` 全绿后再宣布“支持”。
4. **不要**把 26.3 的钉选值借给 26.4+；也不要把静态矩阵外的全新大版本当已验证。Loom/Gradle 的世代分界在 `lib/dynamic-versions.js` 的 `loomVersionFor` / `gradleVersionFor`，有新世代时只改这两处并加测试。
5. 详细检查表见 [docs/UPGRADING.md](docs/UPGRADING.md)。示例：26.4 已作为钉选行（`loader 0.20.1 / loom 1.19.7 / Gradle 9.8.0 / Fabric API 0.169.2+26.4`）；26.5 尚未验证时只能报 unverified。

## 安装 / 校验

- 开发：`npm test`（Node 原生测试，无运行时依赖）。
- 本 fork 针对 DSH `0.3.0-rc.5` 验证；`package.json` 的 `engines.dsh` 为 `^0.3.0-rc.1`。没有旧 0.1.5–0.2 的目录安装回退：preset 全部走 `agentPresets.register()`。
- 注意 DSH 的兼容性门禁：`evaluatePluginCompatibility` 会拒绝 peers 未覆盖当前 0.3 线的插件；改 peer/engines 范围后必须先在真实 profile 里启动验证。
- 安装本地目录：`dsh plugin --profile <profile> add /absolute/path/to/minecraft-dev`（或通过 DSH **Plugins** 的本地 bundle 安装），重启 DSH，新建会话选 `mcdev-指挥官`。
- 安装后验证：
  1. 预设选择器只多出 **mcdev-指挥官**，没有 `mc-*`、`minecraft`、`minecraft-architect`、`mc-modeler`；
  2. 新建一个 `mcdev-指挥官` 会话，模型与推理菜单里 Team 模式为开；`team_task_*` 工具可见；
  3. `subagent_mc_modeler` 工具出现在指挥官工具目录；Blockbench 没开时能正常开机会重试，打开后调用 `mcp__mcdev_bb__*` 可发现工具；
  4. 让指挥官创建 26.4 工程，`mc_scaffold` 成功，`mc_gradle build` 至少能到达依赖解析/构建。

## 已知限制

- 没有真正的文件沙箱来隔离子代理写入：靠 manifest、write_scopes、审计与最终 diff 审核；Team 协作仍要求指挥官收口。
- 26.5+ 动态线只验证了元数据解析和脚手架生成，不代表在游戏里可运行；必须由用户/后续构建验证。
- 上游旧平台代码（`lib/arbitration` 的辅助解析、Codex 架构工具）用于旧隐藏预设/内部兼容，但所有公开入口只接受 Fabric + 26.3+；不要再依赖旧平台文档。
- `docs/THIRD-PARTY.md` 保留上游已有的归属；本 fork 新增的 Blockbench 支持仅引用官方项目文档，没有复制其源码。

## 合规与免责声明 (Compliance & Disclaimer)

1. **开源协议与署名**：上游项目自 `v0.12.0` 起采用 **Apache License 2.0**（`v0.11.0` 及更早版本仍为 MIT）。本 fork 沿用 Apache License 2.0，完整保留 `LICENSE` 与 `NOTICE`，并在此说明相对于上游的修改（Fabric-only / 26.3+ 边界、单可见预设、Team 自动开启、Blockbench MCP 接入）。版权归属：Copyright 2026 **sikadi233**（https://github.com/sikadi233-hub/minecraft-dev）；fork 修改由 GundamDr1ver 维护。
2. **DSH 生态独立性**：本项目是为 DeepSeek Harness (DSH) 开发的第三方开源社区插件，通过标准接口接入 DSH，**并非 DeepSeek 官方出品**，不代表 DeepSeek 官方立场。
3. **Minecraft 品牌与 EULA**："Minecraft" 是 **Mojang Synergies AB** 的注册商标。本项目与 Mojang Studios 或 Microsoft 没有从属、赞助或批准关系。使用者应自行确保所生成代码与产物符合 [Minecraft 最终用户许可协议 (EULA)](https://www.minecraft.net/eula)。

[License](LICENSE) · [上游](https://github.com/sikadi233-hub/minecraft-dev) · [问题](https://github.com/GundamDr1ver/minecraft-dev/issues)
