"""Step 3. Join prices to the map and write the files the browser loads.

Reads   cache/ (from prices.py and map_tiles.py) and the borough outlines
Writes  frontend/public/data/london.json and one file per place

Run:  python build_model.py
"""
import json
import pickle

import h3
import numpy as np
import shapely
from pyproj import Transformer
from shapely.geometry import LineString, Point, box, shape
from shapely.ops import nearest_points, unary_union
from shapely.strtree import STRtree

from common import BOROUGHS, CACHE, HALF, ORIGIN, PLACES, Pack, polygons, triangulate

TO_GRID = Transformer.from_crs(4326, 27700, always_xy=True)
ROADS = {"motorway": 18, "trunk": 17, "primary": 15, "secondary": 13, "tertiary": 10, "minor": 7}    # width in metres
MATCH = 20                                               # a building takes a price from a postcode within 20 m


def mesh(points, triangles, shapes):
    """Several polygons joined into one list of points and one list of triangles."""
    count = 0
    for p in shapes:
        v, t, _ = triangulate(p)
        points.append(v)
        triangles.append(t + count)
        count += len(v)
    return np.concatenate(points), np.concatenate(triangles).astype("uint32")


# ---------- all of London ----------

def london(prices, meta):
    cx, cy = ORIGIN
    grid = lambda g: shapely.transform(g, lambda a: np.c_[TO_GRID.transform(a[:, 0], a[:, 1])])
    outlines = {f["properties"]["name"]: grid(shape(f["geometry"]).buffer(0)) for f in json.load(open(BOROUGHS))["features"]}
    city = unary_union([b.buffer(5) for b in outlines.values()]).simplify(35)

    # The Thames is widened a little so it can be seen from 100 km up
    rivers = unary_union([g for g in polygons(unary_union(pickle.load(open(CACHE / "water.pkl", "rb"))).intersection(city)) if g.area > 60000])
    rivers = unary_union([g for g in polygons(rivers.buffer(110).intersection(city)) if g.area > 1.2e6])
    thames = max(polygons(rivers), key=lambda g: g.area)
    land = unary_union([p for p in polygons(city.difference(rivers).simplify(12)) if p.area > 40000])
    estuary = city.buffer(1500).buffer(-1500).intersection(box(531000, 173500, 554600, 184500))
    water = unary_union([estuary, rivers])

    keep, centres, turn = [], [], []
    for i, h in enumerate(meta["hexes"]):
        corners = np.array([TO_GRID.transform(lon, lat) for lat, lon in h3.cell_to_boundary(h)])
        c = corners.mean(0)
        if not city.contains(Point(c)):
            continue
        v = corners - c
        turn.append(np.angle(np.exp(6j * np.arctan2(v[:, 1], v[:, 0])).mean()) / 6)
        if thames.distance(Point(c)) < 330:              # nudge columns off the river, onto their own bank
            for _ in range(3):
                q = nearest_points(thames.boundary, Point(c))[0]
                q = np.array([q.x, q.y])
                away = (c - q) / (np.hypot(*(c - q)) + 1e-6)
                c = q - away * 330 if thames.contains(Point(c)) else q + away * 330
                if thames.distance(Point(c)) >= 300:
                    break
        keep.append(i)
        centres.append(c)
    print(f"{len(keep):,} hexagons")

    pack = Pack()
    pack.add("c", np.round(np.array(centres) - ORIGIN).astype("int32"))
    pack.add("rot", np.array(turn, "float32"))
    pack.add("hb", np.array([meta["hb"][i] for i in keep], "uint8"))
    pack.add("hmed", np.round(prices["hmed"][:, keep]).astype("uint32"))
    pack.add("hcnt", np.minimum(prices["hcnt"][:, keep], 65535).astype("uint16"))
    for name, area in [("land", land), ("water", water)]:
        v, t = mesh([], [], polygons(area))
        pack.add(name + "P", np.round(v - ORIGIN).astype("int32"))
        pack.add(name + "I", t)
    segments = lambda ring: np.concatenate([np.array(ring.coords)[:-1], np.array(ring.coords)[1:]], 1)
    edge = np.concatenate([segments(r) for p in polygons(land) for r in [p.exterior, *p.interiors]])
    pack.add("edge", np.round(edge - [cx, cy, cx, cy]).astype("int32"))
    lines = np.concatenate([segments(p.exterior) for b in outlines.values() for p in polygons(b.simplify(30))])
    middle = shapely.points((lines[:, 0] + lines[:, 2]) / 2, (lines[:, 1] + lines[:, 3]) / 2)
    inside = shapely.contains(city.buffer(-160).difference(rivers.buffer(20)), middle)
    pack.add("bline", np.round(lines[inside] - [cx, cy, cx, cy]).astype("int32"))

    short = {"City Of London": "City of London", "City Of Westminster": "Westminster"}
    names = [short.get(b, b.replace(" And ", " and ").replace(" Upon ", " upon ")) for b in meta["boroughs"]]
    by_name = {k.lower(): g for k, g in outlines.items()}
    where = []
    for n in names:
        g = by_name[n.lower()]
        x0, y0, x1, y1 = g.bounds
        where.append([round(g.centroid.x - cx), round(g.centroid.y - cy), round(max(x1 - x0, y1 - y0))])
    whole = lambda key: np.round(prices[key]).astype(int)
    pack.save(
        "london", origin=ORIGIN, boroughs=names, bcen=where, hd=[meta["hd"][i] for i in keep],
        lmed=whole("lmed")[:, 0].tolist(), lcnt=whole("lcnt")[:, 0].tolist(), bmed=whole("bmed").tolist(), bcnt=whole("bcnt").tolist(),
        districts={names[meta["boroughs"].index(b)]: {d: [[round(p) for p in v[0]], v[1]] for d, v in ds.items()} for b, ds in meta["districts"].items()},
        search={k: [e - cx, n - cy] for k, (e, n) in meta["search"].items()},
        suburbs=[[n, e - cx, y - cy, kind] for n, kind, e, y in json.load(open(CACHE / "place_names.json"))
                 if kind in ("suburb", "town") and city.contains(Point(e, y))])


