import fs from 'fs';
import { geoEquirectangular, geoPath, geoIdentity } from 'd3-geo';
import { feature } from 'topojson-client';
const land110 = JSON.parse(fs.readFileSync('node_modules/world-atlas/land-110m.json'));
const land10 = JSON.parse(fs.readFileSync('node_modules/world-atlas/land-10m.json'));
const W = 720, H = 360;
const proj = geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]).precision(0.5);
const world = geoPath(proj).digits(1)(feature(land110, land110.objects.land));
// 台灣附近：經度 119–122.3、緯度 21.7–25.6
const f10 = feature(land10, land10.objects.land);
const bbox = [[119.0, 21.7], [122.3, 25.6]];
const TW = 300, k = TW / ((bbox[1][0] - bbox[0][0]) * Math.PI / 180), TH = Math.round(k * (bbox[1][1] - bbox[0][1]) * Math.PI / 180);
const tproj = geoEquirectangular().scale(k).translate([-k * bbox[0][0] * Math.PI / 180, k * bbox[1][1] * Math.PI / 180]).clipExtent([[0, 0], [TW, TH]]).precision(0.2);
const inBox = poly => poly[0].every(([x, y]) => x > bbox[0][0] - 0.3 && x < bbox[1][0] + 0.3 && y > bbox[0][1] - 0.3 && y < bbox[1][1] + 0.3);
const islands = f10.features[0].geometry.coordinates.filter(inBox);   // 只畫台灣、澎湖、金門、馬祖等島（不畫整塊大陸，避免填色出錯）
const tw = geoPath(tproj).digits(1)({ type: 'MultiPolygon', coordinates: islands });
const tp = tproj([bbox[0][0], bbox[1][1]]), tq = tproj([bbox[1][0], bbox[0][1]]);
const tcfg = { scale: tproj.scale(), translate: tproj.translate() };
const out = { world: { w: W, h: H, d: world }, taiwan: { w: TW, h: TH, bbox, d: tw, proj: tcfg } };
fs.writeFileSync('world.json', JSON.stringify(out));
console.log('world', world.length, 'taiwan', tw.length, tcfg, tp, tq);
