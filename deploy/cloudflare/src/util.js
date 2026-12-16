/* 通用工具：JSON / CORS / 校验 / 百分位 / WebCrypto 签名 */

export const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), {
  status,
  headers: Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  }, extra)
});

export function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allow = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const ok = allow.includes('*') || allow.includes(origin);
  const headers = {
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Access-Control-Max-Age': '86400'
  };
  if (ok) headers['Access-Control-Allow-Origin'] = allow.includes('*') ? '*' : origin;
  return headers;
}

export function handleOptions(request, env) {
  if (request.method !== 'OPTIONS') return null;
  return new Response(null, { status: 204, headers: corsHeaders(request, env) });
}

export async function readJson(request, limit = 16 * 1024) {
  const text = await request.text();
  if (text.length > limit) throw new Error('payload too large');
  return text ? JSON.parse(text) : {};
}

export function safeText(v, max) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001f<>"'`\\]/g, '').slice(0, max).trim();
}

export function num(v, min, max, dft) {
  const n = typeof v === 'number' ? v : parseFloat(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dft;
}

export function pickRoomHint(cf) {
  const c = (cf && cf.continent) || '';
  const map = { AS: 'apac', EU: 'eeur', NA: 'wnam', SA: 'sam', AF: 'afr', OC: 'oc', AN: 'sam' };
  return map[c] || 'apac';
}

export function percentile(arr, p) {
  if (!arr.length) return 0;
  const a = arr.slice().sort((x, y) => x - y);
  const idx = Math.min(a.length - 1, Math.max(0, Math.ceil((p / 100) * a.length) - 1));
  return a[idx];
}

export function clampInt(v, min, max, dft) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dft;
}

/* ---------------- Base64 ---------------- */
export function b64ToBytes(b64) {
  const bin = atob(String(b64).replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export function bytesToB64(bytes) {
  let s = '';
  const arr = new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
  return btoa(s);
}
export function pemToBuffer(pem, type = 'pkcs8') {
  const b64 = String(pem).replace(/-----BEGIN [^-]+-----/g, '').replace(/-----END [^-]+-----/g, '').replace(/\s+/g, '');
  return b64ToBytes(b64).buffer;
}

/* ---------------- RSA-SHA256 ---------------- */
export async function rsaSign(pem, data) {
  const key = await crypto.subtle.importKey(
    'pkcs8', pemToBuffer(pem), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(data));
  return bytesToB64(sig);
}

export async function rsaVerify(pem, data, signatureB64) {
  const key = await crypto.subtle.importKey(
    'spki', pemToBuffer(pem), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']
  );
  return crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5', key, b64ToBytes(signatureB64), new TextEncoder().encode(data)
  );
}

/* ---------------- AES-256-GCM（微信支付回调解密） ---------------- */
export async function aesGcmDecrypt(apiV3Key, nonce, ciphertextB64, aad) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(apiV3Key), 'AES-GCM', false, ['decrypt']
  );
  const plain = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: new TextEncoder().encode(nonce),
      additionalData: new TextEncoder().encode(aad || ''),
      tagLength: 128
    },
    key,
    b64ToBytes(ciphertextB64)
  );
  return new TextDecoder().decode(plain);
}

export function canonicalQuery(params) {
  return Object.keys(params)
    .filter((k) => k !== 'sign' && params[k] != null && params[k] !== '')
    .sort()
    .map((k) => k + '=' + params[k])
    .join('&');
}

export function randomId(prefix = '') {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return prefix + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqual(a, b) {
  const x = String(a), y = String(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}
