"""Gör kartdata till små rutor (0.05 x 0.1 grader) som appen laddar vid behov.
python build.py ut_mapp fil1.osm.pbf [fil2 ...]"""
import sys, json, math, os, re, collections
import osmium
import numpy as np
from PIL import Image, ImageDraw
OUT, FILES = sys.argv[1], sys.argv[2:]
CLS = {k: i for i, k in enumerate("footway path cycleway pedestrian track bridleway living_street residential service unclassified road tertiary secondary primary steps".split())}
SOFT = re.compile("gravel|ground|dirt|unpaved|compacted|earth|grass|sand|woodchips")
BIGROAD = {"motorway", "trunk", "primary", "secondary"}
def cell(lon, lat): return (round(lat / .0005), round(lon / .001))
def tile(p): return (math.floor(round(p[1] * 1e6) / 50000), math.floor(round(p[0] * 1e6) / 100000))
def line(cells, pts):
    for (a, b), (c, d) in zip(pts, pts[1:]):
        n = max(1, math.ceil(max(abs(a - c) / .0006, abs(b - d) / .0003)))
        for i in range(n + 1): cells.add(cell(a + (c - a) * i / n, b + (d - b) * i / n))
def near(cells, lon, lat):
    y, x = cell(lon, lat)
    return any((y + i, x + j) in cells for i in (-1, 0, 1) for j in (-1, 0, 1))
# Miljöer ritas på ett rutnät, ungefär 25 meter per ruta
NAT = {"forest", "wood", "farmland", "meadow", "grassland", "heath", "scrub", "wetland", "orchard", "nature_reserve", "beach", "bare_rock"}
SKOG = {"forest", "wood"}
STAD = {"residential", "commercial", "retail", "industrial", "railway", "construction", "school", "university", "hospital"}
SX, SY = .0004, .00022
class Grid:
    def __init__(s, x0, y0, x1, y1): s.x, s.y = x0, y0; s.w, s.h = int((x1 - x0) / SX) + 2, int((y1 - y0) / SY) + 2; s.a = np.zeros((s.h, s.w), np.uint8)
    def draw(s, outer, inner, bit):
        f = lambda r: [((x - s.x) / SX, (y - s.y) / SY) for x, y in r]
        o = f(outer); xs, ys = [p[0] for p in o], [p[1] for p in o]
        a, b, c, d = max(0, int(min(xs))), max(0, int(min(ys))), min(s.w, int(max(xs)) + 2), min(s.h, int(max(ys)) + 2)
        if c <= a or d <= b or len(o) < 3: return
        m = Image.new("1", (c - a, d - b)); g = ImageDraw.Draw(m); g.polygon([(x - a, y - b) for x, y in o], fill=1)
        for r in inner:
            r = f(r)
            if len(r) > 2: g.polygon([(x - a, y - b) for x, y in r], fill=0)
        s.a[b:d, a:c] |= np.asarray(m).astype(np.uint8) * bit
    def at(s, lon, lat):
        x, y = int((lon - s.x) / SX), int((lat - s.y) / SY)
        return int(s.a[y, x]) if 0 <= x < s.w and 0 <= y < s.h else 0
# Leder: vandring, motionsspår och mtb
NAMN = re.compile(r"elljus|eljus|motionssp|motionssling|vandringsled|naturstig|kulturstig|slingan\b|leden\b|joggings|löpars|strövst", re.I)
GEN = re.compile(r"(kommunalt )?(elljus|eljus|motions)(spår|slinga|slingan|spåret)", re.I)
LED = {"hiking": "vandring", "foot": "vandring", "walking": "vandring", "running": "motion", "fitness_trail": "motion", "mtb": "mtb"}
class Rel(osmium.SimpleHandler):
    def __init__(s): super().__init__(); s.rel = {}; s.of = collections.defaultdict(list)
    def relation(s, r):
        t = r.tags; k = next((LED[x.strip()] for x in t.get("route", "").split(";") if x.strip() in LED), None)
        if t.get("type") != "route" or not k or t.get("state") == "proposed": return
        n = t.get("name") or t.get("ref") or ""
        # korta upplysta fotslingor är motionsspår även när de är märkta som gångled
        if k == "vandring" and (re.search(r"motionss|elljus|\d\s?km\b|slinga|spår", n, re.I) or t.get("lit") == "yes") and t.get("network") in (None, "lwn"): k = "motion"
        s.rel[r.id] = (n, k, t.get("network") in ("rwn", "nwn", "iwn"))
        for m in r.members:
            if m.type == "w" and m.role not in ("approach", "connection"): s.of[m.ref].append(r.id)
