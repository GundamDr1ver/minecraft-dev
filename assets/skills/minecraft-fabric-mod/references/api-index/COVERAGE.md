# fabric 索引覆盖表

> 由 `node scripts/fetch-mc-api-index.mjs --platform fabric --all` 生成；本 fork 只保留 `lib/versions.js` 中 Fabric 26.3+ 的钉选线。

| 线 | 状态 | 工件 |
|---|---|---|
| 26.3 | ok | `fabric-api:0.161.0+26.3` |
| 26.4 | ok | `fabric-api:0.169.2+26.4` |

26.5+ 是动态解析线，默认没有离线索引；用官方文档或 `mc_scaffold` 解析后确认的实际坐标。
