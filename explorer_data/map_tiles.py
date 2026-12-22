"""Step 2. Download the real London: buildings, water, parks, roads and place names.

The shapes come from OpenStreetMap, served as vector tiles by OpenFreeMap (free, no key).
Everything is converted to British National Grid metres and cached in explorer_data/cache.

Run:  python map_tiles.py
"""
import concurrent.futures
import gzip
import json
import math
import pickle
import urllib.request
import warnings

import mapbox_vector_tile
from pyproj import Transformer
from shapely.geometry import box, shape
from shapely.ops import transform, unary_union

from common import CACHE, polygons

warnings.filterwarnings("ignore", category=DeprecationWarning)
TO_GRID = Transformer.from_crs(4326, 27700, always_xy=True)
AGENT = {"User-Agent": "BrickByBrick (portfolio project)"}
LONDON = (-0.55, 51.26, 0.36, 51.72)                     # west, south, east, north
INNER = (-0.235, 51.445, 0.07, 51.58)


def fetch(url):
    data = urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=60).read()
    return gzip.decompress(data) if data[:2] == b"\x1f\x8b" else data


def tile_at(lon, lat, z):
    n = 2 ** z
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)


def to_grid(z, x, y, extent):
    """A function that turns tile coordinates into grid metres."""
    n = 2 ** z

    def f(xs, ys, _=None):
        lon = [(x + a / extent) / n * 360 - 180 for a in xs]
        lat = [math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y + 1 - b / extent) / n)))) for b in ys]
        return TO_GRID.transform(lon, lat)
    return f


def load(template, z, area, layers):
    x0, y1 = tile_at(area[0], area[1], z)
    x1, y0 = tile_at(area[2], area[3], z)
    keys = [(z, x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]
    print(f"  zoom {z}: {len(keys)} tiles")
    with concurrent.futures.ThreadPoolExecutor(6) as pool:
        tiles = list(pool.map(lambda k: mapbox_vector_tile.decode(fetch(template.format(z=k[0], x=k[1], y=k[2]))), keys))
    out = {name: [] for name in layers}
    for key, tile in zip(keys, tiles):
        for name in layers:
            if name not in tile:
                continue
            extent = tile[name].get("extent", 4096)
            grid, frame = to_grid(*key, extent), box(0, 0, extent, extent)
            for feature in tile[name]["features"]:
                g = shape(feature["geometry"])
                split = name == "building" and g.geom_type == "MultiPolygon"
                for part in (g.geoms if split else [g]):
                    if "Polygon" in part.geom_type:
                        part = part.buffer(0)
                        if name != "building":
                            part = part.intersection(frame)
                        elif part.is_empty or not frame.contains(part.representative_point()):
                            continue                     # tiles overlap: keep each building once
                    elif part.geom_type == "Point" and not frame.covers(part):
                        continue
                    if not part.is_empty:
                        out[name].append((transform(grid, part), feature["properties"]))
    return out


if __name__ == "__main__":
    CACHE.mkdir(exist_ok=True)
    template = json.loads(fetch("https://tiles.openfreemap.org/planet"))["tiles"][0]
    print("Inner London: buildings, water, parks and roads")
    inner = load(template, 14, INNER, ["building", "water", "park", "landcover", "transportation"])
    pickle.dump(inner, open(CACHE / "inner.pkl", "wb"))
    print("  " + ", ".join(f"{len(v):,} {k}" for k, v in inner.items()))

    print("All London: rivers and place names")
    water = unary_union([g.buffer(2) for g, _ in load(template, 11, LONDON, ["water"])["water"]]).simplify(15)
    pickle.dump(polygons(water), open(CACHE / "water.pkl", "wb"))
    names = [[p.get("name:en") or p.get("name"), p["class"], round(g.centroid.x), round(g.centroid.y)]
             for g, p in load(template, 12, LONDON, ["place"])["place"]]
    json.dump(names, open(CACHE / "place_names.json", "w"))
    print(f"  {len(names):,} place names")
