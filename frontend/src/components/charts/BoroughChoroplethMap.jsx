import { useState, useEffect, useMemo } from 'react'
import { ComposableMap, Geographies, Geography } from 'react-simple-maps'
import { scaleSequential } from 'd3-scale'
import { interpolate } from 'd3-interpolate'
import { useFilters } from '../../context/FilterContext'
import { useApiData } from '../../hooks/useApiData'
import { fetchBoroughMap } from '../../api/client'
import { SectionTitle } from '../SectionTitle'
import { ErrorState } from '../ErrorState'

const GEO_URL = '/london-boroughs.geojson'

// GeoJSON says "Westminster"; backend .str.title() produces "City Of Westminster"
const GEO_ALIAS = { 'westminster': 'city of westminster' }
const normalise = (name) => {
  const n = name.toLowerCase().trim()
  return GEO_ALIAS[n] ?? n
}

const fmtPrice = (v) => {
  if (v == null) return '—'
  if (v >= 1_000_000) return `£${(v / 1_000_000).toFixed(2)}m`
  if (v >= 1_000) return `£${(v / 1_000).toFixed(0)}k`
  return `£${v}`
}

export function BoroughChoroplethMap() {
  const { activeFilters } = useFilters()
  const { data, loading, error } = useApiData(fetchBoroughMap, activeFilters)
  const [geoData, setGeoData] = useState(null)
  const [tooltip, setTooltip] = useState(null) // { name, median, count, x, y }

  useEffect(() => {
    fetch(GEO_URL).then(r => r.json()).then(setGeoData)
  }, [])

  const { priceMap, colorScale, minPrice, maxPrice } = useMemo(() => {
    if (!data?.length) return { priceMap: {}, colorScale: () => '#e5f0ed', minPrice: 0, maxPrice: 0 }

    const priceMap = {}
    data.forEach(d => {
      priceMap[d.borough.toLowerCase().trim()] = { median: d.median, count: d.count }
    })

    const prices = data.map(d => d.median).filter(v => v != null)
    const minPrice = Math.min(...prices)
    const maxPrice = Math.max(...prices)

    const colorScale = scaleSequential()
      .domain([minPrice, maxPrice])
      .interpolator(interpolate('#d4f0e8', '#092e27'))

    return { priceMap, colorScale, minPrice, maxPrice }
  }, [data])

  const fillFor = (geoName) => {
    const key = normalise(geoName)
    const entry = priceMap[key]
    return entry?.median != null ? colorScale(entry.median) : '#e5f0ed'
  }

  return (
    <section className="mb-10">
      <SectionTitle
        title="Median Price by Borough"
        subtitle="Geographic distribution of median sale prices — hover a borough for detail"
      />
      <div className="section-panel">
        {error && <ErrorState message="Could not load choropleth data" />}

        {!error && (
          <div className="flex gap-6" style={{ alignItems: 'flex-start' }}>
            {/* Map — takes remaining width */}
            <div style={{ flex: '1 1 0', minWidth: 0 }}>
              {loading || !geoData ? (
                <div className="skeleton" style={{ width: '100%', aspectRatio: '4/3' }} />
              ) : (
                <ComposableMap
                  projection="geoMercator"
                  projectionConfig={{ center: [-0.118, 51.505], scale: 60000 }}
                  style={{ width: '100%', height: 'auto', display: 'block' }}
                  viewBox="0 0 800 580"
                >
                  <Geographies geography={geoData}>
                    {({ geographies }) =>
                      geographies.map(geo => {
                        const name = geo.properties.name
                        return (
                          <Geography
                            key={geo.rsmKey}
                            geography={geo}
                            fill={fillFor(name)}
                            stroke="#ffffff"
                            strokeWidth={1}
                            style={{
                              default: { outline: 'none' },
                              hover:   { outline: 'none', fill: '#158f81', cursor: 'pointer' },
                              pressed: { outline: 'none' },
                            }}
                            onMouseEnter={(e) => {
                              const entry = priceMap[normalise(name)]
                              setTooltip({
                                name,
                                median: entry?.median,
                                count: entry?.count,
                                x: e.clientX,
                                y: e.clientY,
                              })
                            }}
                            onMouseMove={(e) =>
                              setTooltip(t => t ? { ...t, x: e.clientX, y: e.clientY } : null)
                            }
                            onMouseLeave={() => setTooltip(null)}
                          />
                        )
                      })
                    }
                  </Geographies>
                </ComposableMap>
              )}
            </div>

            {/* Legend — fixed width */}
            {!loading && data?.length > 0 && (
              <div style={{ width: '200px', flexShrink: 0, paddingTop: '8px' }}>
                <MapLegend
                  data={data}
                  colorScale={colorScale}
                  minPrice={minPrice}
                  maxPrice={maxPrice}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating tooltip */}
      {tooltip && (
        <div
          className="fixed pointer-events-none z-50 bg-white px-3 py-2"
          style={{
            left: tooltip.x + 14,
            top: tooltip.y - 8,
            border: '1px solid #c5d9d4',
            transform: 'translateY(-100%)',
          }}
        >
          <div
            className="font-sans font-medium text-on-surface"
            style={{ fontSize: '0.75rem' }}
          >
            {tooltip.name}
          </div>
          <div className="label-caps mt-0.5" style={{ color: '#158f81' }}>
            {fmtPrice(tooltip.median)} median
          </div>
          {tooltip.count != null && (
            <div className="label-caps mt-0.5" style={{ color: '#4a6861' }}>
              {tooltip.count.toLocaleString()} transactions
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function MapLegend({ data, colorScale, minPrice, maxPrice }) {
  const topBoroughs = useMemo(() =>
    [...data]
      .filter(d => d.median != null)
      .sort((a, b) => b.median - a.median)
      .slice(0, 10),
    [data]
  )

  // Build 6-step gradient stops for the legend bar
  const steps = 6
  const stops = Array.from({ length: steps }, (_, i) => {
    const t = i / (steps - 1)
    const price = minPrice + t * (maxPrice - minPrice)
    return { color: colorScale(price), label: i === 0 || i === steps - 1 ? fmtPrice(price) : null }
  })

  return (
    <div>
      {/* Colour scale */}
      <div className="label-caps mb-2">Price scale</div>
      <div className="flex mb-1" style={{ height: '8px', borderRadius: '2px', overflow: 'hidden' }}>
        {stops.map((s, i) => (
          <div key={i} style={{ flex: 1, background: s.color }} />
        ))}
      </div>
      <div className="flex justify-between mb-6">
        <span className="label-caps">{fmtPrice(minPrice)}</span>
        <span className="label-caps">{fmtPrice(maxPrice)}</span>
      </div>

      {/* Top boroughs list */}
      <div className="label-caps mb-2">Highest median</div>
      <div className="space-y-2">
        {topBoroughs.map((d, i) => (
          <div key={d.borough} className="flex items-center gap-2">
            <div
              style={{
                width: '8px', height: '8px', flexShrink: 0, borderRadius: '1px',
                background: colorScale(d.median),
              }}
            />
            <span
              className="font-sans text-on-surface-muted truncate"
              style={{ fontSize: '0.65rem', flex: '1 1 0', minWidth: 0 }}
            >
              {d.borough}
            </span>
            <span
              className="font-sans font-medium text-on-surface"
              style={{ fontSize: '0.65rem', flexShrink: 0 }}
            >
              {fmtPrice(d.median)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
