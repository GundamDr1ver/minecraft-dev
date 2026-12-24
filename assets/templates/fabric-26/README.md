# {{name}}

{{name}} — a Fabric mod for Minecraft {{mcVersion}} (26.3+ line), scaffolded by minecraft-dev.

## Build

```sh
# Windows
gradlew.bat build

# Linux / macOS
./gradlew build
```

The deployable jar is `build/libs/{{name}}-0.1.0.jar`.

## Install

Copy `build/libs/{{name}}-0.1.0.jar` into your Fabric server's `mods/` directory (or your client's) and restart.

## Notes

- 26.x uses the native fabric-loom plugin (no -remap), `implementation` dependencies and no separate mappings line (official names).
- Java 25 is required for Minecraft 26.3+.

## Layout

- `src/main/java/{{pkgPath}}/{{MainClass}}.java` — mod entry point (ModInitializer.onInitialize + ClientModInitializer.onInitializeClient)
- `src/main/resources/fabric.mod.json` — mod metadata (`id`, `entrypoints`, `depends`)
