"""Prépare la carte des grandes lignes de France (données brutes lues par build_france.ts).

usage : python tools/export_france.py DOSSIER_SOURCES SORTIE.json
Le dossier contient, tels que téléchargés :
  SNCF Réseau et Gares & Connexions (ressources.data.sncf.com, ODbL) : formes-des-lignes-du-rfn, vitesse-maximale-nominale-sur-ligne,
    liste-des-lignes-electrifiees, regime (régime d'exploitation), liste-des-gares (.geojson), freq.json (fréquentation)
  communes.json (geo.api.gouv.fr : nom, code, centre, population, surface), regions.geojson (contours IGN Admin Express, france-geojson)
  land/ (osmdata.openstreetmap.de, terres simplifiées), water.parquet, land_cover2.parquet, segment2.parquet (Overture Maps)
Dépendances : numpy pyarrow rasterio shapely pyshp scipy
"""
import json, math, os, sys, glob, collections
import numpy as np, pyarrow.parquet as pq, rasterio.features, rasterio.transform, scipy.ndimage as nd, shapefile, shapely
from shapely import STRtree
from shapely.geometry import LineString, MultiLineString, Point, Polygon, box, shape
from shapely.ops import linemerge, unary_union

D, OUT = sys.argv[1].rstrip("/") + "/", sys.argv[2]
LON, LAT, HALF, R = 2.2, 46.85, 565_000, 6378137
c = math.cos(math.radians(LAT)); X0 = R * math.radians(LON); my = lambda a: R * np.log(np.tan(np.pi / 4 + np.radians(a) / 2)); Y0 = my(LAT)
fwd = lambda P: np.column_stack([(R * np.radians(np.asarray(P)[:, 0]) - X0) * c, (my(np.asarray(P)[:, 1]) - Y0) * c])
merc = lambda P: np.column_stack([(np.asarray(P)[:, 0] - X0) * c, (np.asarray(P)[:, 1] - Y0) * c])
tr = lambda g: shapely.transform(shapely.force_2d(g), fwd)
geo = lambda n: json.load(open(D + n + ".geojson"))["features"]
BOX = box(-HALF, -HALF, HALF, HALF)
flat = lambda co: [int(round(v)) for p in co for v in p[:2]]
def polys(g, tol, mini):
    o = []
    for p in getattr(g, "geoms", [g]):
        if p.geom_type != "Polygon" or p.area < mini: continue
        q = p.simplify(tol)
        for z in getattr(q, "geoms", [q]):
            if z.geom_type == "Polygon" and not z.is_empty: o.append([flat(z.exterior.coords)] + [flat(h.coords) for h in z.interiors if Polygon(h).area > mini * 1.5])
    return o
def lines(g, tol, mini):
    g = linemerge(g) if g.geom_type == "MultiLineString" else g
    return [flat(l.simplify(tol).coords) for l in getattr(g, "geoms", [g]) if l.geom_type == "LineString" and l.length > mini]

