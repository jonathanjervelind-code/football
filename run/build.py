"""Gör kartdata till små rutor (0.05 x 0.1 grader) som appen laddar vid behov.
python build.py ut_mapp fil1.osm.pbf [fil2 ...]"""
import sys, json, math, os, re, collections
import osmium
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
class H(osmium.SimpleHandler):
    def __init__(s):
        super().__init__(); s.water = set(); s.loud = set(); s.ways = []
    def pts(s, nodes): return [(n.lon, n.lat) for n in nodes if n.location.valid()]
    def way(s, w):
        t = w.tags; h = t.get("highway", "").replace("_link", "")
        if t.get("natural") in ("coastline", "water") or t.get("waterway") == "river": line(s.water, s.pts(w.nodes))
        if not h: return
        if h in BIGROAD: line(s.loud, s.pts(w.nodes))
        if h not in CLS or t.get("area") == "yes": return
        if t.get("access") in ("private", "no") and t.get("foot") not in ("yes", "designated", "permissive"): return
        if t.get("foot") in ("no", "private", "use_sidepath"): return
        if t.get("footway") == "sidewalk" and t.get("access") == "private": return
        sf = t.get("surface", "")
        walk = any(t.get(k) in ("both", "left", "right", "yes") for k in ("sidewalk", "sidewalk:both", "sidewalk:left", "sidewalk:right"))
        f = (1 if SOFT.search(sf) or (not sf and h in ("path", "track")) else 0) | (2 if t.get("lit") == "yes" else 0) | (4 if walk else 0) | (8 if t.get("footway") == "crossing" or t.get("cycleway") == "crossing" else 0)
        p = s.pts(w.nodes)
        if len(p) > 1: s.ways.append((CLS[h], f, p))
    def area(s, a):
        if a.tags.get("natural") == "water":
            for r in a.outer_rings(): line(s.water, s.pts(r))
tiles = collections.defaultdict(list)
for f in FILES:
    h = H(); h.apply_file(f, locations=True)
    for c, fl, p in h.ways:
        # dela vägen där "vid vatten" eller "vid stor väg" ändras, och vid rutgränser
        seg = [(tile(a), (16 if near(h.water, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) else 0) | (32 if near(h.loud, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) else 0)) for a, b in zip(p, p[1:])]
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
print(len(tiles), "rutor", sum(map(len, tiles.values())), "vägar")
