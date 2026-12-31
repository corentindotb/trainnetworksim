"""Convertit le cache Overture/HRSL en « région brute » (mètres locaux) lue par build_regions.ts.

usage : python tools/export_raw.py DOSSIER_CACHE DOSSIER_SORTIE [id_region ...] [--fret]
"""
import json, math, os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np, pyarrow.parquet as pq, shapely
from shapely import wkb
from shapely.geometry import box
from shapely.ops import linemerge, unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ONLY_FRET = "--fret" in sys.argv; sys.argv = [a for a in sys.argv if a != "--fret"]
CACHE, OUT, WANT = sys.argv[1], sys.argv[2], set(sys.argv[3:])
HALF, N = 50_000, 400
R = 6378137.0

# Sites de fret : zones industrielles nommées du relevé, classées d'après leur nom.
KINDS = [
    ("", r"solaire|photovolt|nucl[ée]aire|cern\b|a[ée]rodrome|essais|spatia|campus|technop|inra|autodrome|ancienne|commercial|d[ée]charge|cadarache|chantiers navals|belchamp|artisanal|stockage souterrain|poste [ée]lectrique|a[ée]rospatial|airbus|dassault|ariane|thales|novartis|sanofi"),
    ("raffinerie", r"raffin|p[ée]trol|pétroch|petroineos|fluxel|elengy|m[ée]thanier|spmr|totalenergies|rhone energies|dock des p"),
    ("siderurgie", r"arcelor|mittal|acier|constellium|marcegaglia|ugitech|fonderie|m[ée]tallurg|isbergues|alt[ée]o"),
    ("auto", r"stellantis|renault|peugeot|citro[ëe]n|mercedes|gefco|walon|stva|automobile"),
    ("chimie", r"chimi|chem\b|chemie|arkema|kem ?one|basf|lyondell|ineos|yara|nobelsport|firmenich|schweizerhalle|michelin|snf\b|dow\b|adisseo"),
    ("agro", r"sucrerie|brasserie|laiti|roquette|coop[ée]rative|silo|c[ée]r[ée]al|minoterie|agropole|agroparc|eaux min|corteva|agropolia|march[ée] gare|cooperl|volailles"),
    ("materiaux", r"ciment|calcia|vicat|lafarge|carri[èe]re|brique|scierie|papet|papier|granulat|tuilerie|placo|gascogne bois|schotter|kiesw|verrerie|euroglas|smurfit|georgia pacific|lingenheld|sablière"),
    ("port", r"\bport\b|portuaire|hafen|cheviré|terminal"),
    ("logistique", r"logisti|\bfret\b|cargo|\bcrt\b|eurocentre|multimodal|distriport|e-valley|clésud|chesnes|distribution|autoroute ferroviaire|centr'alp|actipole|artois"),
]
def sites(r, geom, name, inside, rows, rails):
    import re
    from shapely import STRtree, LineString
    tree = STRtree([LineString(np.array(q[2]).reshape(-1, 2)) for q in rails if q[0] == "rail"]); out = []
    for x in rows("land_use"):
        n = name(x).split(" (")[0].split(" - ")[0].strip()
        if x["class"] != "industrial" or not n or len(n) > 48: continue
        g = geom(x); c = g.centroid; ha = g.area / 1e4
        k = next((k for k, m in KINDS if re.search(m, n, re.I)), "zone")
        if not k or not inside(c) or ha < (45 if k == "zone" else 15 if k == "logistique" else 8): continue
        out.append([n[0].upper() + n[1:], k, int(c.x), int(c.y), int(ha)])
    out.sort(key=lambda q: -q[4] * (0.35 if q[1] == "zone" else 1)); keep = []
    for q in out:
        d = tree.query_nearest(shapely.Point(q[2], q[3]), return_distance=True)[1]
        if not len(d) or d[0] > 3500 or any(math.hypot(o[2] - q[2], o[3] - q[3]) < (2500 if o[1] == q[1] or o[0] == q[0] else 1200) for o in keep): continue
        if sum(o[1] == q[1] for o in keep) >= (5 if q[1] in ("zone", "logistique") else 4) or sum(o[0] == q[0] for o in keep): continue
        keep.append(q)
        if len(keep) >= 22: break
    return keep

