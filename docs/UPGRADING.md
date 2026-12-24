# 追新指南：26.4 及以后

这个 fork 只做 Fabric、Minecraft 26.3+。追新分两层：**已验证的钉选线**和**动态未验证线**。只有前者才能称为“支持”。

## 1. 当前矩阵

| 线 | 状态 | Java | Gradle | Loom | Loader | Fabric API |
|---|---|---|---|---|---|---|
| 26.3 | pinned / 已验证 | 25 | 9.5.1 | 1.17.21 | 0.19.5 | 0.161.0+26.3 |
| 26.4 | pinned / 已验证 | 25 | 9.8.0 | 1.19.7 | 0.20.1 | 0.169.2+26.4 |
| 26.5+ | dynamic / **unverified** | 25 | 9.8.0 默认（可覆盖） | 1.19.7 默认（可覆盖） | 从 meta.fabricmc.net 解析 | 从 Modrinth 解析 |

26.5+ 会走 `lib/dynamic-versions.js`：
- Loader：`https://meta.fabricmc.net/v2/versions/loader/<mc>`
- Fabric API：`https://api.modrinth.com/v2/project/fabric-api/version?game_versions=["<mc>"]`
- Loom/Gradle 默认取 26.4+ 世代（`loomVersionFor` / `gradleVersionFor`）；真实环境需要更新时用 `mc_scaffold` 的显式覆盖。

## 2. 发布新版本后的流程

1. **信息收集**：查 `meta.fabricmc.net`（是否有 Loader）、`maven.fabricmc.net`（Fabric API 的实际 Maven 版本）、Fabric 官方博客/仓库（Loom 与 Gradle 的最低要求、Java 要求是否变化）。
2. **先用动态路径试**：`mc_scaffold { platform: "fabric", minecraftVersion: "26.5", ... }`，看返回的 `resolution: dynamic`、`unverified: true` 与 `sources`。不要用 26.4 的坐标写死工程。
3. **真机构建**：在干净环境用 `mc_gradle { task: "build" }` 跑通。需要新 Loom/Gradle 时用覆盖参数再试：
   `loomVersion`, `gradleVersion`, `loaderVersion`, `fabricApiVersion`。
4. **真机/运行验证（可选但建议）**：`runClient` / `runServer` 的日志、客户端渲染或服务端启动是否正常。没做就写“未做运行验证”，不能写“支持”。
5. **钉选**：把成功的整套坐标加入 `lib/versions.js`：
   ```js
   { line: '26.5', javaVersion: 25, defaultMcVersion: '26.5', templateDir: 'fabric-26',
     coords: { gradleVersion: '…', loomVersion: '…', loaderVersion: '…', fabricApiVersion: '…' } }
   ```
   若新线需要不同的 Loom/Gradle 世代，更新 `lib/dynamic-versions.js` 的 `loomVersionFor` / `gradleVersionFor` 与测试。
6. **离线索引**：运行 `node scripts/fetch-mc-api-index.mjs --platform fabric --line 26.5` 抓取对应 Fabric API 版本，生成 `assets/skills/minecraft-fabric-mod/references/api-index/<line>.md`，并更新 `COVERAGE.md`（或 `npm run fetch-api-index -- --platform fabric --line 26.5`）。不能联网时在文档里明确没有离线索引，不要伪造签名。
7. **测试与文档**：更新 `test/versions.test.js`（钉选线、拒绝旧版本）、`test/scaffold.test.js`（新坐标）、`test/dynamic-versions.test.js`（最新世代）；更新 README 矩阵和本文件、`skills.js` 描述。
8. **发布**：`npm test` 全绿；把变更写清楚“验证了什么 / 没验证什么”。

## 3. 什么时候只算动态支持

- 如果只是 `mc_scaffold` 生成工程成功，但没跑过 `mc_gradle build`，只能在回复里写 **unverified**，不能说“已支持 26.5”。
- 如果构建通过但没做运行验证，写“构建通过，运行未验证”。
- 动态线的 `note` 与 `unverified` 会原样出现在 `mc_scaffold` 的返回和渲染文本里，不要隐藏。

## 4. 不要做的追新

- 不要改 `MINECRAFT_MIN_LINE` 来“支持旧版本”；本 fork 的边界是 26.3。
- 不要增加 Paper/Spigot/Forge/NeoForge 模板或技能来“兼容更多用户”。
- 不要把未经验证的新 Loom/Gradle 默认值写进 `PLATFORM_LINES`；先在动态路径覆盖并验证。
- 不要只更新 README 而不更新 `lib/versions.js` 和测试；版本矩阵只有一个可信来源。
- 不要用 26.3 的 `loom 1.17.21` + Gradle 9.5.1 直接套到 26.4+（26.4 的 setup 会失败）。
- DSH 版本升级时，重新检查 `agentPresets.remoteExportList` / `AgentTeamService.setEnabled` / `agent/created` 事件是否仍是本 fork 使用的形状（见 `test/preset-visibility.test.js` / `test/commander-team.test.js`）；升级后如果接口改名，只修适配层，不改变用户的可见预设数量。
