// Cloudflare Pages Function：Web Push 送出器（後端 Apps Script 每 15 分鐘呼叫一次）
// op=keys：產生一組 VAPID 金鑰給後端保存（只在第一次設定時用）
// op=send：用後端給的 VAPID 金鑰，把加密好的提醒送到各瀏覽器的推播服務（RFC 8291 aes128gcm＋RFC 8292 VAPID）
// 這裏不保存任何金鑰或訂閱資料
const ALLOW = [/\.googleapis\.com$/, /\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/, /\.mozaws\.net$/];
const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const concat = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let o = 0; a.forEach(x => { out.set(x, o); o += x.length; }); return out; };
async function hmac(key, data) { const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return new Uint8Array(await crypto.subtle.sign('HMAC', k, data)); }
async function hkdf(salt, ikm, info, len) { const prk = await hmac(salt, ikm); const t = await hmac(prk, concat(info, new Uint8Array([1]))); return t.slice(0, len); }
export async function encryptPayload(p256dhB64, authB64, payload) {
  const uaPub = unb64u(p256dhB64), authSecret = unb64u(authB64);
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(enc.encode('WebPush: info\0'), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const plain = concat(enc.encode(payload), new Uint8Array([2]));   // 最後一塊的分隔符號
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, plain));
  const rs = new Uint8Array([0, 0, 16, 0]);   // record size 4096
  return concat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}
async function vapidJwt(endpoint, vapid) {
  const aud = new URL(endpoint).origin;
  const header = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: vapid.subject || 'https://praywall.pages.dev' })));
  const key = await crypto.subtle.importKey('jwk', vapid.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(header + '.' + body));
  return header + '.' + body + '.' + b64u(sig);
}
async function sendOne(m, vapid) {
  let host; try { host = new URL(m.endpoint).hostname; } catch (e) { return { status: 400 }; }
  if (!ALLOW.some(r => r.test(host))) return { status: 403 };
  try {
    const body = await encryptPayload(m.p256dh, m.auth, String(m.payload || ''));
    const jwt = await vapidJwt(m.endpoint, vapid);
    const res = await fetch(m.endpoint, { method: 'POST', headers: { Authorization: `vapid t=${jwt}, k=${vapid.publicKey}`, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(m.ttl || 3600), Urgency: 'normal' }, body });
    return { status: res.status };
  } catch (e) { return { status: 500, error: String(e && e.message || e).slice(0, 120) }; }
}
export async function onRequestPost({ request }) {
  let req; try { req = await request.json(); } catch (e) { return json({ ok: false, error: 'bad json' }, 400); }
  if (req.op === 'keys') {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const publicKey = b64u(await crypto.subtle.exportKey('raw', kp.publicKey));
    const privateJwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
    return json({ ok: true, publicKey, privateJwk });
  }
  if (req.op === 'send') {
    const v = req.vapid || {}, list = Array.isArray(req.messages) ? req.messages.slice(0, 200) : [];
    if (!v.publicKey || !v.privateJwk) return json({ ok: false, error: 'no vapid' }, 400);
    const results = [];
    for (let i = 0; i < list.length; i += 10) results.push(...await Promise.all(list.slice(i, i + 10).map(m => sendOne(m, v))));
    return json({ ok: true, results });
  }
  return json({ ok: false, error: 'unknown op' }, 400);
}
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
