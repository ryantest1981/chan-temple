/* 浏览器内不打包 Node 的 ws：直接使用全局 WebSocket（colyseus.js 内部已做 fallback） */
export default (globalThis.WebSocket || class { });
