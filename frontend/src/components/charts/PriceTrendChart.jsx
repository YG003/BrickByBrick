import { useState } from 'react'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts'
import { useFilters } from '../../context/FilterContext'
import { useApiData } from '../../hooks/useApiData'
import { fetchYearlyTrends } from '../../api/client'
import { ChartSkeleton } from '../Skeleton'
import { ErrorState } from '../ErrorState'
import { SectionTitle } from '../SectionTitle'

const TICK_FONT = "'Barlow', sans-serif"
const TICK_COLOR = '#4a6861'
const GRID_COLOR = '#c5d9d4'

const fmt = (v) => {
  if (v == null) return ''
  if (v >= 1_000_000) return `£${(v / 1_000_000).toFixed(1)}m`
  if (v >= 1_000) return `£${(v / 1_000).toFixed(0)}k`
  return `£${v}`
}
const fmtVolume = (v) => {
  if (v == null) return ''
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`
  return v
}

function CustomTooltip({ active, payload, label, tab }) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white px-3 py-2.5 text-sm shadow-md" style={{ border: '1px solid #c5d9d4' }}>
      <div className="label-caps mb-1.5">{label}</div>
      {payload.map(p => (
        <div key={p.dataKey} className="flex justify-between gap-4">
          <span style={{ color: p.color }} className="label-caps">{p.name}</span>
          <span className="font-sans text-on-surface font-medium">
            {tab === 'volume' ? fmtVolume(p.value) : fmt(p.value)}
          </span>
        </div>
      ))}
    </div>
  )
}

export function PriceTrendChart() {
  const { activeFilters } = useFilters()
  const { data, loading, error } = useApiData(fetchYearlyTrends, activeFilters)
  const [tab, setTab] = useState('price')

  return (
    <section className="mb-10">
      <SectionTitle
        title="Price Trends"
        subtitle="Annual median and average sale prices since 1995"
      />
      <div className="section-panel">
        <div className="flex gap-1 mb-4" style={{ borderBottom: '1px solid #c5d9d4' }}>
          {[{ key: 'price', label: 'Price Trend' }, { key: 'volume', label: 'Transaction Volume' }].map(t => (
            <button key={t.key} className={`tab-btn ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
        {loading && <ChartSkeleton height={320} />}
        {error && <ErrorState message="Could not load trend data" />}
        {!loading && !error && data && (
          <div className="chart-well">
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
                <CartesianGrid strokeDasharray="2 4" stroke={GRID_COLOR} vertical={false} />
                <XAxis dataKey="year" tick={{ fill: TICK_COLOR, fontSize: 11, fontFamily: TICK_FONT }} axisLine={{ stroke: GRID_COLOR }} tickLine={false} />
                <YAxis tick={{ fill: TICK_COLOR, fontSize: 11, fontFamily: TICK_FONT }} axisLine={false} tickLine={false} tickFormatter={tab === 'volume' ? fmtVolume : fmt} width={64} />
                <Tooltip content={<CustomTooltip tab={tab} />} cursor={{ stroke: GRID_COLOR, strokeWidth: 1 }} />
                {tab === 'price' ? (
                  <>
                    <Line type="monotone" dataKey="median" name="Median" stroke="#158f81" strokeWidth={2} dot={false} activeDot={{ r: 4, fill: '#158f81', stroke: '#e8f2ee', strokeWidth: 2 }} />
                    <Line type="monotone" dataKey="average" name="Average" stroke="#3a7c7a" strokeWidth={1.5} strokeDasharray="4 3" dot={false} activeDot={{ r: 4, fill: '#3a7c7a', stroke: '#e8f2ee', strokeWidth: 2 }} />
                    <Legend wrapperStyle={{ paddingTop: '12px' }} formatter={(v) => (
                      <span style={{ color: TICK_COLOR, fontSize: '0.65rem', letterSpacing: '0.12em', textTransform: 'uppercase', fontFamily: TICK_FONT }}>{v}</span>
                    )} />
                  </>
                ) : (
                  <Line type="monotone" dataKey="count" name="Transactions" stroke="#2e8b60" strokeWidth={2} dot={false} activeDot={{ r: 4, fill: '#2e8b60', stroke: '#e8f2ee', strokeWidth: 2 }} />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  )
}
