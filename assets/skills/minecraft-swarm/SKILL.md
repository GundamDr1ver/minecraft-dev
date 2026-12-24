# Fabric 分片开发 · mc_arbitrate

在 **Fabric 26.3+** 模组任务跨三个及以上模块（命令、事件、存储、GUI、网络…）且一次串行写完容易漂移时使用。单文件小修仍走普通路径：`mc_scaffold` → 写代码 → `mc_gradle build`。

`mc_arbitrate` 是确定性引擎：**任何 action 都不调用模型**。并行来自指挥官用 `subagent_mc_content` / `subagent` 委派分片——一个分片一个子代理，并让它们领取 Team 任务板上的对应任务。

## 协议：全部在 `<project>/.mcdev/` 下

```
.mcdev/
├─ contract/contract.json         冻结的符号表、线程模型、事件优先级、API allowlist 指纹
├─ contract/stubs/*.java          所有分片共同实现的接口/DTO 桩
├─ contract/api-allowlist.json    分片允许 import 的类（来自 26.3/26.4 离线索引）
├─ shards/<shard>/BRIEF.md        该分片的三段式任务书
├─ shards/<shard>/RegistrationManifest.json  分片对共享文件的需求声明
├─ shards/<shard>/audit-findings.json        最近一次审计结果
├─ reports/merge-report.md        merge 写入/跳过/拒绝的内容
└─ reports/run-status.json        进度、重试、orchestrator
```

分片 **绝不**编辑主入口、`fabric.mod.json`、`build.gradle(.kts)`、Gradle 配置或别的分片包；只在 `RegistrationManifest.json` 声明共享文件需求，让 merge 合并一次。

## 循环

1. `mc_arbitrate { action: "freeze", projectDir, platform: "fabric", minecraftVersion, packageName, modules: ["command","storage","gui"] }`。
2. `mc_arbitrate { action: "brief", projectDir }` —— 每个分片一份 BRIEF.md，共享相同的 Block1+Block2 前缀。
3. 指挥官建 Team 任务（`team_task_create`），用 `subagent_mc_content` 委派每个分片；prompt 里给 BRIEF.md 路径，**只允许**该分片的包与 write_scopes。子代理认领任务并返回代码 + `RegistrationManifest.json`。
4. `mc_arbitrate { action: "audit", projectDir }` —— `verdict: "reject"` 时只把 findings 交回该分片；重试最多 `maxAuditRetries`（默认 3）。
5. `mc_arbitrate { action: "merge", projectDir }` —— 合并依赖、`fabric.mod.json` 元数据与生命周期声明；所有权冲突会整体放弃、不写任何文件。
6. `mc_gradle { projectDir, task: "build" }`。
7. `mc_arbitrate { action: "route", projectDir, compileLog }` —— 把每条 `file:line: error:` 路由到拥有该文件的分片。只修被路由的分片，重建；最多 `maxCompileRounds` 轮。
8. `mc_arbitrate { action: "status", projectDir }` —— 看分片 brief/manifest/findings/重试与识别的 orchestrator。

## 硬规则

- **不要为让分片编译而改冻结契约**。契约错了走升级：`action: "escalate"`，修改契约后 `freeze` 加 `force: true`，只重跑受影响分片。
- `route` 里的 **`contractCollapse`**（同一缺失符号影响 ≥50% 分片）说明契约不完整，不是 N 个分片各自坏了。
- **`route` 替换而不累加**：每次调用会用你传入的日志重写 `compile-routes.json`；同一错误重复路由仍是 `count: 1`。`status` 里的数字是“当前路由的错误数”，不是累计路由次数。
- **`merge` 只计真实写入**：文件完全相同时计入 `unchanged`，第二次 merge 读到 `written: 0, unchanged: N` 是幂等，不是失败。
- **findings 是证据**：带 `file:line` 与触发文本。修根因，不要为过规则静默删掉处理器。
- API 签名只来自 `assets/skills/minecraft-fabric-mod/references/api-index/26.3.md` / `26.4.md` 或官方文档；26.5+ 必须先联网核对且标 unverified。
- 审计是正则级静态检查，不是证明代码正确；最后的裁判仍是编译器和真实构建/运行。审计抓到的典型问题包括异步 IO 写在事件里、该 cancel 的事件没 cancel、import 超出 allowlist、改到自己所有权外的文件、主类被分片改、重复注册、类名与文件名不符等等。

## 谁驱动分片

| driver | 何时 | 如何 |
|---|---|---|
| `host` | 默认 | 指挥官用 `subagent_mc_content` / `subagent_fork` 委派，并建 Team 任务 |
| `dsh-superagent` | 安装了 superagent 插件且 status 探测到 | 把 BRIEF.md 交给它的 executor；结果仍落到同一套 `.mcdev/` 布局 |
| `manual` | 小团队/调试 | 人按分片执行，status 读到同样的状态 |

`status` 会打印 `orchestrator=host` 或 `orchestrator=dsh-superagent`（只探测；本插件不依赖 superagent 包）。

## 先核对环境

环境是用户的，不可推断：与 `minecraft-intake` 同一批问清，且在写第一个文件之前问：

- **JDK 版本 / 几套**：26.3+ 目标 Java 25；26.4 的 Gradle 本身也要在 Java 25 上运行，26.3 的 Gradle 可以用较旧 JVM + toolchain 编译 25。
- **是否允许启动 runClient / runServer**：不启动就不承诺运行验证；只写“build 通过”。
- **能否下载依赖**：不能时要用已缓存/本地依赖；网络问题先用 `mc_network`。
- **是否需要模型/贴图**：是则请 `subagent_mc_modeler` 处理，不要把建模塞进编码分片。
- **已有工程/旧产物是否要复用**：避免覆盖用户未提交的工作。

未回答的项用 `minecraft-intake` 的默认值，并写进 `PLAN.md`/`.mcdev/` 报告，之后不重复问。

## 限制

- 插件不能按路径沙箱化子代理写入；隔离靠 manifest、write_scopes 与 `write-outside-scope` 审计。最终 diff 与构建由指挥官审核。
- Fabric 入口没有 `onDisable`：`onDisableStatements` 会以 `missing-anchor` 跳过；清理逻辑走事件/生命周期回调，不要硬塞。
- 专用 worker preset 不在本项目范围内；复用 `mc-content`（fs 工具）与 Team 任务。