def simp(p, tol=.00004):
    if len(p) < 3: return p
    keep = [False] * len(p); keep[0] = keep[-1] = True; st = [(0, len(p) - 1)]
    while st:
        a, b = st.pop(); (x0, y0), (x1, y1) = p[a], p[b]; dx, dy = (x1 - x0) * .55, y1 - y0; L = math.hypot(dx, dy); m = 0; k = 0
        for i in range(a + 1, b):
            ex, ey = (p[i][0] - x0) * .55, p[i][1] - y0; d = abs(dy * ex - dx * ey) / L if L > 1e-9 else math.hypot(ex, ey)
            if d > m: m, k = d, i
        if m > tol: keep[k] = True; st += [(a, k), (k, b)]
    return [q for q, f in zip(p, keep) if f]
def slingor(ways):
    # delar upp i sammanhängande nät och skalar bort återvändsstumpar, så att bara slingor blir kvar
    adj = collections.defaultdict(set); src = {}
    for i, p in ways:
        for a, b in zip(p, p[1:]):
            if a != b: adj[a].add(b); adj[b].add(a); src[a, b] = src[b, a] = i
    q = [n for n in adj if len(adj[n]) == 1]
    while q:
        n = q.pop()
        if len(adj[n]) != 1: continue
        m = adj[n].pop(); adj[m].discard(n)
        if len(adj[m]) == 1: q.append(m)
    seen = set()
    for n in list(adj):
        if n in seen or not adj[n]: continue
        st, comp = [n], []; seen.add(n)
        while st:
            a = st.pop(); comp.append(a)
            for b in adj[a]:
                if b not in seen: seen.add(b); st.append(b)
        cs = set(comp); knut = [c for c in comp if len(adj[c]) != 2] or comp[:1]; g = []; ids = set(); done = set()
        for k in knut:
            for b in list(adj[k]):
                if (k, b) in done: continue
                p = [k, b]; done.add((k, b)); done.add((b, k)); ids.add(src[k, b])
                while p[-1] not in knut and len(adj[p[-1]]) == 2:
                    c = next(x for x in adj[p[-1]] if x != p[-2]); done.add((p[-1], c)); done.add((c, p[-1])); ids.add(src[p[-1], c]); p.append(c)
                g.append(p)
        yield g, ids
def km(p): return sum(math.hypot((a[0] - b[0]) * 111.585 * math.cos(math.radians(a[1])), (a[1] - b[1]) * 111.335) for a, b in zip(p, p[1:]))
class H(osmium.SimpleHandler):
    def __init__(s, grid, rel):
        super().__init__(); s.rel = rel; s.led = collections.defaultdict(list); s.g = grid; s.lys = []; s.gen = set(); s.namn = collections.defaultdict(list); s.stat = collections.Counter(); s.idx = {}; s.water = set(); s.loud = set(); s.ways = []
    def pts(s, nodes): return [(n.lon, n.lat) for n in nodes if n.location.valid()]
    def way(s, w):
        if w.id in s.rel.of:
            p = s.pts(w.nodes)
            if len(p) > 1:
                for i in s.rel.of[w.id]: s.led[i].append(p)
        t = w.tags; h = t.get("highway", "").replace("_link", "")
        if t.get("natural") in ("coastline", "water") or t.get("waterway") == "river": line(s.water, s.pts(w.nodes))
        if not h: return
        if h in BIGROAD: line(s.loud, s.pts(w.nodes))
        if h not in CLS or t.get("area") == "yes": return
        pp = s.pts(w.nodes); L = km(pp); sf0 = t.get("surface", "")
        if t.get("access") in ("private", "no") and t.get("foot") not in ("yes", "designated", "permissive"): s.stat["ej med, privat: " + h] += L
        if h in ("unclassified", "service", "residential") and not sf0: s.stat["okänt underlag: " + h] += L
        if t.get("access") in ("private", "no") and t.get("foot") not in ("yes", "designated", "permissive"): return
        if t.get("foot") in ("no", "private", "use_sidepath"): return
        if t.get("footway") == "sidewalk" and t.get("access") == "private": return
        sf = t.get("surface", "")
        walk = any(t.get(k) in ("both", "left", "right", "yes") for k in ("sidewalk", "sidewalk:both", "sidewalk:left", "sidewalk:right"))
        f = (1 if SOFT.search(sf) or (not sf and h in ("path", "track")) else 0) | (2 if t.get("lit") == "yes" else 0) | (4 if walk else 0) | (8 if t.get("footway") == "crossing" or t.get("cycleway") == "crossing" else 0) | (512 if any(s.rel.rel[i][1] != "mtb" for i in s.rel.of.get(w.id, ())) else 0)
        p = s.pts(w.nodes)
        if len(p) > 1:
            n = t.get("name", ""); i = len(s.ways); s.ways.append((CLS[h], f, p))
            # spår och leder som är ritade på kartan men inte samlade som en led
            if w.id not in s.rel.of and CLS[h] in (0, 1, 2, 4, 5):
                if GEN.fullmatch(n.strip()): s.lys.append(i); s.gen.add(i)
                elif n and NAMN.search(n): s.namn[n].append(i)
                elif t.get("lit") == "yes" and (f & 1 or h in ("path", "track")): s.lys.append(i)
    def area(s, a):
        t = a.tags; k = {t.get("landuse"), t.get("natural"), t.get("leisure"), t.get("amenity")}
        bit = (1 if k & NAT else 0) | (2 if k & SKOG else 0) | (4 if k & STAD else 0)
        if bit:
            for r in a.outer_rings(): s.g.draw(s.pts(r), [s.pts(i) for i in a.inner_rings(r)], bit)
        if a.tags.get("natural") == "water":
            for r in a.outer_rings(): line(s.water, s.pts(r))
