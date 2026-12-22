"""Step 1. Turn 3.7 million sales into prices per area, year and home type.

Reads   london_property_data.parquet      the cleaned output of data_pipeline.ipynb
        OS Code-Point Open                free postcode coordinates, downloaded on first run
Writes  cache/prices.npz                  medians and sale counts
        cache/prices_meta.json            borough names, postcode districts, search index

Run:  python prices.py
"""
import glob
import json
import urllib.request
import zipfile

import h3
import numpy as np
import pandas as pd
import pyarrow.parquet as pq
from pyproj import Transformer

from common import CACHE, INNER, PARQUET, TYPES, YEARS

CODE_POINT = "https://api.os.uk/downloads/v1/products/CodePointOpen/downloads?area=GB&format=CSV&redirect"
FIRST, LAST, NY = YEARS[0], YEARS[-1], len(YEARS)
HEX_LEVEL = 8                                            # hexagons of about two thirds of a square kilometre


def postcode_coordinates():
    folder = CACHE / "codepoint"
    if not folder.exists():
        print("Downloading postcode coordinates from Ordnance Survey")
        CACHE.mkdir(exist_ok=True)
        urllib.request.urlretrieve(CODE_POINT, CACHE / "codepoint.zip")
        zipfile.ZipFile(CACHE / "codepoint.zip").extractall(folder)
    files = glob.glob(str(folder / "Data" / "CSV" / "*.csv"))
    cp = pd.concat([pd.read_csv(f, header=None, usecols=[0, 1, 2, 3], names=["pc", "quality", "e", "n"]) for f in files])
    cp["key"] = cp.pc.str.replace(" ", "")
    return cp[cp.quality < 90].drop_duplicates("key")    # 90 means "no coordinates"


def load_sales():
    """Text columns are read as categories, which keeps 3.7M rows in about 200 MB of memory."""
    text = ["postcode", "borough", "property_type_label", "old_new"]
    df = pq.read_table(PARQUET, columns=["price", "year", *text], read_dictionary=text).to_pandas()
    df = df.rename(columns={"property_type_label": "type"})
    return df.astype({"price": "int32", "year": "int16", "postcode": "category", "borough": "category",
                      "type": "category", "old_new": "category"})


def locate(df):
    """Give every sale a coordinate, a hexagon and a postcode district.

    The join runs on the 135,000 distinct postcodes, not on 3.7 million rows.
    """
    pcs = pd.DataFrame({"postcode": df.postcode.cat.categories.astype(str)})
    pcs["key"] = pcs.postcode.str.replace(" ", "")
    pcs = pcs.merge(postcode_coordinates()[["key", "e", "n"]], on="key", how="left")
    ok = pcs.e.notna()
    lon, lat = Transformer.from_crs(27700, 4326, always_xy=True).transform(pcs.e[ok].values, pcs.n[ok].values)
    pcs.loc[ok, "hex"] = [h3.latlng_to_cell(a, b, HEX_LEVEL) for a, b in zip(lat, lon)]
    pcs["district"] = pcs.postcode.str.split(" ").str[0]
    pcs["sector"] = pcs.postcode.str.extract(r"^([A-Z]{1,2}\d[A-Z\d]? \d)", expand=False)

    code = df.postcode.cat.codes.values                  # -1 where a sale has no postcode
    found = (code >= 0) & ok.values[np.maximum(code, 0)]
    print(f"Matched {found.mean():.2%} of {len(df):,} sales to a location")
    m = df[found & df.year.between(FIRST, LAST).values].copy()
    code = m.postcode.cat.codes.values
    for c in ["hex", "district", "sector"]:
        m[c] = pd.Categorical(pcs[c]).take(code)
    m["e"], m["n"] = pcs.e.values[code].astype("int32"), pcs.n.values[code].astype("int32")
    return m


def cube(frame, group, labels):
    """Median price and sale count, each shaped (home types, groups, years)."""
    med = np.zeros((len(TYPES), len(labels), NY))
    cnt = np.zeros_like(med, dtype="uint32")
    row = {g: i for i, g in enumerate(labels)}
    for t, name in enumerate(TYPES):
        f = frame if name == "All" else frame[frame.type == name]
        g = f.groupby([group, "year"], observed=True).price.agg(["median", "size"]).reset_index()
        i = g[group].astype(object).map(row).values.astype(int)
        med[t, i, g.year.values - FIRST] = g["median"].values
        cnt[t, i, g.year.values - FIRST] = g["size"].values
    return med, cnt


