# Minecraft Java 构建知识 · Fabric 26.3+ 版（minecraft-java-build）

> 本 fork **只支持 Fabric、Minecraft 26.3+**。本技能只覆盖 Java 25 / Gradle / Fabric Loom 的这条线；其他平台和旧版本不在支持范围内。平台细节加载 `minecraft-fabric-mod`。

## 0. 总原则

1. 先确认 **Minecraft 版本、Loom 世代、Gradle 版本、Java 版本** 四者配对，再改构建脚本。
2. 永远用项目自带的 Gradle wrapper（`gradlew` / `gradlew.bat`）；机器上的 `gradle` 版本不代表项目版本。
3. 目标 Java 编译级别用 `java.toolchain`（不是只在 `sourceCompatibility` 里写数字）；缺 JDK 由 foojay 自动 provision。
4. 最新线（26.5+）是**动态未验证**的；构建通过之前不得写成“已支持”。

## 1. 配对表（26.3 / 26.4 已真机构建验证）

| MC | 编译/运行 Java | Gradle wrapper | fabric-loom | fabric-loader | fabric-api |
|---|---|---|---|---|---|
| 26.3 | 25 | 9.5.1 | 1.17.21 | 0.19.5 | `0.161.0+26.3` |
| 26.4 | 25 | 9.8.0 | 1.19.7 | 0.20.1 | `0.169.2+26.4` |

- Minecraft 26.x（包括 26.3、26.4）要求 **Java 25**。
- 26.3 保持 Loom 1.17.x 是为了不强制用 Java 25 启动 Gradle JVM。
- **26.4 必须 Loom 1.19.7 + Gradle 9.8.0 + 用 Java 25 启动 Gradle**。Loom 1.17/1.18 在 26.4 setup 期报 `NumberFormatException: "3-mojang"`；Gradle 9.8 本身要求 JVM 25。可用 `JAVA_HOME` 或 `org.gradle.java.home` 指定。
- 26.5+：`mc_scaffold` 从 `meta.fabricmc.net` / Modrinth 解析 Loader 与 Fabric API，继承 26.4+ 的 Loom/Gradle 并标 **unverified**。需要新世代工具链时，显式传 `loomVersion` / `gradleVersion` / `loaderVersion` / `fabricApiVersion`，然后跑真实构建。不要从 26.3 的坐标“借”给 26.5。

## 2. Gradle wrapper

- 四件套缺一不可：`gradlew`、`gradlew.bat`、`gradle/wrapper/gradle-wrapper.jar`、`gradle/wrapper/gradle-wrapper.properties`。
- `gradle-wrapper.properties` 的 `distributionUrl` 决定 Gradle 版本（`gradle-9.5.1-bin.zip` / `gradle-9.8.0-bin.zip`）。
- 需要升级：`mc_scaffold` 重建项目或运行 `gradle wrapper --gradle-version X`；不要只改 `build.gradle` 的 plugin 版本。
- Windows 用 `gradlew.bat build`；带空格的路径正确加引号。

## 3. JDK / toolchain 策略

- 26.3+ 的模板用 Gradle `java { toolchain { languageVersion = JavaLanguageVersion.of(25) } }`，配合 settings.gradle 的 foojay 约定；缺 JDK 时首次构建自动下载。
- `JAVA_HOME` 只决定运行 Gradle 的 JVM，和 `java.toolchain` 的编译 JDK 是两件事。26.4 的 Gradle 必须是 Java 25；26.3 的 Gradle 可以较旧，但编译仍要 Java 25。
- 常见报错：`Unsupported class file major version` → Gradle/JDK 不配对；`Could not find Java 25` / `No matching toolchains` → foojay 未配置或网络失败；`invalid source release: 25` → 用了旧 JDK/旧编译配置。

## 4. 依赖仓库（Fabric 需要的最小集合）

| 用途 | URL |
|---|---|
| Fabric Maven（Loom / Loader） | `https://maven.fabricmc.net/` |
| 通用 | `mavenCentral()`、`gradlePluginPortal()` |
| Modrinth Maven（可选第三方模组） | `https://api.modrinth.com/maven`（`maven.modrinth:<slug>:<version>`） |

不要在 26.x build.gradle 里添加 Paper/NeoForge/Forge 仓库或 mappings 块。随包模板的 `settings.gradle` 已有 Fabric Maven；不要把 Maven Central 换成没有 Fabric 工件的镜像。

## 5. 常用任务

`mc_gradle` 跑任务（不要绕过它手拼 gradlew）；常用 task：

| 任务 | 用途 |
|---|---|
| `build` / `clean build` | 构建 jar；`build/libs/<name>-0.1.0.jar` |
| `runClient` / `runServer` | Loom 开发环境启动客户端/服务端 |
| `runData` | Fabric 数据生成（配置了 data generation 入口时） |
| `test` | 项目测试 |
| `tasks` | 列出可用任务 |
| `--offline` | 依赖已缓存时的离线构建 |
| `--stop` | 停掉 Gradle daemon |

## 6. 常见坑与排查

1. **把 1.x 的 `modImplementation`、`mappings`、`fabric-loom-remap` 抄进 26.x**：26.x 用 `net.fabricmc.fabric-loom` + 普通 `implementation`，没有 mappings 行。
2. **改错版本组合**：26.4 用 Loom 1.17 会在 setup 失败；26.3 不需要 Gradle 9.8/Java 25 的 daemon。按第 1 节整行配对。
3. **Gradle JVM 不是 Java 25**：26.4 的 Gradle 9.8 会直接拒绝；查 `JAVA_HOME`，必要时在 `gradle.properties` 里设 `org.gradle.java.home`。
4. **`fabric.mod.json` 中仍是 `${version}`**：确认 `processResources` 有 `expand "version": version`。
5. **缺少 `fabric-api` 依赖**：检查 `gradle.properties` 的 `fabric_api_version` 与 `build.gradle` 的 `implementation "net.fabricmc.fabric-api:fabric-api:…"`。
6. **Java 25 缺少工具链**：确认 settings.gradle 有 `org.gradle.toolchains.foojay-resolver-convention`，并检查 foojay 的网络连通性。
7. **网络报错**（`UnknownHostException` / `Could not resolve` / `Connection reset` / `Connection timed out`）：先 `mc_network` 诊断；镜像只能替换 Maven Central 与 Gradle 插件门户，不能替换 Fabric 官方仓库。诊断后用 `mc_gradle mirrors=true`，不要直接写死镜像地址。
8. **首次构建慢**：下载 Gradle 发行版 + JDK 25 + Minecraft/Fabric 依赖，数分钟到十几分钟正常；用 `mc_gradle` 的 timeout 参数，不要中途反复重启。
9. **daemon 内存**：`gradle.properties` 可设 `org.gradle.jvmargs=-Xmx2G`（模板为 `-Xmx1G`）。
10. **不要同时跑多个会写同一项目 build 的任务**；分段/并行任务要各自写清文件所有权（见 `minecraft-swarm`）。

## 7. 开工前核对

- 必问：MC 版本（**必须 >= 26.3**）、客户端/服务端/双端、是否需要运行验证；平台固定为 Fabric，不必再问。
- 用户说“你决定”：默认 **Fabric 26.4 + Java 25**（最新已钉选线）。
- 遇到矩阵外版本：先说明将通过动态元数据解析并标 unverified；构建成功前不能宣称已验证。