# Dricksvatten och toaletter
class Plats(osmium.SimpleHandler):
    def __init__(s): super().__init__(); s.p = []
    def ta(s, t, lon, lat):
        if t.get("access") in ("private", "no", "customers") or t.get("disused") == "yes": return
        a = t.get("amenity"); v = a == "drinking_water" or t.get("man_made") in ("water_tap", "water_well") and t.get("drinking_water") == "yes"
        if t.get("drinking_water") == "no": v = False
        if v or a == "toilets": s.p.append([round(lon, 5), round(lat, 5), "v" if v else "t"])
    def node(s, n):
        if n.location.valid() and len(n.tags): s.ta(n.tags, n.location.lon, n.location.lat)
    def way(s, w):
        if w.tags.get("amenity") in ("drinking_water", "toilets"):
            q = [(n.lon, n.lat) for n in w.nodes if n.location.valid()]
            if q: s.ta(w.tags, sum(a for a, _ in q) / len(q), sum(b for _, b in q) / len(q))
tiles = collections.defaultdict(list); led = []; platser = []
for f in FILES:
    b = osmium.io.Reader(f).header().box()
    rel = Rel(); rel.apply_file(f)
    pl = Plats(); pl.apply_file(f, locations=True); platser += pl.p; print(f, collections.Counter(p[2] for p in pl.p))
    h = H(Grid(b.bottom_left.lon, b.bottom_left.lat, b.top_right.lon, b.top_right.lat), rel); h.apply_file(f, locations=True)
    for i, parts in h.led.items():
        n, k, lang = rel.rel[i]; L = sum(map(km, parts)); ends = collections.Counter(q for p in parts for q in (p[0], p[-1]))
        if L < .4: continue
        led.append({"n": n, "t": k, "km": None if lang else round(L, 1), "rund": sum(v % 2 for v in ends.values()) <= 2 and not lang, "g": [[[round(x, 5), round(y, 5)] for x, y in simp(p)] for p in parts]})
    orter = []
    if os.path.exists(f + ".orter"):
        for l in open(f + ".orter"):
            x, y, n, *t = l.rstrip("\n").split("\t"); orter.append((float(x), float(y), n, 1 if t and t[0] in ("town", "village", "suburb") else 0))
    def ort(p):
        n = sorted((km([p, o[:2]]) * (1 if o[3] else 3), o[2]) for o in orter if abs(o[0] - p[0]) < .06 and abs(o[1] - p[1]) < .035); return n[0][1] if n and n[0][0] < 3.5 else ""
    relnod = {q for i, ps in h.led.items() if rel.rel[i][1] != "mtb" for p in ps for q in p}; extra = set(); nya = []
    kvar = set(h.gen)
    for g, ids in slingor([(i, h.ways[i][2]) for i in h.lys]):
        L = sum(map(km, g)); pts = [q for p in g for q in p]
        if not .8 <= L <= 12 or sum(q in relnod for q in pts) > .25 * len(pts): continue
        v = [h.g.at(*q) for q in pts]
        if not ids & h.gen and sum(1 for x in v if x & 2) < .45 * len(v) or sum(1 for x in v if x & 4) > .4 * len(v): continue
        kvar -= ids
        mid = (sum(q[0] for q in pts) / len(pts), sum(q[1] for q in pts) / len(pts)); o = ort(mid)
        led.append({"n": (o + " elljusspår").strip().capitalize() if not o else o + " elljusspår", "t": "motion", "km": round(L, 1), "rund": True, "g": [[[round(x, 5), round(y, 5)] for x, y in simp(p)] for p in g]}); extra |= ids; nya.append((led[-1]["n"], round(L, 1)))
    # namngivna spår som inte sluter sig till en slinga, grupperade per plats
    kvar = sorted(kvar); hop = []
    for i in kvar:
        p = h.ways[i][2]; tr = [x for x in hop if any(km([a, b]) < .4 for a in (p[0], p[-1], p[len(p) // 2]) for j in x for b in (h.ways[j][2][0], h.ways[j][2][-1], h.ways[j][2][len(h.ways[j][2]) // 2]))]
        hop = [x for x in hop if x not in tr] + [[i] + [j for x in tr for j in x]]
    for x in hop:
        ps = [h.ways[i][2] for i in x]; L = sum(map(km, ps))
        if L < .5: continue
        n = (ort(ps[0][0]) + " motionsspår").strip(); led.append({"n": n[0].upper() + n[1:], "t": "motion", "km": round(L, 1), "rund": False, "g": [[[round(a, 5), round(b, 5)] for a, b in simp(p)] for p in ps]}); extra |= set(x); nya.append((n, round(L, 1)))
    redan = {l["n"].lower() for l in led}
    for n, ids in h.namn.items():
        ps = [h.ways[i][2] for i in ids]; L = sum(map(km, ps))
        if L < .6 or n.lower() in redan: continue
        ends = collections.Counter(q for p in ps for q in (p[0], p[-1])); sp = re.search("elljus|eljus|motion|jogging|löpar", n, re.I)
        led.append({"n": n, "t": "motion" if sp else "vandring", "km": round(L, 1), "rund": sum(v % 2 for v in ends.values()) <= 2 and L < 15, "g": [[[round(x, 5), round(y, 5)] for x, y in simp(p)] for p in ps]}); extra |= set(ids); nya.append((n, round(L, 1)))
    print("nya utan led:", nya); print({k: round(v) for k, v in h.stat.most_common(14)})
    h.ways = [(c, fl | (512 if i in extra else 0), p) for i, (c, fl, p) in enumerate(h.ways)]
    def env(lon, lat):
        v = h.g.at(lon, lat)
        return (128 if v & 4 else 64 if v & 1 else 0) | (256 if v & 2 and not v & 4 else 0)
    for c, fl, p in h.ways:
        # dela vägen där "vid vatten" eller "vid stor väg" ändras, när miljön ändras, och vid rutgränser
        seg = [(tile(a), (16 if near(h.water, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) else 0) | (32 if near(h.loud, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) else 0) | env((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) for a, b in zip(p, p[1:])]
        i = 0
        while i < len(seg):
            j = i
            while j < len(seg) and seg[j] == seg[i]: j += 1
            q = [(round(x * 1e6), round(y * 1e6)) for x, y in p[i:j + 1]]
            row = [c, fl | seg[i][1], q[0][0], q[0][1]]
            for a, b in zip(q, q[1:]): row += [b[0] - a[0], b[1] - a[1]]
            tiles[seg[i][0]].append(row)
            i = j
os.makedirs(OUT, exist_ok=True)
for (y, x), rows in tiles.items():
    with open(f"{OUT}/{y}_{x}.json", "w") as o: json.dump(rows, o, separators=(",", ":"))
json.dump(sorted(f"{y}_{x}" for y, x in tiles), open(f"{OUT}/index.json", "w"))
json.dump(sorted(platser), open(f"{OUT}/platser.json", "w"), separators=(",", ":")); led.sort(key=lambda l: l["n"]); json.dump(led, open(f"{OUT}/leder.json", "w"), separators=(",", ":"), ensure_ascii=False)
print(len(led), "leder:", collections.Counter(l["t"] for l in led))
print(len(tiles), "rutor", sum(map(len, tiles.values())), "vägar")
