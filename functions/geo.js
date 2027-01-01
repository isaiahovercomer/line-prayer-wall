// Cloudflare Pages Function：回傳這次連線的大約位置（Cloudflare 從 IP 推算，城市等級）
// 給「登入紀錄」用；經緯度只留到小數一位（約 10 公里），不存 IP
export function onRequest({ request }) {
  const cf = request.cf || {};
  const r1 = v => (v == null || v === '' || isNaN(+v) ? null : Math.round(+v * 10) / 10);
  const body = { country: cf.country || '', region: cf.region || '', city: cf.city || '', lat: r1(cf.latitude), lon: r1(cf.longitude) };
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