# ---------- the places you can fly down to ----------

def place(name, centre, prices, meta, layers, buildings, tree, locations):
    cx, cy = centre
    frame = box(cx - HALF, cy - HALF, cx + HALF, cy + HALF)
    small = lambda a: np.round((a - np.array([cx, cy] * (a.shape[1] // 2))) * 10).astype("int16")        # decimetres
    rng = np.random.default_rng(4)
    pack, used = Pack(), {}

    pos, rings, ring_counts, tris, tri_counts, top, base, loc = [], [], [], [], [], [], [], []
    for i in tree.query(frame):
        g, height, floor = buildings[i]
        if not frame.contains(g):
            continue
        away = np.hypot(g.centroid.x - cx, g.centroid.y - cy)
        g = g.simplify(0.35 if away < 1500 else 0.8)
        if g.geom_type != "Polygon" or (away > 2000 and g.area < 45):
            continue
        if height <= 5.01:                               # no recorded height: a typical two to three storeys
            height = 6.8 + 2.6 * ((i * 0.6180339887) % 1)
        near = locations.query_nearest(g, max_distance=MATCH)
        index = used.setdefault(int(max(near, key=lambda k: prices["ls"][k])), len(used)) if len(near) else -1
        v, t, r = triangulate(g)
        if len(v) > 250 or len(t) == 0:
            continue
        pos.append(small(v)); rings += r; ring_counts.append(len(r)); tris.append(t.astype("uint8")); tri_counts.append(len(t) // 3)
        top.append(max(20, round(height * 10))); base.append(max(0, round(floor * 10))); loc.append(index)
    pack.add("pos", np.concatenate(pos)); pack.add("ring", np.array(rings, "uint8")); pack.add("nr", np.array(ring_counts, "uint8"))
    pack.add("tri", np.concatenate(tris)); pack.add("nt", np.array(tri_counts, "uint8"))
    pack.add("h", np.array(top, "uint16")); pack.add("h0", np.array(base, "uint16")); pack.add("loc", np.array(loc, "int16"))
    ids = list(used)
    pack.add("rmed", np.round(prices["rmed"][ids]).astype("uint32")); pack.add("rcnt", prices["rcnt"][ids].astype("uint16"))
    pack.add("birth", prices["birth"][ids].astype("uint16")); pack.add("sales", prices["ls"][ids].astype("uint32"))

    water = unary_union([g.buffer(0.4) for g, _ in layers["water"] if g.intersects(frame)]).intersection(frame).simplify(0.8)
    water = unary_union([p for p in polygons(water) if p.area > 250])
    green = [g for g, _ in layers["park"]] + [g for g, p in layers["landcover"] if p.get("class") in ("grass", "wood", "farmland", "wetland")]
    park = unary_union([g.buffer(0.3) for g in green if "Polygon" in g.geom_type and g.intersects(frame)]).intersection(frame).difference(water).simplify(1.2)
    for layer, area in [("land", frame.difference(water)), ("water", water), ("park", park)]:
        v, t = mesh([], [], polygons(area))
        pack.add(layer + "P", small(v)); pack.add(layer + "I", t)
    quay = []                                            # the walls where land meets water
    on_frame = lambda a: (abs(abs(a[:, 0] - cx) - HALF) < 1) | (abs(abs(a[:, 1] - cy) - HALF) < 1)
    for p in polygons(water):
        for r in [p.exterior, *p.interiors]:
            a = np.array(r.coords)
            real = ~(on_frame(a[:-1]) & on_frame(a[1:]))
            quay.append(np.concatenate([a[:-1][real], a[1:][real]], 1))
    pack.add("quay", small(np.concatenate(quay)))

    # Trees are scattered at random, but only inside real parks and never on a building
    spots = []
    for p in polygons(park):
        n, (x0, y0, x1, y1) = min(int(p.area / 420), 900), p.bounds
        tries = rng.uniform([x0, y0], [x1, y1], (min(int(n * (x1 - x0) * (y1 - y0) / p.area) + 1, 20000), 2))
        spots.append(tries[shapely.contains_xy(p.buffer(-3), tries[:, 0], tries[:, 1])])
    spots = np.concatenate(spots)
    spots = spots[[len(tree.query(Point(s).buffer(3))) == 0 for s in spots]]
    pack.add("tree", small(rng.permutation(spots)[:9000]))

    points, chains = [], []
    for g, p in layers["transportation"]:
        width = ROADS.get(p["class"])
        if not width or p.get("brunnel") == "tunnel" or not g.intersects(frame):
            continue
        for part in getattr(g, "geoms", [g]):
            cut = part.intersection(frame).simplify(0.8)
            for line in getattr(cut, "geoms", [cut]):
                if isinstance(line, LineString) and line.length >= 4:
                    points.append(small(np.array(line.coords)))
                    chains.append([len(line.coords), width, int(p.get("brunnel") == "bridge")])
    pack.add("road", np.concatenate(points)); pack.add("roadc", np.array(chains, "uint16"))
    print(f"{name}: {len(top):,} buildings, {sum(l >= 0 for l in loc):,} with sale prices, "
          f"{np.count_nonzero(prices['birth'][ids]):,} new-build sites")
    pack.save(name, c=centre, half=HALF, pcs=[meta["pcs"][i] for i in ids])


if __name__ == "__main__":
    prices, meta = dict(np.load(CACHE / "prices.npz")), json.load(open(CACHE / "prices_meta.json"))
    london(prices, meta)
    layers = pickle.load(open(CACHE / "inner.pkl", "rb"))
    buildings = [(g, p.get("render_height") or 5, p.get("render_min_height") or 0) for g, p in layers["building"]
                 if not p.get("hide_3d") and g.geom_type == "Polygon" and g.area > 14]
    tree, locations = STRtree([b[0] for b in buildings]), STRtree(shapely.points(prices["le"], prices["ln"]))
    for name, centre in PLACES.items():
        place(name, centre, prices, meta, layers, buildings, tree, locations)
