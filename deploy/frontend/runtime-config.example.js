/* 运行时配置示例 —— 构建脚本会用环境变量生成 dist/runtime-config.js
 *
 * 本地开发：不需要此文件，网关 /runtime-config.js 返回同源默认值。
 * 生产部署：在 Vercel / Netlify 设置以下环境变量后执行 npm run build。
 *
 *   PUBLIC_API_BASE   https://api.example.com        HTTP 接口（Cloudflare Worker）
 *   PUBLIC_WS_BASE    wss://api.example.com          WebSocket（留空则与 API_BASE 相同）
 *   PUBLIC_ASSET_BASE ""                             静态资源前缀（子路径/CDN 时填写）
 *   PUBLIC_NET_MODE   do | colyseus                  后端协议：DO 原生 / 过渡期 Colyseus
 *   PUBLIC_ANALYTICS  1 | 0                          是否上报埋点
 *   BUILD_VERSION     2026.12.15                     构建版本（SW 缓存键）
 */
window.__CHAN_CONFIG__ = {
  API_BASE: 'https://api.example.com',
  WS_BASE: 'wss://api.example.com',
  ASSET_BASE: '',
  NET_MODE: 'do',
  ANALYTICS: true,
  BUILD_VERSION: '2026.12.15'
};
