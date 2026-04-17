import { useState, useMemo, useEffect } from 'react'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend
} from 'recharts'
import { useFilters } from '../../context/FilterContext'
import { fetchBoroughTrends } from '../../api/client'
import { SectionTitle } from '../SectionTitle'
import { ErrorState } from '../ErrorState'
import { ChartSkeleton } from '../Skeleton'

const TICK_FONT = "'Barlow', sans-serif"
const TICK_COLOR = '#4a6861'
const GRID_COLOR = '#c5d9d4'

// Distinct palette for up to 8 boroughs
const BOROUGH_COLORS = [
  '#158f81', // teal
  '#c17c3a', // amber
  '#4a7fa8', // slate blue
  '#7a5a8e', // muted purple
  '#c14a5a', // rose
  '#5a8e4a', // forest green
  '#a87c4a', // warm tan
  '#4a6861', // muted teal-grey
]

const fmt = (v) => {
  if (v == null) return ''
  if (v >= 1_000_000) return `£${(v / 1_000_000).toFixed(2)}m`
  if (v >= 1_000) return `£${(v / 1_000).toFixed(0)}k`
  return `£${v}`
}

function ComparisonChart({ selectedBoroughs, activeFilters }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (selectedBoroughs.length < 1) { setData(null); return }
    setLoading(true)
    setError(null)
    fetchBoroughTrends(selectedBoroughs, activeFilters)
      .then(setData)
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [selectedBoroughs, activeFilters])

  if (loading) return <ChartSkeleton height={320} />
  if (error) return <ErrorState message="Could not load borough trend data" />
  if (!data || selectedBoroughs.length === 0) {
    return (
      <div
        className="flex items-center justify-center"
        style={{ height: '320px', color: '#4a6861' }}
      >
        <div className="text-center">
          <div className="font-sans font-medium mb-1" style={{ fontSize: '0.9rem', color: '#0c1e1c' }}>
            Select boroughs to compare
          </div>
          <div className="label-caps">choose 2 or more boroughs above</div>
        </div>
      </div>
    )
  }

  // Pivot data: [{ year, [borough]: median, ... }]
  const pivoted = Object.values(
    data.reduce((acc, row) => {
      if (!acc[row.year]) acc[row.year] = { year: row.year }
      acc[row.year][row.borough] = row.median
      return acc
    }, {})
  ).sort((a, b) => a.year - b.year)

  return (
    <div className="chart-well">
      <ResponsiveContainer width="100%" height={320}>
        <LineChart data={pivoted} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
          <CartesianGrid strokeDasharray="2 4" stroke={GRID_COLOR} vertical={false} />
          <XAxis
            dataKey="year"
            tick={{ fill: TICK_COLOR, fontSize: 11, fontFamily: TICK_FONT }}
            axisLine={{ stroke: GRID_COLOR }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: TICK_COLOR, fontSize: 11, fontFamily: TICK_FONT }}
            axisLine={false}
            tickLine={false}
            tickFormatter={fmt}
            width={72}
          />
          <Tooltip
            contentStyle={{ background: '#ffffff', border: '1px solid #c5d9d4', borderRadius: '10px', padding: '10px 14px' }}
            labelStyle={{ color: TICK_COLOR, fontSize: '0.65rem', letterSpacing: '0.12em', textTransform: 'uppercase', fontFamily: TICK_FONT }}
            itemStyle={{ color: '#0c1e1c', fontSize: '0.75rem', fontFamily: TICK_FONT }}
            formatter={(v) => fmt(v)}
          />
          {selectedBoroughs.map((borough, i) => (
            <Line
              key={borough}
              type="monotone"
              dataKey={borough}
              name={borough}
              stroke={BOROUGH_COLORS[i % BOROUGH_COLORS.length]}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
            />
          ))}
          <Legend
            wrapperStyle={{ paddingTop: '14px' }}
            formatter={(v) => (
              <span style={{ color: TICK_COLOR, fontSize: '0.65rem', letterSpacing: '0.12em', textTransform: 'uppercase', fontFamily: TICK_FONT }}>
                {v}
              </span>
            )}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export function BoroughComparison() {
  const { options, activeFilters } = useFilters()
  const [selected, setSelected] = useState([])

  const boroughList = options?.boroughs || []

  const toggle = (borough) => {
    setSelected(prev =>
      prev.includes(borough)
        ? prev.filter(b => b !== borough)
        : prev.length < 8
          ? [...prev, borough]
          : prev
    )
  }

  const colorFor = (borough) => {
    const i = selected.indexOf(borough)
    return i >= 0 ? BOROUGH_COLORS[i % BOROUGH_COLORS.length] : null
  }

  return (
    <section className="mb-10">
      <SectionTitle
        title="Borough Comparison"
        subtitle="Select up to 8 boroughs to compare median price trends over time"
      />
      <div className="section-panel">
        {/* Borough selector */}
        <div className="mb-5">
          <div className="label-caps mb-3">
            Select boroughs
            {selected.length > 0 && (
              <button
                className="ml-3 font-sans normal-case"
                style={{ fontSize: '0.65rem', color: '#158f81', letterSpacing: '0.04em' }}
                onClick={() => setSelected([])}
              >
                Clear all
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {boroughList.map((borough) => {
              const active = selected.includes(borough)
              const color = colorFor(borough)
              return (
                <button
                  key={borough}
                  onClick={() => toggle(borough)}
                  className="font-sans font-medium transition-colors"
                  style={{
                    fontSize: '0.65rem',
                    letterSpacing: '0.08em',
                    padding: '4px 10px',
                    borderRadius: '20px',
                    border: `1px solid ${active ? color : '#c5d9d4'}`,
                    background: active ? `${color}18` : '#f2f9f6',
                    color: active ? color : '#4a6861',
                    textTransform: 'uppercase',
                  }}
                >
                  {borough}
                </button>
              )
            })}
          </div>
        </div>

        <ComparisonChart selectedBoroughs={selected} activeFilters={activeFilters} />
      </div>
    </section>
  )
}
