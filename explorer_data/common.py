"""Shared settings and helpers for the 3D model scripts."""
import base64
import gzip
import json
from pathlib import Path

import mapbox_earcut as earcut
import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
CACHE = HERE / "cache"                                   # downloads and half-finished files, not committed
OUT = ROOT / "frontend" / "public" / "data"              # what the browser loads
BOROUGHS = ROOT / "frontend" / "public" / "london-boroughs.geojson"
PARQUET = ROOT / "london_property_data.parquet"

YEARS = list(range(1995, 2026))                          # 2026 only runs to February, so it is left out
TYPES = ["All", "Flat", "Terraced", "Semi-Detached", "Detached"]

# British National Grid metres (easting, northing)
ORIGIN = (530800, 179600)                                # the middle of the London model
INNER = (522000, 173000, 543000, 189500)                 # where building-level prices are kept
PLACES = {                                               # places you can fly down to, and their centres
    "canary-wharf": (537550, 179950),
    "the-city": (532900, 180750),
    "nine-elms": (529450, 177450),
    "kensington": (527000, 179300),
}
HALF = 3200                                              # each place is a square, 3.2 km from centre to edge


def polygons(g, smallest=1):
    """Every polygon in a geometry, ignoring slivers."""
    if g.is_empty:
        return []
    parts = g.geoms if hasattr(g, "geoms") else [g]
    return [p for p in parts if p.geom_type == "Polygon" and p.area > smallest]


def triangulate(p):
    """Corner points, triangle indices and ring lengths for one polygon, holes included."""
    rings = [np.array(p.exterior.coords)[:-1]] + [np.array(r.coords)[:-1] for r in p.interiors]
    points = np.concatenate(rings)
    ends = np.cumsum([len(r) for r in rings]).astype("uint32")
    return points, earcut.triangulate_float64(points, ends), [len(r) for r in rings]


class Pack:
    """Packs many number arrays into one small file.

    Layout: 4-byte header length, JSON header (name -> type, offset, count), then the raw arrays.
    The whole thing is gzipped and stored as base64 inside JSON, so any static host can serve it.
    loadModel.js does the reverse in the browser.
    """

    def __init__(self):
        self.parts, self.head, self.size = [], {}, 0

    def _push(self, b):
        self.parts.append(b)
        self.size += len(b)

    def add(self, name, array):
        self._push(b"\0" * (-self.size % 4))             # typed arrays must start on a multiple of 4
        self.head[name] = [str(array.dtype), self.size, int(array.size)]
        self._push(np.ascontiguousarray(array).tobytes())

    def save(self, name, **meta):
        head = json.dumps({"arrays": self.head, **meta}).encode()
        head += b" " * (-len(head) % 4)
        raw = len(head).to_bytes(4, "little") + head + b"".join(self.parts)
        OUT.mkdir(parents=True, exist_ok=True)
        about = "BrickByBrick model data, written by explorer_data/build_model.py and read by loadModel.js"
        packed = base64.b64encode(gzip.compress(raw, 9, mtime=0)).decode()
        (OUT / f"{name}.json").write_text(json.dumps({"about": about, "gz": packed}))
        print(f"  {name}.json  {len(raw) / 1e6:.1f} MB packed into {len(packed) / 1e6:.1f} MB")


def unpack(name):
    """Read a packed file back, for checking."""
    raw = gzip.decompress(base64.b64decode(json.loads((OUT / f"{name}.json").read_text())["gz"]))
    n = int.from_bytes(raw[:4], "little")
    head = json.loads(raw[4:4 + n])
    arrays = {k: np.frombuffer(raw, t, c, 4 + n + o) for k, (t, o, c) in head.pop("arrays").items()}
    return head, arrays
