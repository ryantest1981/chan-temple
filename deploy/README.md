# deploy/ 目录导航

| 文件 | 用途 |
| --- | --- |
| [DEPLOYMENT-PLAN.md](./DEPLOYMENT-PLAN.md) | 上线总方案：架构、分阶段、验收、回滚、风险 |
| [OPS-RUNBOOK.md](./OPS-RUNBOOK.md) | 移动端运维：排查、性能、扩容、告警 |
| [cloudflare/README.md](./cloudflare/README.md) | Durable Objects 设计、协议、迁移路径 |
| `frontend/` | Vercel/Netlify 配置、PWA manifest/SW、DO 传输 shim、图标 |
| `scripts/build-static.mjs` | 生成 `dist/`（含 runtime-config、vendor、SW 版本） |
| `scripts/gen-icons.mjs` | 重新生成 PWA 图标 |

## 最短路径

```bash
# 1. 本地构建
node deploy/scripts/build-static.mjs

# 2. 部署前端（示例）
vercel deploy --prod dist
# 或
netlify deploy --prod --dir dist

# 3. 部署 DO 后端（可选，阶段 B）
cd deploy/cloudflare
npx wrangler d1 execute chan_temple --file=./schema.sql --remote
npx wrangler deploy
```

> PRD v2.1 C1 已移除捐赠 / 支付入口与文案；构建不再接受 `PUBLIC_PAY_MODE` / `PUBLIC_DONATE`。  
> 现有 Node 网关仍可用：`PUBLIC_NET_MODE=colyseus`，把 `API_BASE/WS_BASE` 指向网关即可。