def fond():
    # Pays : la France en clair, les voisins grisés
    fr = unary_union([tr(shape(f["geometry"])).simplify(60).buffer(60, quad_segs=2) for f in geo("regions") if f["properties"]["code"] not in ("01", "02", "03", "04", "06", "94")])

    # Terres et mer
    sh = shapefile.Reader(glob.glob(D + "land/**/*.shp", recursive=True)[0]); mx = lambda lo: R * math.radians(lo)
    bb = [X0 - HALF / c, Y0 - HALF / c, X0 + HALF / c, Y0 + HALF / c]; T = []
    for s in sh.iterShapes(bbox=bb):
        q = shape(s.__geo_interface__)
        for p in getattr(q, "geoms", [q]): T.append(shapely.transform(p, merc).buffer(0))
    land = unary_union(T).intersection(BOX); sea = BOX.difference(land); print("mer", round(sea.area / 1e9), "milliers de km²")
    water = polys(sea.simplify(150), 250, 3e6)

    # Fleuves et lacs
    w = pq.read_table(D + "water.parquet"); G = shapely.from_wkb(w["geometry"].to_pylist()); N = [(n or {}).get("primary") for n in w["names"].to_pylist()]; C = w["class"].to_pylist(); S = w["subtype"].to_pylist()
    BIG = "Seine|La Seine|Loire|La Loire|Garonne|La Garonne|Dordogne|La Dordogne|Rhône|Le Rhône|Rhin|Le Rhin|Rhein|Saône|La Saône|Marne|La Marne|Oise|L'Oise|Aisne|L'Aisne|Somme|La Somme|Moselle|La Moselle|Mosel|Meuse|La Meuse|Yonne|L'Yonne|Allier|L'Allier|Cher|Le Cher|Indre|L'Indre|Vienne|La Vienne|Creuse|La Creuse|Charente|La Charente|Lot|Le Lot|Tarn|Le Tarn|Aveyron|L'Aveyron|Adour|L'Adour|Ariège|L'Ariège|Aude|L'Aude|Hérault|L'Hérault|Ardèche|L'Ardèche|Drôme|La Drôme|Isère|L'Isère|Durance|La Durance|Verdon|Le Verdon|Var|Le Var|Ain|L'Ain|Doubs|Le Doubs|Sarthe|La Sarthe|Mayenne|La Mayenne|Loir|Le Loir|Maine|La Maine|Vilaine|La Vilaine|Orne|L'Orne|Eure|L'Eure|Aube|L'Aube|Escaut|L'Escaut|Ill|L'Ill|Dronne|Isle|L'Isle|Gers|Le Gers|Gave de Pau|Gironde|Blavet|Le Blavet|Aulne|L'Aulne|Sèvre Nantaise|La Sèvre Nantaise|Lys|La Lys|Vézère|La Vézère|Corrèze|La Corrèze|Gard|Gardon|Le Gardon|Arve|L'Arve".split("|")
    iv = collections.defaultdict(list)
    for g, n, k in zip(G, N, C):
        if k == "river" and n: n = n.split(" / ")[0].replace("’", "'"); n in BIG and iv[n.split("'")[-1].removeprefix("La ").removeprefix("Le ")].append(g)
    rivers = []
    for n, L in iv.items():
        m = unary_union([tr(g) for g in L if "Line" in g.geom_type]).intersection(land)
        if not m.is_empty: rivers += lines(m, 120, 4000)
    lakes = [shapely.make_valid(tr(g)).buffer(0) for g, s in zip(G, S) if s in ("lake", "reservoir", "water") and "Polygon" in g.geom_type]
    water += polys(unary_union([g for g in lakes if g.area > 1.5e6]).intersection(land), 120, 1.5e6)
    print("fleuves", len(iv), sum(len(r) for r in rivers) // 2, "points ; eau", len(water), sum(len(r) for p in water for r in p) // 2)

    # Forêts et villes, adoucies sur une trame de 400 m
    t = pq.read_table(D + "land_cover2.parquet"); g = shapely.from_wkb(t["geometry"].to_pylist()); k = np.array(t["subtype"].to_pylist()); n = int(2 * HALF / 400); A = rasterio.transform.from_origin(-HALF, HALF, 400, 400)
    cover = {}
    for kind, mini, seuil in (("forest", 1.6e7, 0.5), ("urban", 2.2e6, 0.34)):
        hi = rasterio.features.rasterize([(tr(x), 1) for x, q in zip(g, k) if q == kind], (n * 2, n * 2), transform=rasterio.transform.from_origin(-HALF, HALF, 200, 200), dtype="uint8")
        lo = nd.gaussian_filter(hi.reshape(n, 2, n, 2).mean((1, 3)).astype("float32"), 1.0 if kind == "forest" else 0.5) > seuil
        P = [shape(s) for s, v in rasterio.features.shapes(lo.astype("uint8"), mask=lo, transform=A) if v]
        o = []
        for p in P:
            if p.area < mini: continue
            o += polys(p.simplify(420).buffer(0), 1, mini)
        cover[kind] = o; print(kind, len(o), sum(len(r) for p in o for r in p) // 2)

    # Autoroutes : les deux chaussées ramenées à une seule
    try:
        s = pq.read_table(D + "segment2.parquet"); g = [tr(x) for x in shapely.from_wkb(s["geometry"].to_pylist())]
        n5 = int(2 * HALF / 125); hi = rasterio.features.rasterize([(x, 1) for x in g], (n5, n5), transform=rasterio.transform.from_origin(-HALF, HALF, 125, 125), all_touched=True, dtype="uint8")
        from skimage.morphology import skeletonize
        sk = skeletonize(nd.binary_closing(hi, iterations=1)); I = {}; 
        ys, xs = np.nonzero(sk); pix = set(zip(ys.tolist(), xs.tolist())); seg = []
        for y, x in pix:
            for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
                if (y + dy, x + dx) in pix and not (dy and dx and ((y, x + dx) in pix or (y + dy, x) in pix)): seg.append(((-HALF + (x + .5) * 125, HALF - (y + .5) * 125), (-HALF + (x + dx + .5) * 125, HALF - (y + dy + .5) * 125)))
        road = lines(MultiLineString(seg), 130, 3000); print("autoroutes", len(road), sum(len(r) for r in road) // 2)
    except FileNotFoundError: road = []; print("sans autoroutes")
    fr = fr.simplify(120).buffer(0); gros = fr.buffer(500, quad_segs=2); plein = unary_union([Polygon(p.exterior) for p in getattr(gros, "geoms", [gros])]).buffer(-500, quad_segs=2) # les étangs côtiers comptent comme de l'eau
    water += polys(plein.difference(fr).intersection(land).buffer(-50, quad_segs=2).buffer(50, quad_segs=2), 150, 4e6); ext = BOX.difference(plein.union(fr).simplify(150).buffer(0)).intersection(land)
    return dict(water=water, rivers=rivers, forest=cover["forest"], urban=cover["urban"], road=road, ailleurs=polys(ext, 200, 2e7))
if not os.path.exists(D + "fond.json"): json.dump(fond(), open(D + "fond.json", "w")) # calcul d'une minute, gardé pour les essais suivants
fd = json.load(open(D + "fond.json"))

# Population par commune, étalée sur son territoire
com = [q for q in json.load(open(D + "communes.json")) if q["codeDepartement" if "codeDepartement" in q else "code"][:2] not in ("97", "98", "2A", "2B") and q.get("centre")]
XY = fwd([q["centre"]["coordinates"] for q in com]); GN = 512; cell = 2 * HALF / GN; pop = np.zeros((GN, GN)); P = [[q["nom"], x, y, q.get("population") or 0, math.sqrt((q.get("surface") or 1000) * 1e4)] for q, (x, y) in zip(com, XY)]
rng = np.random.default_rng(1)
for nom, x, y, p, r in P:
    if not p: continue
    m = min(400, max(1, p // 400)); q = rng.normal(0, r * 0.3, (m, 2)) + (x, y); i = np.clip(((HALF - q[:, 1]) / cell).astype(int), 0, GN - 1); j = np.clip(((q[:, 0] + HALF) / cell).astype(int), 0, GN - 1); np.add.at(pop, (i, j), p / m)
bassin = nd.gaussian_filter(pop, 3); jobs = pop * 0.25 + pop * 0.20 * np.clip((bassin / bassin.mean()) ** 0.35, 0.3, 2.4); jobs *= 27.5e6 / jobs.sum(); print("habitants", round(pop.sum() / 1e6, 1), "M, emplois", round(jobs.sum() / 1e6, 1), "M")
P.sort(key=lambda q: -q[3]); places = []
for nom, x, y, p, r in P:
    if p < 9000: break
    d = min((math.hypot(x - a[1], y - a[2]) for a in places if a[4] > p * 2.2), default=1e9) / 1000 # une banlieue s'efface derrière sa ville
    places.append([nom, int(x), int(y), 0 if p > 190000 or (p > 110000 and d > 60) else 1 if p > 38000 and d > 22 else 2 if p > 9000 and d > 12 else 3, p])

# Gares : les plus fréquentées, espacées selon leur importance
F = {str(r["code_uic_complet"]): (r["total_voyageurs_2025"] or 0, r["nom_gare"]) for r in json.load(open(D + "freq.json"))}; info = {}
for f in geo("liste-des-gares"):
    q = f["properties"]
    if q.get("voyageurs") == "O": info.setdefault(str(q["code_uic"]), q)
S = [[F[u][1], *fwd([[q["x_wgs84"], q["y_wgs84"]]])[0], F[u][0], q["departemen"]] for u, q in info.items() if q.get("x_wgs84") and u in F]
S += [[n, *fwd([[x, y]])[0], v, d] for n, x, y, v, d in (("Paris Montparnasse", 2.3192, 48.8399, 70_170_177, "PARIS"), ("Aéroport Charles de Gaulle 2 TGV", 2.5713, 49.0040, 17_398_864, ""))] # absentes de la liste des gares
NORD = fwd([[2.357, 48.881]])[0]; ecarte = lambda x, y: x + 600 * max(0, 1 - math.hypot(x - NORD[0], y - NORD[1]) / 6000) # les voies de l'Est s'éloignent un peu de celles du Nord, trop proches pour la trame
TETE = {"Paris Gare du Nord": "272000", "Paris Est": "001000", "Paris Gare de Lyon": "830000", "Paris Austerlitz": "570000", "Paris Montparnasse": "420000", "Paris Saint-Lazare": "334000"}; PAR = fwd([[2.345, 48.86]])[0]
BOUT = collections.defaultdict(list)
for f in geo("formes-des-lignes-du-rfn"):
    if f["geometry"] and f["properties"]["code_ligne"] in TETE.values():
        g = tr(shape(f["geometry"])); BOUT[f["properties"]["code_ligne"]] += [p for l in getattr(g, "geoms", [g]) for p in (l.coords[0], l.coords[-1])]
for q in S: # les grandes gares de Paris se placent au bout de leur ligne
    if q[0] in TETE: q[1:3] = min(BOUT[TETE[q[0]]], key=lambda p: math.hypot(p[0] - PAR[0], p[1] - PAR[1]))[:2]; q[1] = ecarte(*q[1:3]) if q[0] == "Paris Est" else q[1]
TOUJOURS = {"Paris Gare du Nord", "Paris Gare de Lyon", "Paris Est", "Paris Montparnasse", "Paris Austerlitz", "Paris Saint-Lazare"}
IDF = {"PARIS", "SEINE-SAINT-DENIS", "HAUTS-DE-SEINE", "VAL-DE-MARNE", "YVELINES", "ESSONNE", "VAL-D'OISE", "SEINE-ET-MARNE"}
GARDE = ("TGV", "Marne-la-Vallée", "Versailles Chantiers", "Lille Europe", "Lyon Perrache", "Melun", "Mantes-la-Jolie", "Saint-Pierre-des-Corps")
S.sort(key=lambda q: -q[3]); sel = []; print([q[0] for q in S[:60]])
for nom, x, y, v, dep in S:
    if dep == "PARIS": ok = nom in TOUJOURS
    elif any(k in nom for k in GARDE): ok = all(math.hypot(x - a, y - b) > 1200 for _, a, b, _ in sel)
    elif dep in IDF: ok = v > 1e5 and all(math.hypot(x - a, y - b) > 26000 for _, a, b, _ in sel)
    else: e = 7500 if v > 1.5e6 else 13000 if v > 4e5 else 21000 if v > 8e4 else 32000 if v > 1.2e4 else 1e9; ok = all(math.hypot(x - a, y - b) > e for _, a, b, _ in sel)
    if ok: sel.append((nom, x, y, v))
print("gares", len(sel), [q[0] for q in sel if "Paris" in q[0] or "TGV" in q[0]])

# Voies : tracé de chaque ligne ouverte, avec vitesses, nombre de voies et électrification relevés tous les 500 m par le constructeur
L = lambda g: [flat(l.simplify(12).coords) for l in getattr(tr(g), "geoms", [tr(g)]) if l.length > 30]
RER = {"981000", "983000", "984000", "979000", "001379"} # traversées souterraines de Paris, sans objet pour les grandes lignes
rails = []; lgv = {f["properties"]["code_ligne"] for f in geo("vitesse-maximale-nominale-sur-ligne") if float(f["properties"].get("v_max") or 0) >= 250}
for f in geo("formes-des-lignes-du-rfn"):
    if f["geometry"] and f["properties"]["mnemo"] == "EXPLOITE" and f["properties"]["code_ligne"] not in RER: rails += [["rail", int(f["properties"]["code_ligne"] in lgv), l, f["properties"]["code_ligne"]] for l in L(shape(f["geometry"]))]
# Des lignes ouvertes manquent au relevé des tracés (interconnexion des LGV, Arcachon…) : le régime d'exploitation les donne
deja = unary_union([LineString(list(zip(r[2][::2], r[2][1::2]))).buffer(250, quad_segs=1) for r in rails]); shapely.prepare(deja); oublis = []
for f in geo("regime"):
    q = f["properties"]
    if not f["geometry"] or q["code_ligne"] in RER or q["code_ligne"] in {"995000", "996000"} or any(k in q["lib_ligne"].lower() for k in ("port de", "voie-mère", "hoverport")): continue
    m = tr(shape(f["geometry"]))
    if deja.contains(m): continue
    m = m.difference(deja.intersection(box(*m.buffer(300).bounds))); m = linemerge(m) if m.geom_type == "MultiLineString" else m
    for l in getattr(m, "geoms", [m]):
        if l.geom_type == "LineString" and l.length > 500: z = "(LGV" in q["lib_ligne"]; oublis.append(["rail", int(z), flat(l.simplify(12).coords), q["code_ligne"]])
print("lignes oubliées", len(oublis), sorted({r[3] for r in oublis})[:60], round(sum(LineString(list(zip(r[2][::2], r[2][1::2]))).length for r in oublis) / 1000), "km"); rails += oublis; LGV = [r for r in oublis if r[1]]
# Les relevés laissent des trous entre tronçons : on relie une extrémité libre à la ligne voisine, ou à la suite de la même ligne
LS = [LineString(list(zip(r[2][::2], r[2][1::2]))) for r in rails]; TR = STRtree(LS); ponts = []
for i, l in enumerate(LS):
    for p in (Point(l.coords[0]), Point(l.coords[-1])):
        if math.hypot(p.x - PAR[0], p.y - PAR[1]) < 5000: continue
        V = [(p.distance(LS[j]), j) for j in TR.query(p.buffer(6000)) if j != i]; d, j = min(V, default=(1e9, 0))
        if d < 2: continue
        if d > (1600 if len(rails[i][2]) > 60 else 260): d, j = min(((p.distance(q), j) for _, j in V if rails[j][3] == rails[i][3] for q in (Point(LS[j].coords[0]), Point(LS[j].coords[-1]))), default=(1e9, 0))
        if d < 3000: q = LS[j].interpolate(LS[j].project(p)); ponts.append(["rail", rails[i][1], flat([p.coords[0], q.coords[0]]), rails[i][3]])
attr_lgv = [[r[3], r[2]] for r in LGV]; print("raccords", len(ponts), sorted(round(math.hypot(r[2][0] - r[2][2], r[2][1] - r[2][3])) for r in ponts)[-12:]); rails += ponts
for r in rails:
    if r[3] == "001000": r[2] = [int(v) for x, y in zip(r[2][::2], r[2][1::2]) for v in (ecarte(x, y), y)]
attr = {"v": [[float(f["properties"]["v_max"]), f["properties"]["code_ligne"], l] for f in geo("vitesse-maximale-nominale-sur-ligne") if f["geometry"] and f["properties"].get("v_max") for l in L(shape(f["geometry"]))],
        "n": [[1 if "unique" in f["properties"]["exploitati"] or "navette" in f["properties"]["exploitati"] else 2, f["properties"]["code_ligne"], l] for f in geo("regime") if f["geometry"] for l in L(shape(f["geometry"]))],
        "e": [[1, f["properties"]["code_ligne"], l] for f in geo("liste-des-lignes-electrifiees") if f["geometry"] for l in L(shape(f["geometry"]))]}
for code, l in attr_lgv: attr["v"].append([270.0, code, l]); attr["e"].append([1, code, l])
for k in "vne":
    for r in attr[k]:
        if r[1] == "001000": r[2] = [int(v) for x, y in zip(r[2][::2], r[2][1::2]) for v in (ecarte(x, y), y)]
air = [("Paris Charles-de-Gaulle", 2.55, 49.01), ("Paris Orly", 2.37, 48.73), ("Nice Côte d’Azur", 7.21, 43.66), ("Lyon Saint-Exupéry", 5.08, 45.72), ("Marseille Provence", 5.22, 43.44), ("Toulouse Blagnac", 1.37, 43.63), ("Bordeaux Mérignac", -0.71, 44.83), ("Nantes Atlantique", -1.61, 47.15), ("Bâle-Mulhouse", 7.53, 47.60), ("Montpellier", 3.96, 43.58), ("Brest Bretagne", -4.42, 48.45), ("Biarritz", -1.53, 43.47), ("Strasbourg Entzheim", 7.63, 48.54), ("Lille Lesquin", 3.10, 50.57), ("Toulon Hyères", 6.15, 43.10), ("Perpignan", 2.87, 42.74), ("Pau", -0.42, 43.38), ("Clermont-Ferrand", 3.16, 45.79), ("Rennes", -1.73, 48.07), ("Caen", -0.45, 49.17)]
raw = dict(id="france", name="France", area="Grandes lignes", lon=LON, lat=LAT, half=HALF, rails=rails, attr=attr, stations=[[a, int(x), int(y), "rail"] for a, x, y, _ in sel], freq={a: v for a, _, _, v in sel}, places=places, gridN=GN, pop=[int(v) for v in np.round(pop).ravel()], jobs=[int(v) for v in np.round(jobs).ravel()], airports=[[a, *map(int, fwd([[x, y]])[0])] for a, x, y in air], water=fd["water"], rivers=fd["rivers"], forest=fd["forest"], urban=fd["urban"], roads={"motorway": fd["road"]}, ailleurs=fd["ailleurs"])
json.dump(raw, open(OUT, "w"), ensure_ascii=False, separators=(",", ":")); print("écrit", OUT, "voies", len(rails), "lieux", len(places), [sum(p[3] == i for p in places) for i in range(4)])
