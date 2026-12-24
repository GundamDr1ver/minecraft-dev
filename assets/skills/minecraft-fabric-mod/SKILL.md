# Fabric 模组开发（26.3+ 唯一主线）

> 这个 fork **只做 Fabric、Minecraft 26.3 及以上**。Paper/Spigot/Forge/NeoForge 和 26.3 以下的 MC 版本不在支持范围内：遇到这类请求直接说明边界，不要继续生成工程。
>
> 构建、Java、Gradle 问题同时加载 `minecraft-java-build`。**API 签名先查随包离线索引**（`references/api-index/26.3.md`、`26.4.md`）；索引没有或不确定时查官方文档（fabricmc.net / docs.fabricmc.net / meta.fabricmc.net），不要凭记忆写签名。

## 1. 26.x Fabric 的关键事实

- **Minecraft 26.1 起不再混淆**：官方（Mojang）类名直接可用，26.x 没有 yarn 映射行；不要照抄 1.20/1.21 教程的 `loom.officialMojangMappings()`、`mappings`、`modImplementation`。
- 26.x 的 Loom 插件 id 是 `net.fabricmc.fabric-loom`，不是 `fabric-loom-remap`。
- 依赖配置用普通 `implementation`（不是 1.x 的 mod 依赖配置）；Minecraft 与 Fabric Loader 也一样。
- 26.x 的入口仍是 `ModInitializer`（双端）与 `ClientModInitializer`（仅客户端），元数据仍是 `fabric.mod.json`。
- 目标 Java 是 **25**。本模板用 `java.toolchain.languageVersion = JavaLanguageVersion.of(25)` + foojay 约定，让缺 JDK 的机器自动 provision；不要改回 `sourceCompatibility`/`targetCompatibility`。
- 仅客户端逻辑（`Screen`、`GuiGraphics`、渲染、按键）一旦进入 `onInitializeClient` 并引用客户端类，就必须拆到独立的 client 类/源集；否则专用服务端加载会 `ClassNotFound`。

## 2. 钉选矩阵（26.3 / 26.4，真机构建验证）

| MC | Java | Gradle wrapper | fabric-loom | fabric-loader | fabric-api |
|---|---|---|---|---|---|
| 26.3 | 25 | 9.5.1 | 1.17.21 | 0.19.5 | `0.161.0+26.3` |
| 26.4 | 25 | 9.8.0 | 1.19.7 | 0.20.1 | `0.169.2+26.4` |

- 26.3 保持 Loom 1.17.x 是为了不必强制用 Java 25 的 JVM 启动 Gradle（1.18+ 会要求 Gradle JVM 本身是 25）。
- 26.4 必须用 Loom 1.19.7（1.17/1.18 在 MC 26.4 setup 阶段报 `NumberFormatException: "3-mojang"`），代价是 Gradle 9.8.0 且 Gradle 本身也要在 Java 25 上跑。
- 26.5+（矩阵外）：`mc_scaffold` 会从 `meta.fabricmc.net` 取 Fabric Loader、从 Modrinth 取 Fabric API，继承 26.4+ 世代的 Loom/Gradle 默认值并标记 **unverified**。刚发布、需要新 Loom/Gradle 时，可用 `mc_scaffold` 的 `loomVersion` / `gradleVersion` / `loaderVersion` / `fabricApiVersion` 显式覆盖，然后真机构建确认。
- 不要手动把 26.3 的坐标借给 26.5 用；表外版本必须走动态解析或显式覆盖，并在回复里说明尚未钉选验证。

## 3. 工程骨架

`mc_scaffold` 生成：

```
build.gradle                 // net.fabricmc.fabric-loom，无 mappings 行，implementation 依赖
settings.gradle              // fabric maven + mavenCentral + foojay toolchain
gradle.properties            // minecraft_version / loader_version / loom_version / fabric_api_version
gradle/wrapper/…             // 完整 wrapper（gradlew + gradlew.bat + jar + properties）
src/main/java/<pkg>/<Main>.java
src/main/resources/fabric.mod.json
```

调用示例：

```text
mc_scaffold { platform: "fabric", targetDir: "/abs/my-mod", name: "my-mod",
              packageName: "com.example.mymod", minecraftVersion: "26.4" }
```

`platform` 只能是 `fabric`。先让工具生成，不要手写 wrapper 或从旧版本复制 build 文件。

## 4. fabric.mod.json 要点

