"""Check the finished files against the original sales, so a bug in packing cannot go unnoticed.

Run:  python check_model.py
"""
import pandas as pd

from common import PARQUET, PLACES, TYPES, YEARS, unpack

sales = pd.read_parquet(PARQUET, columns=["price", "postcode", "year", "borough", "property_type_label"])
model, _ = unpack("london")
checks = 0


def same(what, got, want):
    global checks
    checks += 1
    assert abs(got - want) <= 1, f"{what}: the model says {got:,}, the sales say {want:,}"


for t, name in enumerate(TYPES):
    of_type = sales if name == "All" else sales[sales.property_type_label == name]
    london = of_type.groupby("year").price.agg(["median", "size"])
    for i, year in enumerate(YEARS):
        same(f"London, {name}, {year} median", model["lmed"][t][i], london["median"][year])
        same(f"London, {name}, {year} sales", model["lcnt"][t][i], london["size"][year])
    borough = of_type.groupby(["borough", "year"]).price.agg(["median", "size"])
    lookup = {b.lower().replace("city of westminster", "westminster"): b for b in sales.borough.unique()}
    for b, label in enumerate(model["boroughs"]):
        rows = borough.loc[lookup[label.lower()]] if lookup[label.lower()] in borough.index else None
        for i, year in enumerate(YEARS):
            if rows is not None and year in rows.index:
                same(f"{label}, {name}, {year} median", model["bmed"][t][b][i], rows["median"][year])
                same(f"{label}, {name}, {year} sales", model["bcnt"][t][b][i], rows["size"][year])

for place in PLACES:
    head, a = unpack(place)
    med, cnt = a["rmed"].reshape(-1, len(YEARS)), a["rcnt"].reshape(-1, len(YEARS))
    for i in cnt[:, -1].argsort()[-25:]:                 # the 25 busiest buildings in each place
        s = sales[sales.postcode.isin(head["pcs"][i]) & sales.year.between(YEARS[-1] - 4, YEARS[-1])].price
        same(f"{head['pcs'][i][0]} sales", int(cnt[i, -1]), len(s))
        same(f"{head['pcs'][i][0]} median", int(med[i, -1]), s.median())

print(f"All {checks:,} figures match the original sales.")
