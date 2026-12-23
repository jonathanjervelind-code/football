// Räknar fram rundor. Allt sker på telefonen, positionen skickas ingenstans.
const V = new URL(location).searchParams.get('v') || '';
const BASE = [1, 1, 1, 1.05, 1.05, 1.1, 1.1, 1.2, 1.35, 1.45, 1.5, 1.8, 2.4, 3.2, 5]; // samma ordning som CLS i build.py
const SOFT = 1, LIT = 2, WALK = 4, CROSS = 8, WATER = 16, LOUD = 32, NATUR = 64, STAD = 128, SKOG = 256, LED = 512, MINF = .45;
let index, loaded = new Set(), rows = [], G = null, C = null, routes = [], KX, KY = 110574;

async function load(lon, lat, km) {
  if (!index) { const a = await fetch('d/index.json?v=' + V); if (!a.ok) throw 'Kunde inte hämta kartan'; index = new Set(await a.json()) }
  const r = 1 + km * .32, dy = r / 110.6, dx = r / (111.3 * Math.cos(lat * Math.PI / 180)), want = [];
  for (let y = Math.floor((lat - dy) / .05); y <= Math.floor((lat + dy) / .05); y++)
    for (let x = Math.floor((lon - dx) / .1); x <= Math.floor((lon + dx) / .1); x++) { const k = y + '_' + x; if (index.has(k) && !loaded.has(k)) want.push(k) }
  if (!index.has(Math.floor(lat / .05) + '_' + Math.floor(lon / .1))) throw 'Kartan finns inte här än';
  if (!want.length && G) return;
  const got = await Promise.all(want.map(async k => { const a = await fetch(`d/${k}.json?v=${V}`); if (!a.ok) throw 'Kunde inte hämta kartan'; return [k, await a.json()] }));
  for (const [k, a] of got) { loaded.add(k); for (const w of a) rows.push(w) }
  build(lat);
}
function build(lat) {
  KX = 111320 * Math.cos(lat * Math.PI / 180);
  const id = new Map(), X = [], Y = [], A = [], B = [], L = [], K = [], F = [];
  const node = (x, y) => { const k = x * 1e8 + y; let i = id.get(k); if (i === undefined) { i = X.length; id.set(k, i); X.push(x / 1e6 * KX); Y.push(y / 1e6 * KY) } return i };
  for (const w of rows) { let x = w[2], y = w[3], a = node(x, y); for (let i = 4; i < w.length; i += 2) { x += w[i]; y += w[i + 1]; const b = node(x, y); if (a !== b) { A.push(a); B.push(b); L.push(Math.hypot(X[a] - X[b], Y[a] - Y[b])); K.push(w[0]); F.push(w[1]) } a = b } }
  const n = X.length, m = A.length, off = new Int32Array(n + 1), adj = new Int32Array(2 * m);
  for (let i = 0; i < m; i++) { off[A[i] + 1]++; off[B[i] + 1]++ } for (let i = 0; i < n; i++) off[i + 1] += off[i];
  const p = off.slice(); for (let i = 0; i < m; i++) { adj[p[A[i]]++] = i; adj[p[B[i]]++] = i }
  const comp = new Int32Array(n).fill(-1); let best = 0, bn = 0;
  for (let s = 0, c = 0; s < n; s++) if (comp[s] < 0) { const st = [s]; comp[s] = c; let k = 0; while (st.length) { const u = st.pop(); k++; for (let j = off[u]; j < off[u + 1]; j++) { const e = adj[j], v = A[e] === u ? B[e] : A[e]; if (comp[v] < 0) { comp[v] = c; st.push(v) } } } if (k > bn) { bn = k; best = c } c++ }
  const grid = new Map(); for (let i = 0; i < n; i++) if (comp[i] === best) { const k = Math.floor(X[i] / 200) * 1e6 + Math.floor(Y[i] / 200); const g = grid.get(k); g ? g.push(i) : grid.set(k, [i]) }
  G = { id, X, Y, A, B, L, K, F, off, adj, n, m, grid, D: new Float64Array(n), P: new Int32Array(n), done: new Uint8Array(n) };
}
function snap(x, y) {
  const cx = Math.floor(x / 200), cy = Math.floor(y / 200); let b = -1, d = 1e18;
  for (let r = 0; r < 40; r++) { for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; for (const q of G.grid.get((cx + i) * 1e6 + cy + j) || []) { const e = (G.X[q] - x) ** 2 + (G.Y[q] - y) ** 2; if (e < d) { d = e; b = q } } } if (b >= 0 && Math.sqrt(d) < r * 200) break }
  return b;
}
const ekey = e => { const a = G.A[e], b = G.B[e]; const f = i => Math.round(G.X[i] / KX * 1e5) + ',' + Math.round(G.Y[i] / KY * 1e5); const p = f(a), q = f(b); return p < q ? p + ' ' + q : q + ' ' + p };
// extra: 'grus' eller 'natur' ger förslag med annan karaktär än grundvalet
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
    if (o.feel === 'upplyst' && !(f & LIT)) c *= 2;
    if (o.feel === 'grus' && !(f & SOFT)) c *= 1.9;
    if (o.feel === 'land') c *= (f & NATUR ? 1 : 1.7) * (f & STAD ? 1.5 : 1);
    if (o.feel === 'skog') c *= (f & SKOG ? 1 : 1.9) * (f & STAD ? 1.3 : 1);
    if (o.feel === 'led' && !(f & LED)) c *= 2.2;
    if (o.feel !== 'upplyst') c *= (f & STAD ? 1.3 : 1) * (f & SOFT ? 1 : 1.15);
    if (extra === 'grus' && !(f & SOFT)) c *= 1.7;
    if (extra === 'natur') c *= (f & NATUR ? 1 : 1.5) * (f & STAD ? 1.5 : 1);
    if (run.size) { const old = run.has(ekey(e)); G.old[e] = old ? 1 : 0; if (o.streets === 'nya' ? old : !old) c *= 1.7 }
    C[e] = G.L[e] * c;
  }
}
function path(s, t, used) {
  const { X, Y, A, B, off, adj, D, P, done } = G; D.fill(1e18); P.fill(-1); done.fill(0);
  const hn = [s], hk = [0], h = u => Math.hypot(X[u] - X[t], Y[u] - Y[t]); D[s] = 0;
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
  for (const e of R.es) { const f = F[e], l = L[e]; if (seen.has(e)) rep += l; seen.add(e); if (f & WATER) w += l; if (f & LIT) lit += l; if (f & SOFT) soft += l; if (f & LOUD) loud += l; if (f & CROSS) cross++; if (f & NATUR) nat += l; if (f & STAD) stad += l; if (f & SKOG) skog += l; if (f & LED) led += l; if (K[e] >= 11 && K[e] <= 13 && !(f & WALK)) big += l; if (K[e] === 14) st += l; if (G.old[e]) old += l }
  const S = []; let d = 0; for (let i = 1; i < R.ns.length; i++) { const a = R.ns[i - 1], b = R.ns[i], l = Math.hypot(X[a] - X[b], Y[a] - Y[b]), n = Math.max(1, Math.ceil(l / 25)); for (let j = 0; j < n; j++) S.push([X[a] + (X[b] - X[a]) * j / n, Y[a] + (Y[b] - Y[a]) * j / n, d + l * j / n]); d += l }
  const g = new Map(), k = (x, y) => Math.floor(x / 30) * 1e6 + Math.floor(y / 30); for (const p of S) { const q = k(p[0], p[1]); g.has(q) ? g.get(q).push(p) : g.set(q, [p]) }
  let par = 0; for (const p of S) { let hit = 0; for (let i = -1; i < 2 && !hit; i++) for (let j = -1; j < 2 && !hit; j++) for (const q of g.get(k(p[0] + i * 30, p[1] + j * 30)) || []) { const a = Math.abs(q[2] - p[2]); if (a > 200 && d - a > 200 && Math.hypot(q[0] - p[0], q[1] - p[1]) < 30) { hit = 1; break } } par += hit }
  let turns = 0; for (let i = 2; i < S.length - 2; i += 2) { const a = Math.atan2(S[i][1] - S[i - 2][1], S[i][0] - S[i - 2][0]), b = Math.atan2(S[i + 2][1] - S[i][1], S[i + 2][0] - S[i][0]); let t = Math.abs(a - b); if (t > Math.PI) t = 2 * Math.PI - t; if (t > 1) turns++ }
  const T = R.len, km = T / 1000; Object.assign(R, { seen, water: w / T, lit: lit / T, soft: soft / T, quiet: 1 - loud / T, fresh: 1 - old / T, natur: nat / T, stad: stad / T, skog: skog / T, led: led / T, par: par / S.length });
  const want = { vatten: R.water, tyst: R.quiet, upplyst: R.lit, grus: R.soft, land: R.natur * .6 + (1 - R.stad) * .4, skog: R.skog, led: R.led }[o.feel] || 0;
  R.score = R.off * 9 + R.par * 5 + big / T * 3 - want * 2.2 + (turns / km) * (o.pass === 'lugnt' ? .05 : .14) + (cross / km) * (o.pass === 'lugnt' ? 0 : .06) + st / 300 - (o.streets === 'nya' ? R.fresh : 1 - R.fresh) * .8;
  if (o.feel !== 'upplyst') R.score += R.stad * .9 - R.natur * .5 - R.soft * .7;
  return R;
}
const ll = i => [+(G.X[i] / KX).toFixed(6), +(G.Y[i] / KY).toFixed(6)];
const send = R => ({ line: R.ns.map(ll), km: R.len / 1000, water: R.water, lit: R.lit, soft: R.soft, quiet: R.quiet, natur: R.natur, stad: R.stad, skog: R.skog, led: R.led, wp: R.wp.slice(1, -1).map(ll) });
let last = null, job = 0;
onmessage = async ({ data: o }) => {
  try {
    if (o.t === 'restore') {
      ++job; last = o; await load(o.lon, o.lat, o.km); costs(o);
      routes = o.routes.map(q => {
        const ns = q.line.map(p => G.id.get(Math.round(p[0] * 1e6) * 1e8 + Math.round(p[1] * 1e6))), wps = q.wp.map(p => snap(p[0] * KX, p[1] * KY)), es = []; let ok = ns.every(n => n !== undefined);
        for (let i = 1; ok && i < ns.length; i++) { let b = -1; for (let j = G.off[ns[i - 1]]; j < G.off[ns[i - 1] + 1]; j++) { const e = G.adj[j]; if ((G.A[e] === ns[i] || G.B[e] === ns[i]) && (b < 0 || G.L[e] < G.L[b])) b = e } if (b < 0) ok = false; else es.push(b) }
        const s = ok ? ns[0] : snap(q.line[0][0] * KX, q.line[0][1] * KY); if (!ok) return null;
        return judge({ es, ns, wp: [s, ...wps, s], len: es.reduce((a, e) => a + G.L[e], 0), off: 0 }, o);
      });
      postMessage({ t: 'restored', job: o.job, routes: routes.map(R => R && send(R)) }); return;
    }
    // En märkt slinga: följ den punkt för punkt i stället för att hitta på en egen
    if (o.t === 'slinga') {
      const me = ++job; last = { ...o, feel: 'led' }; await load(o.lon, o.lat, o.km); if (me !== job) return; costs(last);
      const wp = o.pts.map(p => snap(p[0] * KX, p[1] * KY)).filter((n, i, a) => n >= 0 && n !== a[i - 1]); wp.push(wp[0]);
      const R = through(wp, 60); if (!R) throw 'Slingan går inte att följa'; R.off = 0; const n = R.ns.length; R.wp = [R.ns[0], R.ns[n >> 2], R.ns[n >> 1], R.ns[(n * 3) >> 2], R.ns[0]];
      last = o; costs(o); routes = [judge(R, o)]; postMessage({ t: 'routes', job: o.job, routes: routes.map(send) }); return;
    }
    if (o.t === 'flip') { const R = routes[o.r]; if (R) { R.es.reverse(); R.ns.reverse(); R.wp.reverse() } return }
    if (o.t === 'edit') { const R = routes[o.r]; if (!R) return; const wp = R.wp.slice(), n = snap(o.lon * KX, o.lat * KY); if (n < 0) return; wp[o.i + 1] = n; const N = through(wp); if (!N) return; N.off = 0; routes[o.r] = judge(N, last); postMessage({ t: 'edit', job: o.job, r: o.r, route: send(routes[o.r]) }); return }
    const me = ++job; last = o; await load(o.lon, o.lat, o.km); if (me !== job) return; costs(o);
    const s = snap(o.lon * KX, o.lat * KY), all = []; if (s < 0) throw 'Hittar ingen väg här';
    // Olika sorters rundor: runda, utdragna, extra grus och extra natur
    const plan = []; for (let i = 0; i < 14; i++) plan.push([null, i / 14, (i % 2) * .05, 1]); for (let i = 0; i < 9; i++) plan.push([null, (i + .3) / 9, 0, 1.4]);
    if (o.feel !== 'upplyst') { for (let i = 0; i < 9; i++) plan.push(['grus', (i + .5) / 9, .02, i % 2 ? 1.35 : 1]); for (let i = 0; i < 9; i++) plan.push(['natur', (i + .7) / 9, .02, i % 2 ? 1 : 1.35]) }
    const run = async list => { let now; for (const [x, a, ph, lang] of list) { if (x !== now) { costs(o, x); now = x } const R = loop(s, o.km, a * 2 * Math.PI, ph, lang); if (R && R.off < .6) all.push(judge(R, o)); await new Promise(r => setTimeout(r)); if (me !== job) return false } return true };
    costs(o); if (!await run(plan)) return;
    if (!all.some(R => R.off < .1) && !await run(Array.from({ length: 28 }, (_, i) => [null, (i + .5) / 14, i < 14 ? .12 : -.1, 1]))) return;
    costs(o);
    let good = all.filter(R => R.off < .04); if (good.length < 8) good = all.filter(R => R.off < .1); if (!good.length) { good = all.sort((a, b) => a.off - b.off).slice(0, 4); good.forEach(R => R.score = R.off) }
    const pick = [], same = (R, P) => { let c = 0; for (const e of R.seen) if (P.seen.has(e)) c += G.L[e]; return c / Math.min(R.len, P.len) };
    for (const lim of [.45, .65]) while (pick.length < 6) { let b = null, bv = 1e9; for (const R of good) { if (pick.includes(R)) continue; const ov = pick.length ? Math.max(...pick.map(P => same(R, P))) : 0; if (ov >= lim) continue; const v = R.score + ov * 1.5; if (v < bv) { bv = v; b = R } } if (!b) break; pick.push(b) }
    if (!pick.length) throw 'Hittar ingen runda härifrån'; routes = pick; postMessage({ t: 'routes', job: o.job, routes: pick.map(send) });
  } catch (e) { postMessage({ t: 'fel', job: o.job, text: typeof e === 'string' ? e : 'Något gick fel, försök igen', detail: '' + (e && e.stack || e) }) }
};