def most_common(m, col):
    """The borough or district that most sales in each hexagon belong to."""
    g = m.groupby(["hex", col], observed=True).size().reset_index(name="c").sort_values("c")
    return g.drop_duplicates("hex", keep="last").set_index("hex")[col]


def districts_by_borough(m):
    g = m.groupby(["borough", "district", "year"], observed=True).price.agg(["median", "size"]).reset_index()
    out = {}
    for (borough, district), rows in g.groupby(["borough", "district"], observed=True):
        if rows["size"].sum() < 1500:                    # skip slivers of a neighbouring district
            continue
        med, cnt = [0] * NY, [0] * NY
        for y, p, n in zip(rows.year, rows["median"], rows["size"]):
            med[y - FIRST], cnt[y - FIRST] = float(p), int(n)
        out.setdefault(borough, {})[district] = [med, cnt]
    return out


def search_index(m):
    out = {}
    for col, least in [("sector", 30), ("district", 100)]:
        g = m.dropna(subset=[col]).groupby(col, observed=True).agg(e=("e", "median"), n=("n", "median"), c=("e", "size"))
        out |= {k: [int(r.e), int(r.n)] for k, r in g[g.c >= least].iterrows()}
    return out


def building_prices(m):
    """Inner London only: a five-year rolling median and first new-build year for each sale location."""
    q = m[m.e.between(INNER[0], INNER[2]) & m.n.between(INNER[1], INNER[3])].copy()
    q["loc"] = q.groupby(["e", "n"]).ngroup()
    info = q.groupby("loc").agg(e=("e", "first"), n=("n", "first"), sales=("price", "size"))
    size = len(info)

    postcodes = [[] for _ in range(size)]                # tall buildings often hold several postcodes
    pairs = q[["loc", "postcode"]].drop_duplicates().astype({"postcode": str}).sort_values("postcode")
    for loc, pc in pairs.itertuples(index=False):
        postcodes[loc].append(pc)

    med, cnt = np.zeros((size, NY)), np.zeros((size, NY), "uint16")
    for i, y in enumerate(YEARS):
        g = q[q.year.between(y - 4, y)].groupby("loc").price.agg(["median", "size"])
        med[g.index, i], cnt[g.index, i] = g["median"], g["size"]

    # A site is "new" when it has at least 8 new-build sales and almost no sales before them
    def per_year(flag):
        g = q[q.old_new == flag].groupby(["loc", "year"]).size().unstack(fill_value=0)
        return g.reindex(index=range(size), columns=YEARS, fill_value=0).values
    new, old = per_year("Y"), per_year("N")
    birth = np.zeros(size, "uint16")
    for loc in np.flatnonzero(new.sum(1) >= 8):
        row = new[loc]
        first = int(np.argmax(row >= 3)) if (row >= 3).any() else int(np.argmax(row > 0))
        if old[loc, :first].sum() <= 2:
            birth[loc] = YEARS[first]
    print(f"{size:,} sale locations in inner London, {np.count_nonzero(birth):,} of them new-build sites")
    return dict(rmed=med, rcnt=cnt, birth=birth, le=info.e.values, ln=info.n.values, ls=info.sales.values), postcodes


if __name__ == "__main__":
    sales = load_sales()
    every = sales[sales.year.between(FIRST, LAST)]       # borough and London totals use every sale
    m = locate(sales)
    hexes, boroughs = sorted(m.hex.astype(object).unique()), sorted(every.borough.astype(object).unique())
    hmed, hcnt = cube(m, "hex", hexes)
    bmed, bcnt = cube(every, "borough", boroughs)
    lmed, lcnt = cube(every.assign(london="London"), "london", ["London"])
    hex_borough, hex_district = most_common(m, "borough"), most_common(m, "district")
    places, postcodes = building_prices(m)

    CACHE.mkdir(exist_ok=True)
    np.savez_compressed(CACHE / "prices.npz", hmed=hmed, hcnt=hcnt, bmed=bmed, bcnt=bcnt, lmed=lmed, lcnt=lcnt, **places)
    json.dump(dict(hexes=hexes, hb=[boroughs.index(hex_borough[h]) for h in hexes], hd=[hex_district[h] for h in hexes],
                   boroughs=boroughs, districts=districts_by_borough(m), search=search_index(m), pcs=postcodes),
              open(CACHE / "prices_meta.json", "w"))
    print(f"London median: £{lmed[0, 0, 0]:,.0f} in {FIRST}, £{lmed[0, 0, -1]:,.0f} in {LAST}")