def exporter(r):
    c0 = math.cos(math.radians(r["lat"]))
    my = lambda lat: R * np.log(np.tan(np.pi / 4 + np.radians(lat) / 2))
    x0, y0 = R * math.radians(r["lon"]), my(r["lat"])
    proj = lambda a: np.column_stack(((R * np.radians(a[:, 0]) - x0) * c0, (my(a[:, 1]) - y0) * c0))
    rows = lambda l: pq.read_table(f"{CACHE}/{r['id']}_{l}.parquet").to_pylist()
    geom = lambda x: shapely.transform(wkb.loads(x["geometry"]), proj)
    name = lambda x: (x["names"] or {}).get("primary") or ""
    frame = box(-HALF, -HALF, HALF, HALF)
    inside = lambda p: abs(p.x) < HALF and abs(p.y) < HALF
    flat = lambda co: [int(round(v)) for p in co for v in p[:2]]

    def lines(g):
        return [q for q in getattr(g, "geoms", [g]) if q.geom_type == "LineString" and q.length > 1]
    def polys(gs, tol, amin):
        out = []
        u = unary_union([g.buffer(0).intersection(frame) for g in gs if g.intersects(frame)])
        for p in getattr(u, "geoms", [u]):
            if p.geom_type != "Polygon" or p.area < amin: continue
            s = p.simplify(tol)
            if s.geom_type != "Polygon" or s.is_empty: continue
            out.append([flat(s.exterior.coords)] + [flat(i.coords) for i in s.interiors if shapely.Polygon(i).area > amin])
        return out

    rails, roads = [], {}
    for x in rows("segment"):
        if x["subtype"] == "rail":
            fl = {v for f in (x["rail_flags"] or []) for v in f["values"]}
            if fl & {"is_disused", "is_abandoned", "is_under_construction"}: continue
            kind = {"standard_gauge": "rail", "narrow_gauge": "rail", "tram": "tram", "light_rail": "tram", "subway": "metro"}.get(x["class"])
            if not kind: continue
            lgv = "LGV" in name(x) or "grande vitesse" in name(x).lower()
            for l in lines(geom(x).intersection(frame)):
                rails.append([kind, 1 if lgv else 0, flat(l.coords)])
        else:
            roads.setdefault(x["class"], []).append(geom(x))
    rd = {}
    for k, gs in roads.items():
        m = linemerge([l for g in gs for l in lines(g)])
        m = [l.simplify(12 if k != "secondary" else 18) for g in lines(m) for l in lines(g.intersection(frame))]
        rd[k] = [flat(l.coords) for l in m if l.length > (60 if k != "secondary" else 250)]

    # rues : tertiaires partout, dessertes locales seulement au cœur de la région
    ter, loc = [], []
    for x in rows("street"):
        g = geom(x)
        if x["class"] == "tertiary": ter += lines(g.intersection(frame))
        else:
            c = g.centroid
            if math.hypot(c.x, c.y) < 14_000: loc += lines(g)
    for k, gs, tol, mn in (("tertiary", ter, 15, 200), ("local", loc, 7, 70)):
        m = linemerge(gs) if gs else None
        rd[k] = [flat(l.simplify(tol).coords) for l in (lines(m) if m else []) if l.length > mn]

    fret = sites(r, geom, name, inside, rows, rails)
    if ONLY_FRET: # complète une région déjà exportée
        p = f"{OUT}/{r['id']}.json"; o = json.load(open(p)); o["fret"] = fret; json.dump(o, open(p, "w"), ensure_ascii=False, separators=(",", ":"))
        return (r["id"], [f"{q[0]} ({q[1]}, {q[4]} ha)" for q in fret])

    st = []
    for x in rows("infrastructure"):
        k = x["class"]
        if k not in ("railway_station", "railway_halt", "subway_station", "stop_position"): continue
        g = dict(x["source_tags"] or [])
        p = geom(x).centroid
        if not inside(p) or not name(x): continue
        sig = any(("uic" in q or "gtfs" in q or "resarail" in q) for q in g) or g.get("train") == "yes"
        if k == "subway_station" or g.get("station") == "subway": st.append([name(x), int(p.x), int(p.y), "metro"])
        elif k == "stop_position":
            if g.get("railway") == "tram_stop" or (g.get("tram") == "yes" and g.get("railway") == "stop"): st.append([name(x), int(p.x), int(p.y), "tram"])
        elif g.get("tram") == "yes" and g.get("train") != "yes": st.append([name(x), int(p.x), int(p.y), "tram"])
        elif sig and g.get("station") not in ("miniature", "funicular"): st.append([name(x), int(p.x), int(p.y), "rail"])

    rank = {"city": 0, "town": 1, "village": 2, "hamlet": 4}
    places = []
    for x in rows("division"):
        p = geom(x)
        if not inside(p) or not name(x): continue
        if x["subtype"] == "locality": 
            k = rank.get(x["class"], 2 if x["population"] else 9)
            if k == 9: continue
        elif x["subtype"] in ("macrohood", "neighborhood", "borough"): k = 3
        else: continue
        places.append([name(x), int(p.x), int(p.y), k, x["population"] or 0])

    pop = np.load(f"{CACHE}/{r['id']}_pop.npz")["g"]
    cell = 2 * HALF / N
    def grid(xy):
        g = np.zeros((N, N))
        i = ((HALF - xy[:, 1]) / cell).astype(int); j = ((xy[:, 0] + HALF) / cell).astype(int)
        m = (i >= 0) & (j >= 0) & (i < N) & (j < N)
        np.add.at(g, (i[m], j[m]), 1); return g
    pts = np.array([geom(x).coords[0] for x in rows("place")])
    poi = grid(pts)
    use = rows("land_use")
    ind = np.zeros((N, N))
    for x in use:
        if x["class"] not in ("industrial", "commercial", "retail"): continue
        g = geom(x)
        if g.geom_type not in ("Polygon", "MultiPolygon"): continue
        a, b, c, d = g.bounds
        q = np.array([(u, v) for u in np.arange(a + 60, c + 60, 125) for v in np.arange(b + 60, d + 60, 125)])
        if len(q): q = q[shapely.contains_xy(g, q[:, 0], q[:, 1])]
        if len(q): ind += grid(q)
    jobs = 0.42 * pop.sum() * (0.72 * poi / max(1, poi.sum()) + 0.28 * ind / max(1, ind.sum()))
    airports = [[name(x), int(geom(x).centroid.x), int(geom(x).centroid.y)] for x in rows("infrastructure")
                if x["class"] in ("international_airport", "regional_airport", "airport") and name(x) and inside(geom(x).centroid)]

    wat, riv = [], []
    for x in rows("water"):
        t = wkb.loads(x["geometry"]).geom_type
        if "Polygon" in t:
            if x["class"] in ("swimming_pool", "wastewater", "fountain"): continue
            g = geom(x)
            if g.area > 6000: wat.append(g)
        elif "Line" in t and x["class"] in ("river", "canal"): riv += lines(geom(x).intersection(frame))
    lc = [x for x in rows("land_cover") if x["cartography"]["min_zoom"] == 8]
    lay = lambda s: [geom(x) for x in lc if x["subtype"] == s]
    rv = [flat(l.simplify(12).coords) for l in lines(linemerge(riv)) if l.length > 1500]
    o = dict(id=r["id"], name=r["name"], area=r["area"], lon=r["lon"], lat=r["lat"], half=HALF, rails=rails, stations=st, places=places,
             gridN=N, pop=[int(round(v)) for v in pop.ravel()], jobs=[int(round(v)) for v in jobs.ravel()], airports=airports,
             water=polys(wat, 10, 10_000), rivers=rv, fret=fret, forest=polys(lay("forest"), 45, 90_000), urban=polys(lay("urban"), 35, 60_000), roads=rd)
    os.makedirs(OUT, exist_ok=True)
    p = f"{OUT}/{r['id']}.json"
    json.dump(o, open(p, "w"), ensure_ascii=False, separators=(",", ":"))
    return (r["id"], os.path.getsize(p) // 1000, {k: len(v) if hasattr(v, "__len__") else v for k, v in o.items() if k not in ("pop", "jobs")}, {k: len(v) for k, v in rd.items()})

if __name__ == "__main__":
    regs = [r for r in json.load(open(os.path.join(HERE, "regions.json"))) if not WANT or r["id"] in WANT]
    with ProcessPoolExecutor(4) as ex:
        for z in ex.map(exporter, regs): print(*z, flush=True)