必填：`schemaVersion: 1`、`id`（小写 kebab-case，与工程名一致）、`version`（模板用 `${version}`，build.gradle 的 `processResources` 会 expand）、`name`、`environment`（`*` / `client` / `server`）。

`entrypoints`：`main` 指向 `ModInitializer` 实现类；`client` 指向仅客户端的 `ClientModInitializer`。`depends` 至少写 `fabricloader`、`minecraft`、`java`，使用 Fabric API 时加 `fabric-api: "*"`。`minecraft` 模板写 `~26.4` 时只接受 26.4.x；要兼容更新的 26.x 需显式放宽区间并说明验证范围。

## 5. API 入口与常见任务

写代码前先按实际版本 grep `references/api-index/26.3.md` / `26.4.md`；索引没有的类或方法再查官方 Fabric 文档或反编译核对。旧时代的手写签名参考已删除，不要沿用 1.20/1.21 教程或那里的映射写法：

- **注册物品/方块**：Fabric API 的 `Registries` 体系；物品需要 `Registry.register(Registries.ITEM, …)` 并在 `Item.Properties` 设置 id（26.x 的类型/方法名以索引为准）。`fabric-item-group-api-v1` 控制创造栏。
- **命令**：`CommandRegistrationCallback.EVENT.register((dispatcher, registryAccess, environment) -> …)`，参数与返回类型以随包索引为准。
- **事件**：Fabric API 是 `Event<T>` 静态字段 + `.register(...)`，没有 Forge 的全局事件总线；使用哪个模块就依赖哪个 `fabric-*-api-v1`。
- **网络**：`fabric-networking-api-v1`（C2S/S2C payload）；**数据生成**：`fabric-data-generation-api-v1`；**客户端**：`ClientModInitializer` 与 `fabric-client-*` 模块。
- **Mixin**：配置 `mixins` 字段与 `*.mixins.json`；26.x 不再生成 refmap，具体注解签名先 grep 索引/查官方文档，调试时看 `run/logs/latest.log` 的 mixin 行并加 `-Dmixin.debug.verbose=true`。

## 6. 构建、运行与验证

```sh
./gradlew build          # 或 Windows: gradlew.bat build
./gradlew runClient      # 开发客户端（会下载/启动开发环境）
./gradlew runServer      # 专用服务端
./gradlew test           # 有测试时
```

- 首次构建会下载 Loom、MC、Fabric API、JDK 等，耗时数分钟；网络问题先用 `mc_network` 诊断，不要先猜配置错。
- 用 `mc_gradle` 而不是手拼命令，才能拿到退出码、超时与被截断的 head/tail 日志。
- 改动后至少 `build` 通过；要有 `runClient`/`runServer` 的真实日志才算运行验证。报告里分开写“编译/构建通过”“运行验证”“未验证”。

## 7. 高频坑

1. `mappings` / `modImplementation` / `fabric-loom-remap` 是 1.x 写法；26.x 使用原生 `net.fabricmc.fabric-loom` + `implementation` + 无 mappings 行。
2. Java 版本错误先看 `java` depends 与 `java.toolchain`；26.3+ 目标 25，缺 JDK 用 foojay。不要用 `options.release` 代替 toolchain。
3. `fabric.mod.json` 的 `version` 还是字面 `${version}` → 检查 `processResources` 的 `expand "version": version`。
4. `minecraft` 依赖写 `~26.3` 却想跑 26.4：这是不满足依赖，不是类路径损坏；按目标版本修改区间。
5. `ClassNotFoundException`/`NoClassDefFoundError` 的客户端类出现在 main 入口：拆分 client 源集或客户端入口。
6. `fabric-api` 版本与 MC 不匹配：用 `meta.fabricmc.net` 与 Modrinth 查对应版本；动态线必须标 unverified。
7. `loom 1.19.7` + Gradle 9.8.0 需要 Gradle 自己用 Java 25 运行（`JAVA_HOME` 或 `org.gradle.java.home`）；这不是 mod 的 toolchain 设置。
8. 不要用 26.4 的 Loom/Gradle 去修 26.3 工程；两条钉选线是独立坐标集。

## 8. 开工前核对（配合 minecraft-intake）

- 唯一平台：**Fabric**（不用问加载器）。
- 必问/确认：MC 版本（必须 ≥26.3）、客户端/服务端/双端、需要哪些 Fabric API 功能、是否要兼容 26.x 小版本区间、是否要运行验证。
- 用户说“你决定”：默认 **Fabric 26.4**（最新钉选线）+ Java 25，说明选择与验证范围。
