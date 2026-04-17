import { useState } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell
} from 'recharts'
import { useFilters } from '../../context/FilterContext'
import { useApiData } from '../../hooks/useApiData'
import { fetchBoroughRankings } from '../../api/client'
import { ChartSkeleton } from '../Skeleton'
import { ErrorState } from '../ErrorState'

const TICK_FONT = "'Barlow', sans-serif"
const TICK_COLOR = '#4a6861'
const GRID_COLOR = '#c5d9d4'

const fmt = (v) => {
  if (v == null) return ''
  if (Math.abs(v) >= 1_000_000) return `£${(v / 1_000_000).toFixed(1)}m`
  if (Math.abs(v) >= 1_000) return `£${(v / 1_000).toFixed(0)}k`
  if (String(v).includes('.')) return `${v.toFixed(1)}%`
  return `£${v}`
}

function CustomTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const d = payload[0]
  return (
    <div className="bg-white px-3 py-2 text-sm shadow-md" style={{ border: '1px solid #c5d9d4' }}>
      <div className="label-caps mb-1">{d.payload.borough}</div>
      <div className="text-on-surface font-medium font-sans">{fmt(d.value)}</div>
    </div>
  )
}

export function BoroughRankingsChart() {
  const [sortBy, setSortBy] = useState('highest')
  const { activeFilters } = useFilters()
  const { data, loading, error } = useApiData(
    (f) => fetchBoroughRankings(f, sortBy),
    activeFilters,
    [sortBy]
  )

  const tabs = [
    { key: 'highest', label: 'Highest Value' },
    { key: 'growth',  label: '5-yr Growth' },
    { key: 'entry',   label: 'Entry Level' },
  ]

  return (
    <div>
      <div className="flex gap-1 mb-4" style={{ borderBottom: '1px solid #c5d9d4' }}>
        {tabs.map(t => (
          <button key={t.key} className={`tab-btn ${sortBy === t.key ? 'active' : ''}`} onClick={() => setSortBy(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      {loading && <ChartSkeleton height={340} />}
      {error && <ErrorState message="Could not load borough data" />}
      {!loading && !error && data && (
        <div className="chart-well">
          <ResponsiveContainer width="100%" height={340}>
            <BarChart
              data={[...data].reverse()}
              layout="vertical"
              margin={{ top: 4, right: 56, bottom: 4, left: 4 }}
            >
              <XAxis
                type="number"
                tick={{ fill: TICK_COLOR, fontSize: 10, fontFamily: TICK_FONT }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => {
                  if (sortBy === 'growth') return `${v}%`
                  if (v >= 1_000_000) return `£${(v / 1_000_000).toFixed(1)}m`
                  if (v >= 1_000) return `£${(v / 1_000).toFixed(0)}k`
                  return v
                }}
              />
              <YAxis
                dataKey="borough"
                type="category"
                width={135}
                tick={{ fill: TICK_COLOR, fontSize: 10, fontFamily: TICK_FONT }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(27,122,110,0.05)' }} />
              <Bar dataKey="value" radius={[0, 2, 2, 0]} maxBarSize={14}>
                {(data || []).map((entry, i) => (
                  <Cell
                    key={i}
                    fill={sortBy === 'growth' && entry.value < 0 ? '#b86a20' : '#158f81'}
                    fillOpacity={0.55 + (i / Math.max(data.length - 1, 1)) * 0.45}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
