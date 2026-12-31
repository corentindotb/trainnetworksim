"""Télécharge les données Overture Maps et HRSL utiles à chaque région préparée.

usage : python tools/fetch_overture.py DOSSIER_CACHE [id_region ...]
Dépendances : pyarrow numpy rasterio shapely
"""
import json, math, os, pickle, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import pyarrow as pa, pyarrow.compute as pc, pyarrow.fs as fs, pyarrow.parquet as pq

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = sys.argv[1]
WANT = set(sys.argv[2:])
HALF = 50_000
RELEASE = os.environ.get("OVERTURE_RELEASE", "2026-12-16.0")
CA = os.environ.get("AWS_CA_BUNDLE") or os.environ.get("SSL_CERT_FILE") or os.environ.get("REQUESTS_CA_BUNDLE")
os.makedirs(CACHE, exist_ok=True)
S3 = fs.S3FileSystem(anonymous=True, region="us-west-2", **({"tls_ca_file_path": CA} if CA else {}))
ROOT = f"overturemaps-us-west-2/release/{RELEASE}/"

LAYERS = {
    "segment": ("theme=transportation/type=segment", ["id", "subtype", "class", "names", "rail_flags", "geometry"],
                lambda t: pc.or_(pc.equal(t["subtype"], "rail"), pc.is_in(t["class"], pa.array(["motorway", "trunk", "primary", "secondary"])))),
    "street": ("theme=transportation/type=segment", ["class", "geometry"],
               lambda t: pc.is_in(t["class"], pa.array(["tertiary", "residential", "unclassified", "living_street"]))),
    "water": ("theme=base/type=water", ["subtype", "class", "names", "geometry"], None),
    "land_cover": ("theme=base/type=land_cover", ["subtype", "cartography", "geometry"],
                   lambda t: pc.is_in(t["subtype"], pa.array(["forest", "urban"]))),
    "land_use": ("theme=base/type=land_use", ["subtype", "class", "names", "geometry"],
                 lambda t: pc.is_in(t["class"], pa.array(["industrial", "commercial", "retail", "airport", "aerodrome", "university", "hospital"]))),
    "infrastructure": ("theme=base/type=infrastructure", ["subtype", "class", "names", "source_tags", "geometry"],
                       lambda t: pc.is_in(t["subtype"], pa.array(["transit", "airport"]))),
    "place": ("theme=places/type=place", ["confidence", "geometry"], lambda t: pc.greater(t["confidence"], 0.6)),
    "division": ("theme=divisions/type=division", ["subtype", "class", "names", "population", "country", "geometry"], None),
}

def footer_index(layer):
    if layer == "street":
        layer = "segment"
    p = os.path.join(CACHE, f"idx_{RELEASE}_{layer}.pkl")
    if os.path.exists(p):
        return pickle.load(open(p, "rb"))
    files = [f.path for f in S3.get_file_info(fs.FileSelector(ROOT + LAYERS[layer][0]))]
    def one(path):
        md = pq.ParquetFile(S3.open_input_file(path)).metadata
        cols = {md.row_group(0).column(i).path_in_schema: i for i in range(md.num_columns)}
        out = []
        for g in range(md.num_row_groups):
            rg = md.row_group(g)
            st = lambda c: rg.column(cols["bbox." + c]).statistics
            out.append((path, g, st("xmin").min, st("ymin").min, st("xmax").max, st("ymax").max))
        return out
    with ThreadPoolExecutor(24) as ex:
        idx = [r for l in ex.map(one, files) for r in l]
    pickle.dump(idx, open(p, "wb"))
    return idx

def bounds(r):
    dlat = HALF / 111_320
    dlon = HALF / (111_320 * math.cos(math.radians(r["lat"])))
    return r["lon"] - dlon, r["lat"] - dlat, r["lon"] + dlon, r["lat"] + dlat

def fetch(layer, r):
    out = os.path.join(CACHE, f"{r['id']}_{layer}.parquet")
    if os.path.exists(out):
        return
    x0, y0, x1, y1 = bounds(r)
    _, cols, flt = LAYERS[layer]
    todo = [i for i in footer_index(layer) if i[2] <= x1 and i[4] >= x0 and i[3] <= y1 and i[5] >= y0]
    def one(i):
        f = pq.ParquetFile(S3.open_input_file(i[0], ), pre_buffer=True)
        t = f.read_row_group(i[1], columns=cols + ["bbox"])
        b = t["bbox"].combine_chunks()
        m = pc.and_(pc.and_(pc.less_equal(b.field("xmin"), x1), pc.greater_equal(b.field("xmax"), x0)),
                    pc.and_(pc.less_equal(b.field("ymin"), y1), pc.greater_equal(b.field("ymax"), y0)))
        t = t.filter(m)
        if flt and t.num_rows:
            t = t.filter(flt(t))
        return t.drop_columns(["bbox"])
    with ThreadPoolExecutor(6) as ex:
        parts = list(ex.map(one, todo))
    t = pa.concat_tables(parts, promote_options="permissive")
    pq.write_table(t, out)
    print(r["id"], layer, len(todo), "groupes", t.num_rows, "objets", flush=True)

def population(r):
    out = os.path.join(CACHE, f"{r['id']}_pop.npz")
    if os.path.exists(out):
        return
    import rasterio
    from rasterio.windows import from_bounds
    if CA:
        os.environ["CURL_CA_BUNDLE"] = CA
    url = "/vsicurl/https://dataforgood-fb-data.s3.amazonaws.com/hrsl-cogs/hrsl_general/hrsl_general-latest.vrt"
    x0, y0, x1, y1 = bounds(r)
    with rasterio.open(url) as d:
        a = d.read(1, window=from_bounds(x0, y0, x1, y1, d.transform))
    a = np.where(np.isfinite(a) & (a > 0), a, 0)
    n = 400  # cellules de 250 m
    h, w = a.shape
    yi = (np.arange(h) * n // h); xi = (np.arange(w) * n // w)
    g = np.zeros((n, n)); np.add.at(g, (yi[:, None], xi[None, :]), a)
    np.savez_compressed(out, g=g)
    print(r["id"], "population", int(g.sum()), flush=True)

if __name__ == "__main__":
    regs = [r for r in json.load(open(os.path.join(HERE, "regions.json"))) if not WANT or r["id"] in WANT]
    for r in regs:
        population(r)
        for l in LAYERS:
            fetch(l, r)
