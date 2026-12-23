// Räknar fram rundor. Allt sker på telefonen, positionen skickas ingenstans.
const V = new URL(location).searchParams.get('v') || '';
const BASE = [1, 1, 1, 1.05, 1.05, 1.1, 1.1, 1.2, 1.35, 1.45, 1.5, 1.8, 2.4, 3.2, 5]; // samma ordning som CLS i build.py
const SOFT = 1, LIT = 2, WALK = 4, CROSS = 8, WATER = 16, LOUD = 32, NATUR = 64, STAD = 128, SKOG = 256, LED = 512, MINF = .45;
// Kartan saknar uppgift om belysning på det mesta i tätort, så asfalterade vägar där räknas som upplysta
const ljus = f => f & LIT || (f & STAD && !(f & SOFT));
let PLATS = null, index, loaded = new Set(), rows = [], G = null, C = null, routes = [], KX, KY = 111335;

async function load(lon, lat, km, min = 0) {
  if (PLATS && D2(PLATS, [lon, lat]) > 45) { rows = []; loaded.clear(); G = null } PLATS = [lon, lat]; // ny del av landet, börja om
  if (!index) { const a = await fetch('d/index.json?v=' + V); if (!a.ok) throw 'Kunde inte hämta kartan'; index = new Set(await a.json()) }
  const r = Math.max(1 + km * .32, min), dy = r / 110.6, dx = r / (111.3 * Math.cos(lat * Math.PI / 180)), want = [];
  for (let y = Math.floor((lat - dy) / .05); y <= Math.floor((lat + dy) / .05); y++)
    for (let x = Math.floor((lon - dx) / .1); x <= Math.floor((lon + dx) / .1); x++) { const k = y + '_' + x; if (index.has(k) && !loaded.has(k)) want.push(k) }
  if (!index.has(Math.floor(lat / .05) + '_' + Math.floor(lon / .1))) throw 'Kartan finns inte här än';
  if (!want.length && G) return;
  const got = await Promise.all(want.map(async k => { const a = await fetch(`d/${k}.json?v=${V}`); if (!a.ok) throw 'Kunde inte hämta kartan'; return [k, await a.json()] }));
  for (const [k, a] of got) { loaded.add(k); for (const w of a) rows.push(w) }
  build(lat);
}
function build(lat) {
  varvC.clear();
  KX = 111585 * Math.cos(lat * Math.PI / 180);
  const id = new Map(), X = [], Y = [], A = [], B = [], L = [], K = [], F = [];
  const node = (x, y) => { const k = x * 1e8 + y; let i = id.get(k); if (i === undefined) { i = X.length; id.set(k, i); X.push(x / 1e6 * KX); Y.push(y / 1e6 * KY) } return i };
  for (const w of rows) { let x = w[2], y = w[3], a = node(x, y); for (let i = 4; i < w.length; i += 2) { x += w[i]; y += w[i + 1]; const b = node(x, y); if (a !== b) { A.push(a); B.push(b); L.push(Math.hypot(X[a] - X[b], Y[a] - Y[b])); K.push(w[0]); F.push(w[1]) } a = b } }
  const n = X.length, m = A.length, off = new Int32Array(n + 1), adj = new Int32Array(2 * m);
  for (let i = 0; i < m; i++) { off[A[i] + 1]++; off[B[i] + 1]++ } for (let i = 0; i < n; i++) off[i + 1] += off[i];
  const p = off.slice(); for (let i = 0; i < m; i++) { adj[p[A[i]]++] = i; adj[p[B[i]]++] = i }
  // sammanhängande vägnät. Öar med minst 300 punkter räknas som egna områden man kan springa i.
  const comp = new Int32Array(n).fill(-1), stor = [];
  for (let s = 0, c = 0; s < n; s++) if (comp[s] < 0) { const st = [s]; comp[s] = c; let k = 0; while (st.length) { const u = st.pop(); k++; for (let j = off[u]; j < off[u + 1]; j++) { const e = adj[j], v = A[e] === u ? B[e] : A[e]; if (comp[v] < 0) { comp[v] = c; st.push(v) } } } stor[c] = k; c++ }
  const grid = new Map(); for (let i = 0; i < n; i++) if (stor[comp[i]] >= 300) { const k = Math.floor(X[i] / 200) * 1e6 + Math.floor(Y[i] / 200); const g = grid.get(k); g ? g.push(i) : grid.set(k, [i]) }
  G = { id, X, Y, A, B, L, K, F, off, adj, n, m, grid, comp, D: new Float64Array(n), P: new Int32Array(n), done: new Uint8Array(n) };
}
let ONET = -1; // vägnätet där starten ligger, alla punkter hålls inom det
const snapStart = (x, y) => { ONET = -1; const n = snap(x, y); if (n >= 0) ONET = G.comp[n]; return n };
function snap(x, y) {
  const cx = Math.floor(x / 200), cy = Math.floor(y / 200); let b = -1, d = 1e18;
  for (let r = 0; r < 40; r++) { for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; for (const q of G.grid.get((cx + i) * 1e6 + cy + j) || []) { if (ONET >= 0 && G.comp[q] !== ONET) continue; const e = (G.X[q] - x) ** 2 + (G.Y[q] - y) ** 2; if (e < d) { d = e; b = q } } } if (b >= 0 && Math.sqrt(d) < r * 200) break }
  return b;
}
const ekey = e => { const a = G.A[e], b = G.B[e]; const f = i => Math.round(G.X[i] / KX * 1e5) + ',' + Math.round(G.Y[i] / KY * 1e5); const p = f(a), q = f(b); return p < q ? p + ' ' + q : q + ' ' + p };
// extra: 'grus' eller 'natur' ger förslag med annan karaktär än grundvalet
const hart = o => o.feel === 'upplyst' || o.feel === 'asfalt';
function costs(o, extra) {
  const run = new Set(o.run || []); C = new Float64Array(G.m); G.old = new Uint8Array(G.m);
  for (let e = 0; e < G.m; e++) {
    const k = G.K[e], f = G.F[e]; let c = BASE[k];
    if (k >= 11 && k <= 13 && f & WALK) c *= .75;
    if (f & CROSS) c *= o.pass === 'lugnt' ? 1.3 : 2.5;
    if (o.pass === 'intervaller' && k === 1) c *= 1.3;
    if (o.pass !== 'lugnt' && k === 14) c *= 3;
    if (o.pass === 'snabbt' && f & SOFT) c *= 1.25;
    if (o.feel === 'vatten' && !(f & WATER)) c *= 1.9;
    if (o.feel === 'tyst') c *= f & LOUD ? 2 : 1;
    if (o.feel === 'upplyst' && !ljus(f)) c *= 2;
    if (o.feel === 'grus' && !(f & SOFT)) c *= 1.9;
    if (o.feel === 'land') c *= (f & NATUR ? 1 : 1.7) * (f & STAD ? 1.5 : 1);
    if (o.feel === 'skog') c *= (f & SKOG ? 1 : 1.9) * (f & STAD ? 1.3 : 1);
    if (o.feel === 'led' && !(f & LED)) c *= 2.2;
    if (o.feel === 'asfalt' && f & SOFT) c *= 2.2;
    if (!hart(o)) c *= (f & STAD ? 1.3 : 1) * (f & SOFT ? 1 : 1.15);
    if (extra === 'grus' && !(f & SOFT)) c *= 1.7;
    if (extra === 'natur') c *= (f & NATUR ? 1 : 1.5) * (f & STAD ? 1.5 : 1);
    if (run.size) { const old = run.has(ekey(e)); G.old[e] = old ? 1 : 0; if (o.streets === 'nya' ? old : !old) c *= 1.7 }
    C[e] = G.L[e] * c;
  }
}
function path(s, t, used) {
  const { X, Y, A, B, off, adj, D, P, done } = G; D.fill(1e18); P.fill(-1); done.fill(0);
  const hn = [s], hk = [0], h = u => 1.3 * Math.hypot(X[u] - X[t], Y[u] - Y[t]); D[s] = 0;
  const push = (n, k) => { let i = hn.length; hn.push(n); hk.push(k); while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hn[i] = hn[p]; hk[i] = hk[p]; i = p } hn[i] = n; hk[i] = k };
  const pop = () => { const r = hn[0], n = hn.pop(), k = hk.pop(), l = hn.length; if (l) { let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= l) break; if (c + 1 < l && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hn[i] = hn[c]; hk[i] = hk[c]; i = c } hn[i] = n; hk[i] = k } return r };
  while (hn.length) { const u = pop(); if (done[u]) continue; done[u] = 1; if (u === t) break; for (let j = off[u]; j < off[u + 1]; j++) { const e = adj[j], v = A[e] === u ? B[e] : A[e]; if (done[v]) continue; const nd = D[u] + C[e] * (used.has(e) ? 5 : 1); if (nd < D[v]) { D[v] = nd; P[v] = e; push(v, nd + h(v)) } } }
  if (s !== t && P[t] < 0) return null; const r = []; let u = t; while (u !== s) { const e = P[u]; r.push(e); u = A[e] === u ? B[e] : A[e] } return r.reverse();
}
// Tar bort återvändsgränder och små extra slingor (under 8 % av rundan)
function clean(es, s) {
  const total = es.reduce((a, e) => a + G.L[e], 0), max = Math.min(1200, total * .08); let ns = [s], ds = [0], out = [], last = new Map([[s, 0]]);
  for (const e of es) {
    const u = ns[ns.length - 1], v = G.A[e] === u ? G.B[e] : G.A[e], d = ds[ds.length - 1] + G.L[e]; const at = last.get(v);
    if (at !== undefined && (d - ds[at] < max || out[out.length - 1] === e)) { for (let i = at + 1; i < ns.length; i++) if (last.get(ns[i]) === i) last.delete(ns[i]); ns.length = at + 1; ds.length = at + 1; out.length = at; continue }
    out.push(e); ns.push(v); ds.push(d); if (at === undefined || v !== s) last.set(v, ns.length - 1);
  }
  return { es: out, ns, len: ds[ds.length - 1] };
}
function through(wp, lim) { const used = new Set(); let es = []; for (let i = 1; i < wp.length; i++) { const p = path(wp[i - 1], wp[i], used); if (!p) return null; for (const e of p) used.add(e); es = es.concat(p) } const R = clean(es, wp[0], lim); return R.es.length ? Object.assign(R, { wp }) : null }
// lang = 1 ger en rund slinga, högre ger en utdragen som når längre ut
function loop(s, km, th, ph, lang = 1) {
  const T = km * 1000, bred = lang > 1 ? .62 : 1; let r = T / (2 * Math.PI * 1.25), best = null;
  for (let i = 0; i < 7; i++) {
    const wp = [s];
    for (const f of [.27 + ph, .5, .73 - ph]) { const a = f * 2 * Math.PI, u = r * lang * (1 - Math.cos(a)), v = r * bred * Math.sin(a), n = snap(G.X[s] + u * Math.cos(th) - v * Math.sin(th), G.Y[s] + u * Math.sin(th) + v * Math.cos(th)); if (n >= 0 && n !== wp[wp.length - 1]) wp.push(n) } wp.push(s);
    const R = through(wp); if (!R) break; R.off = Math.abs(R.len - T) / T; if (!best || R.off < best.off) best = R; if (R.off < .025) break; r *= Math.min(1.7, Math.max(.6, T / R.len));
  }
  return best;
}
function judge(R, o) {
  const { X, Y, L, K, F } = G, seen = new Set(); let w = 0, lit = 0, soft = 0, big = 0, loud = 0, rep = 0, cross = 0, st = 0, old = 0, nat = 0, stad = 0, skog = 0, led = 0;
  for (const e of R.es) { const f = F[e], l = L[e]; if (seen.has(e)) rep += l; seen.add(e); if (f & WATER) w += l; if (ljus(f)) lit += l; if (f & SOFT) soft += l; if (f & LOUD) loud += l; if (f & CROSS) cross++; if (f & NATUR) nat += l; if (f & STAD) stad += l; if (f & SKOG) skog += l; if (f & LED) led += l; if (K[e] >= 11 && K[e] <= 13 && !(f & WALK)) big += l; if (K[e] === 14) st += l; if (G.old[e]) old += l }
  const S = []; let d = 0; for (let i = 1; i < R.ns.length; i++) { const a = R.ns[i - 1], b = R.ns[i], l = Math.hypot(X[a] - X[b], Y[a] - Y[b]), n = Math.max(1, Math.ceil(l / 25)); for (let j = 0; j < n; j++) S.push([X[a] + (X[b] - X[a]) * j / n, Y[a] + (Y[b] - Y[a]) * j / n, d + l * j / n]); d += l }
  const g = new Map(), k = (x, y) => Math.floor(x / 30) * 1e6 + Math.floor(y / 30); for (const p of S) { const q = k(p[0], p[1]); g.has(q) ? g.get(q).push(p) : g.set(q, [p]) }
  let par = 0; for (const p of S) { let hit = 0; for (let i = -1; i < 2 && !hit; i++) for (let j = -1; j < 2 && !hit; j++) for (const q of g.get(k(p[0] + i * 30, p[1] + j * 30)) || []) { const a = Math.abs(q[2] - p[2]); if (a > 200 && d - a > 200 && Math.hypot(q[0] - p[0], q[1] - p[1]) < 30) { hit = 1; break } } par += hit }
  let turns = 0; for (let i = 2; i < S.length - 2; i += 2) { const a = Math.atan2(S[i][1] - S[i - 2][1], S[i][0] - S[i - 2][0]), b = Math.atan2(S[i + 2][1] - S[i][1], S[i + 2][0] - S[i][0]); let t = Math.abs(a - b); if (t > Math.PI) t = 2 * Math.PI - t; if (t > 1) turns++ }
  const T = R.len, km = T / 1000; Object.assign(R, { seen, water: w / T, lit: lit / T, soft: soft / T, quiet: 1 - loud / T, fresh: 1 - old / T, natur: nat / T, stad: stad / T, skog: skog / T, led: led / T, par: par / S.length });
  const want = { vatten: R.water, tyst: R.quiet, upplyst: R.lit, grus: R.soft, land: R.natur * .6 + (1 - R.stad) * .4, skog: R.skog, led: R.led, asfalt: 1 - R.soft }[o.feel] || 0;
  R.score = R.off * 9 + R.par * 5 + big / T * 3 - want * 2.2 + (turns / km) * (o.pass === 'lugnt' ? .05 : .14) + (cross / km) * (o.pass === 'lugnt' ? 0 : .06) + st / 300 - (o.streets === 'nya' ? R.fresh : 1 - R.fresh) * .8;
  if (!hart(o)) R.score += R.stad * .9 - R.natur * .5 - R.soft * .7;
  return R;
}
const ll = i => [+(G.X[i] / KX).toFixed(6), +(G.Y[i] / KY).toFixed(6)];
// Underlaget i ordning längs rundan: [km, 1 för grus och stig]
const ytor = es => { const o = []; for (const e of es) { const m = G.F[e] & SOFT ? 1 : 0, l = G.L[e] / 1000, p = o[o.length - 1]; if (p && p[1] === m) p[0] += l; else o.push([l, m]) } return o.map(([l, m]) => [+l.toFixed(3), m]) };
const send = R => ({ ytor: ytor(R.es), line: R.ns.map(ll), km: R.len / 1000, water: R.water, lit: R.lit, soft: R.soft, delar: R.delar, varv: R.varv, slinga: R.slinga, quiet: R.quiet, natur: R.natur, stad: R.stad, skog: R.skog, led: R.led, fresh: R.fresh, wp: R.wp.slice(1, -1).map(ll) });
// ---- Bort till en slinga, runt den, och tillbaka
let slingor = [], varvC = new Map();
const D2 = (a, b) => { const k = 111.585 * Math.cos(a[1] * Math.PI / 180); return Math.hypot((a[0] - b[0]) * k, (a[1] - b[1]) * 111.335) };
function kedja(l) { // bitarna i en slinga i rätt ordning, som ett varv
  const P = l.g.slice(); let c = P.shift().slice();
  while (P.length) { const e = c[c.length - 1]; let b = 0, bd = 1e9, rev = false; P.forEach((g, i) => { const a = D2(g[0], e), z = D2(g[g.length - 1], e); if (a < bd) { bd = a; b = i; rev = false } if (z < bd) { bd = z; b = i; rev = true } }); const g = P.splice(b, 1)[0]; c = c.concat(rev ? g.slice().reverse() : g) }
  return c;
}
function narmast(l, p) { let m = 1e9; const k = 111.585 * Math.cos(p[1] * Math.PI / 180); for (const g of l.g) for (let i = 1; i < g.length; i++) { const ax = (g[i - 1][0] - p[0]) * k, ay = (g[i - 1][1] - p[1]) * 111.335, bx = (g[i][0] - p[0]) * k, by = (g[i][1] - p[1]) * 111.335, L = (bx - ax) ** 2 + (by - ay) ** 2, t = L ? Math.max(0, Math.min(1, -(ax * (bx - ax) + ay * (by - ay)) / L)) : 0; m = Math.min(m, Math.hypot(ax + t * (bx - ax), ay + t * (by - ay))) } return m }
const langd = es => es.reduce((a, e) => a + G.L[e], 0);
const noder = (s, es) => { const ns = [s]; let u = s; for (const e of es) { u = G.A[e] === u ? G.B[e] : G.A[e]; ns.push(u) } return ns };
// Varvet på kartans vägar. Null om det inte går att följa eller blir fel längd.
function varv(l) { if (!varvC.has(l.i)) varvC.set(l.i, varv0(l)); return varvC.get(l.i) }
function varv0(l) {
  const c = kedja(l), pts = [c[0]]; let d = 0; for (let i = 1; i < c.length; i++) { d += D2(c[i - 1], c[i]); if (d > .1) { pts.push(c[i]); d = 0 } }
  const wp = pts.map(p => snap(p[0] * KX, p[1] * KY)).filter((n, i, a) => n >= 0 && n !== a[i - 1]); if (wp.length < 4) return null; wp.push(wp[0]);
  const keep = C; C = new Float64Array(G.m); for (let e = 0; e < G.m; e++) C[e] = G.L[e] * (G.F[e] & LED ? 1 : 2.5);
  const R = through(wp, 70); C = keep; if (!R || R.ns[0] !== R.ns[R.ns.length - 1]) return null;
  return Math.abs(R.len / 1000 - l.km) > Math.max(.4, l.km * .25) ? null : R;
}
// Vägen till och från slingan ska vara kort: underlaget väger mindre där än i resten av rundan
const rakt = () => { for (let e = 0; e < G.m; e++) { const c = C[e] / G.L[e]; if (c > 1.3) C[e] = G.L[e] * 1.3 * (c / 1.3) ** .4 } };
function viaSlinga(s, l, T, o, flera) {
  const V = varv(l); if (!V) return null; const X = G.X, Y = G.Y; let b = 0, bd = 1e18; V.ns.forEach((n, i) => { const d = (X[n] - X[s]) ** 2 + (Y[n] - Y[s]) ** 2; if (d < bd) { bd = d; b = i } });
  // hitta första punkten på slingan som vägen dit når
  const on = new Map(); V.ns.forEach((n, i) => { if (!on.has(n)) on.set(n, i) }); let ut = V.ns[b] === s ? [] : path(s, V.ns[b], new Set()); if (!ut) return null;
  let q = noder(s, ut), i = q.findIndex(n => on.has(n)); if (i < 0) return null; ut = ut.slice(0, i); const j = on.get(q[i]), m = V.es.length, runt = V.es.slice(j % m).concat(V.es.slice(0, j % m));
  let hem = ut.length ? path(q[i], s, new Set([...ut, ...V.es])) : []; if (!hem) return null; if (langd(hem) > 1.12 * langd(ut)) hem = ut.slice().reverse();
  const a = langd(ut) / 1000, L = V.len / 1000, h = langd(hem) / 1000; let n = 1; const vikt = k => Math.abs(a + h + k * L - T) / T + .05 * (k - 1) + Math.max(0, (a + h) / (a + h + k * L) - .45); if (T && flera) for (let k = 2; k <= 3; k++) if (vikt(k) < vikt(n)) n = k;
  let es = ut.slice(); for (let k = 0; k < n; k++) es = es.concat(runt); es = es.concat(hem); const ns = noder(s, es); if (ns[ns.length - 1] !== s) return null;
  const mid = noder(q[i], runt), R = { es, ns, len: langd(es), off: 0, wp: [s, q[i], mid[mid.length >> 1], s] }; judge(R, o); return Object.assign(R, { delar: [a, L, h], varv: n, slinga: l.n || 'Motionsspår' });
}
let hist = [], last = null, job = 0;
onmessage = async ({ data: o }) => {
  try {
    if (o.t === 'restore') {
      ++job; last = o; await load(o.lon, o.lat, o.km); costs(o); snapStart(o.routes[0].line[0][0] * KX, o.routes[0].line[0][1] * KY);
      routes = o.routes.map(q => {
        const ns = q.line.map(p => G.id.get(Math.round(p[0] * 1e6) * 1e8 + Math.round(p[1] * 1e6))), wps = q.wp.map(p => snap(p[0] * KX, p[1] * KY)), es = []; let ok = ns.every(n => n !== undefined);
        for (let i = 1; ok && i < ns.length; i++) { let b = -1; for (let j = G.off[ns[i - 1]]; j < G.off[ns[i - 1] + 1]; j++) { const e = G.adj[j]; if ((G.A[e] === ns[i] || G.B[e] === ns[i]) && (b < 0 || G.L[e] < G.L[b])) b = e } if (b < 0) ok = false; else es.push(b) }
        const s = ok ? ns[0] : snap(q.line[0][0] * KX, q.line[0][1] * KY); if (!ok) return null;
        return judge({ es, ns, wp: [s, ...wps, s], len: es.reduce((a, e) => a + G.L[e], 0), off: 0 }, o);
      });
      postMessage({ t: 'restored', job: o.job, routes: routes.map(R => R && send(R)) }); return;
    }
    if (o.t === 'ordna') { routes = o.o.map(i => routes[i]); return }
    if (o.t === 'klar') { hist = []; return }
    if (o.t === 'slingor') { slingor = o.l; return }
    // Vald slinga: dit, runt och hem från där du är
    if (o.t === 'slinga') {
      const me = ++job, l = slingor.find(x => x.i === o.i), p = [o.lon, o.lat]; if (!l) return; const d = narmast(l, p); if (d > 14) throw 'Slingan ligger för långt bort'; last = o;
      await load(o.lon, o.lat, o.km, d + l.km / 2.5 + .6); if (me !== job) return; costs(o); rakt(); const R = viaSlinga(snapStart(o.lon * KX, o.lat * KY), l, 0, o); costs(o); if (!R) throw 'Slingan går inte att följa';
      routes = [R]; hist = []; postMessage({ t: 'routes', job: o.job, routes: routes.map(send) }); return;
    }
    if (o.t === 'flip') { const R = routes[o.r]; if (R) { R.es.reverse(); R.ns.reverse(); R.wp.reverse(); if (R.delar) R.delar.reverse() } return }
    if (o.t === 'angra') { const h = hist.pop(); if (h) { routes[h.r] = h.R; postMessage({ t: 'edit', job: o.job, r: h.r, route: send(h.R), left: hist.length }) } return }
    // Rundan dragen med fingret: bara biten runt punkten räknas om, resten ligger kvar
    if (o.t === 'dra') {
      const R = routes[o.r]; if (!R) return; const c = [0]; for (const e of R.es) c.push(c[c.length - 1] + G.L[e] / 1000);
      let i = c.findIndex(x => x >= o.k - o.w), j = c.findIndex(x => x >= o.k + o.w); if (i < 0) i = 0; if (j < 0) j = R.es.length; const n = snap(o.lon * KX, o.lat * KY);
      const ute = R.es.slice(0, i).concat(R.es.slice(j)), used = new Set(ute), a = n < 0 ? null : path(R.ns[i], n, used); if (a) for (const e of a) used.add(e); const b = a && path(n, R.ns[j], used);
      const N = b && clean(R.es.slice(0, i).concat(a, b, R.es.slice(j)), R.ns[0], 180); if (!N || !N.es.length) { postMessage({ t: 'nej', job: o.job }); return }
      N.off = 0; const m = N.ns.length; N.wp = [N.ns[0], N.ns[m >> 2], N.ns[m >> 1], N.ns[(m * 3) >> 2], N.ns[0]]; hist.push({ r: o.r, R }); routes[o.r] = judge(N, last); postMessage({ t: 'edit', job: o.job, r: o.r, route: send(routes[o.r]), left: hist.length }); return;
    }
    const me = ++job; last = o; const p0 = [o.lon, o.lat];
    // slingor som ger ungefär rätt längd när man räknar vägen dit och hem
    const nara = slingor.map(l => ({ l, d: narmast(l, p0) })).filter(x => x.l.km >= .9 && x.d * 2.4 + x.l.km < o.km * 1.35 && x.d * 2.4 + 3 * x.l.km > o.km * .6).map(x => { const h = x.d * 2.5; let b = 9; for (let k = 1; k <= 3; k++) b = Math.min(b, Math.abs(h + k * x.l.km - o.km) / o.km + .3 * (k - 1)); return { ...x, b } }).sort((a, b) => a.b - b.b).slice(0, 7);
    await load(o.lon, o.lat, o.km, nara.length ? Math.max(...nara.map(x => x.d + Math.min(3, x.l.km / 2.5) + .4)) : 0); if (me !== job) return; costs(o);
    const s = snapStart(o.lon * KX, o.lat * KY), all = []; if (s < 0) throw 'Hittar ingen väg här';
    // Olika sorters rundor: runda, utdragna, extra grus och extra natur
    const plan = []; for (let i = 0; i < 14; i++) plan.push([null, i / 14, (i % 2) * .05, 1]); for (let i = 0; i < 9; i++) plan.push([null, (i + .3) / 9, 0, 1.4]);
    if (!hart(o)) { for (let i = 0; i < 9; i++) plan.push(['grus', (i + .5) / 9, .02, i % 2 ? 1.35 : 1]); for (let i = 0; i < 9; i++) plan.push(['natur', (i + .7) / 9, .02, i % 2 ? 1 : 1.35]) }
    const run = async list => { let now; for (const [x, a, ph, lang] of list) { if (x !== now) { costs(o, x); now = x } const R = loop(s, o.km, a * 2 * Math.PI, ph, lang); if (R && R.off < .6) all.push(judge(R, o)); await new Promise(r => setTimeout(r)); if (me !== job) return false } return true };
    costs(o); if (!await run(plan)) return;
    if (!all.some(R => R.off < .1) && !await run(Array.from({ length: 28 }, (_, i) => [null, (i + .5) / 14, i < 14 ? .12 : -.1, 1]))) return;
    costs(o);
    let good = all.filter(R => R.off < .04); if (good.length < 8) good = all.filter(R => R.off < .1); if (!good.length) { good = all.sort((a, b) => a.off - b.off).slice(0, 4); good.forEach(R => R.score = R.off) }
    const pick = [], same = (R, P) => { let c = 0; for (const e of R.seen) if (P.seen.has(e)) c += G.L[e]; return c / Math.min(R.len, P.len) };
    const antal = o.feel === 'backigt' ? 14 : 6; for (const lim of antal > 6 ? [.45, .65, .8] : [.45, .65]) while (pick.length < antal) { let b = null, bv = 1e9; for (const R of good) { if (pick.includes(R)) continue; const ov = pick.length ? Math.max(...pick.map(P => same(R, P))) : 0; if (ov >= lim) continue; const v = R.score + ov * 1.5; if (v < bv) { bv = v; b = R } } if (!b) break; pick.push(b) }
    if (!pick.length) throw 'Hittar ingen runda härifrån'; rakt(); const via = [], prova = async (flera, max) => { for (const x of nara) { if (s < 0 || via.length >= max) break; const R = viaSlinga(s, x.l, o.km, o, flera); await new Promise(r => setTimeout(r)); if (me !== job) return false; if (R && (!flera || R.varv > 1)) { const del = (R.delar[0] + R.delar[2]) / (R.len / 1000), av = Math.abs(R.len / 1000 - o.km) / o.km; R.b = av + .3 * (R.varv - 1) + Math.max(0, del - .45); if (av < (R.len / 1000 < o.km ? .2 : .3) && del < .62) via.push(R) } } return true };
    // Ett varv går först. Flera varv är reserv, bara när ingen slinga passar på ett.
    if (!await prova(false, 9)) return; if (!via.length && !await prova(true, 1)) return; costs(o);
    via.sort((a, b) => a.b - b.b); const olika = []; for (const R of via) if (olika.length < 3 && !olika.some(Q => Q.slinga === R.slinga || same(R, Q) > .75)) olika.push(R);
    pick.splice(1, 0, ...olika); routes = pick; hist = []; postMessage({ t: 'routes', job: o.job, routes: pick.map(send) });
  } catch (e) { postMessage({ t: 'fel', job: o.job, text: typeof e === 'string' ? e : 'Något gick fel, försök igen', detail: '' + (e && e.stack || e) }) }
};
