# BrickByBrick

**Thirty-one years of London home prices, as a live 3D model of the city.**

![London growing in brick columns from 1995 to 2025](docs/growth.gif)

Every column is a patch of London. Each course of bricks on it is £50,000 of the typical sale price. Drag the timeline and the city rises from £73,000 a home in 1995 to £525,000 in 2025.

## What it is for

The government publishes every home sale in England and Wales, but as one 5 GB file with 31 million rows. The facts are public and almost nobody can see them.

BrickByBrick makes them visible. It answers three questions in one place:

- **Where is London expensive?** Look at the skyline.
- **When did that happen?** Drag through the years.
- **What about this street?** Fly down and click a building.

It is a portfolio project. It covers the whole path from a raw file too big to open to something a person can use without instructions.

## What you can do

![The explorer showing all of London](docs/explorer.jpg)

- Spin and zoom the whole city, filter by home type, and search by postcode, borough or neighbourhood.
- Click a column to open its borough: price history against London, postcode districts, and its rank among the 33 boroughs.
- Fly down to real streets in Canary Wharf, the City, Nine Elms or Kensington.
- Switch between day, dusk and night. After dark, the dearest areas glow like bricks in a kiln.
- Press **Play the story** for a seven-step guided tour.

![London after dark, with the dearest areas glowing](docs/night.jpg)

In the street views, new buildings rise in the year their first new homes were sold. This is Canary Wharf in 2005 and 2025:

![Canary Wharf in 2005 and 2025](docs/canary-wharf.jpg)

## How it works

```mermaid
flowchart LR
  A["Land Registry<br>31.1M sales, 5.2 GB"] --> B["data_pipeline.ipynb<br>clean and filter"]
  B --> C["3.7M London sales<br>140 MB Parquet"]
  C --> D["prices.py<br>median per area,<br>year and home type"]
  E["Ordnance Survey<br>postcode coordinates"] --> D
  F["OpenStreetMap<br>buildings, water, roads"] --> G["map_tiles.py"]
  D --> H["build_model.py"]
  G --> H
  H --> I["5 packed files<br>1.4 to 2.9 MB each"]
  I --> J["3D explorer<br>in the browser"]
  C --> K["FastAPI"] --> L["Original dashboard"]
```

**1. Clean the sales.** The raw file does not fit in memory, so the notebook reads it 500,000 rows at a time, keeps the 33 London boroughs, and removes deleted records, missing values, non-standard sales, anything that is not a house or a flat, and prices under £10,000 or over £50 million.

The borough names have to match the file exactly. The file says `CITY OF WESTMINSTER`, not `WESTMINSTER`, and a name that does not match raises no error: that borough just goes missing. Counting the boroughs after filtering is what catches it.

**2. Put them on the map.** Each sale has a postcode but no location. `prices.py` joins free Ordnance Survey coordinates, matching 99.8% of sales. The join runs on 135,000 distinct postcodes instead of 3.7 million rows.

**3. Summarise.** London is divided into 2,221 hexagons of about two thirds of a square kilometre, using [H3](https://h3geo.org). For each one the script works out the median price and number of sales in every year, for every home type. A hexagon needs at least 10 sales in a year to get a column (1,726 of them had enough in 2025), so one unusual sale cannot build a tower.

**4. Add the real city.** `map_tiles.py` downloads real building outlines, water, parks and roads. `build_model.py` matches buildings to the nearest postcode within 20 metres and packs everything into small binary files.

**5. Draw it.** The browser draws the model with [three.js](https://threejs.org) and custom shaders:

- Prices for every year sit in a texture on the graphics card. Moving the timeline changes one number, and every column moves at once.
- While you move, shadows are quick estimates. When you stop, it draws the scene up to 160 more times with slightly different light and averages the results. That is what gives the soft, photographed look.
- When nothing is changing, it stops drawing, to save battery.

**Why there is no server.** The data changes once a month at most, so everything is worked out in advance. The explorer is a set of static files that can be hosted anywhere for free. The FastAPI backend is still here for the original dashboard, which filters all 3.7 million rows live.

## Run it

You need Node 20.19 or newer.

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

### The original dashboard

![The original dashboard](docs/dashboard.jpg)

The first version of this project was a chart dashboard. It is still here at http://localhost:5173/?view=dashboard, and it needs the API running:

```bash
git lfs pull                                # the sales data is stored with Git LFS
cd backend
pip install -r requirements.txt
uvicorn main:app --reload
```

### Rebuild the 3D data

This takes about three minutes and downloads the map data the first time.

```bash
git lfs pull
cd explorer_data
pip install -r requirements.txt
python prices.py          # prices per area, year and home type
python map_tiles.py       # real buildings, water, parks and roads
python build_model.py     # join them and write frontend/public/data
python check_model.py     # compare 10,628 figures with the original sales
```

## Where things are

| Folder | What is in it |
|---|---|
| `data_pipeline.ipynb` | Raw Land Registry file to clean London sales |
| `explorer_data/` | Scripts that turn the sales into the 3D model |
| `frontend/src/explorer/` | The 3D explorer |
| &nbsp;&nbsp;&nbsp;`engine.js` | Camera, light, shadows, and building the scene |
| &nbsp;&nbsp;&nbsp;`shaders.js` | The code that runs on the graphics card |
| &nbsp;&nbsp;&nbsp;`ui.js` | Timeline, search, panels, labels and the story |
| `frontend/src/components/` | The original dashboard |
| `backend/` | FastAPI service for the original dashboard |
| `app.py` | The first prototype, in Streamlit |

## What it cannot tell you

- **Prices are not adjusted for inflation.** £73,000 in 1995 bought more than £73,000 does today.
- **A median moves when the mix of homes changes,** not only when prices do. A year with many new flats can pull it down.
- **A building's colour is not a valuation.** It is the five-year median at the nearest postcode.
- **Only new-build homes appear over time.** Offices and older buildings are drawn as they stand today, in every year.
- **Many low buildings have a typical height.** Where the map has no recorded height, a building is drawn at two to three storeys. Measured heights from the Environment Agency's laser survey are the next improvement.
- **Trees are placed at random,** but only inside real parks.

## Data and licences

- Contains HM Land Registry data © Crown copyright and database right 2021. This data is licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).
- Contains OS data © Crown copyright and database right 2026. Contains Royal Mail data © Royal Mail copyright and database right 2026.
- Buildings, water, parks and roads © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, via [OpenFreeMap](https://openfreemap.org) and [OpenMapTiles](https://openmaptiles.org).

## How it was built

By [Yaseen Gheedan](https://github.com/YG003). The 3D explorer was built with Claude, Anthropic's AI assistant.
