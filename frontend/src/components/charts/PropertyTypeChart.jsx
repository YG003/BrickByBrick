import { useState } from 'react'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
  BarChart, Bar, Cell
} from 'recharts'
import { useFilters } from '../../context/FilterContext'
import { useApiData } from '../../hooks/useApiData'
import { fetchTrendsByType, fetchTenureByBorough } from '../../api/client'
import { ChartSkeleton } from '../Skeleton'
import { ErrorState } from '../ErrorState'
import { SectionTitle } from '../SectionTitle'

const TICK_FONT = "'Barlow', sans-serif"
const TICK_COLOR = '#4a6861'
const GRID_COLOR = '#c5d9d4'

const TYPE_COLORS = {
  Flat:             '#158f81',   // teal — brand primary
  Terraced:         '#c17c3a',   // amber — warm contrast
  'Semi-Detached':  '#4a7fa8',   // slate blue
  Detached:         '#7a5a8e',   // muted purple
  Other:            '#6b7a78',   // neutral grey
}

const fmt = (v) => {
  if (v == null) return ''
  if (v >= 1_000_000) return `£${(v / 1_000_000).toFixed(1)}m`
  if (v >= 1_000) return `£${(v / 1_000).toFixed(0)}k`
  return `£${v}`
}

function ByTypeChart() {
  const { activeFilters } = useFilters()
  const { data, loading, error } = useApiData(fetchTrendsByType, activeFilters)

  if (loading) return <ChartSkeleton height={300} />
  if (error) return <ErrorState message="Could not load type data" />
  if (!data) return null

  // Pivot: [{year, Flat, Terraced, ...}]
  const pivoted = Object.values(
    data.reduce((acc, row) => {
      if (!acc[row.year]) acc[row.year] = { year: row.year }
      acc[row.year][row.property_type] = row.median
      return acc
    }, {})
  ).sort((a, b) => a.year - b.year)

  const types = [...new Set(data.map(d => d.property_type))]

  return (
    <div className="chart-well">
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={pivoted} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
          <CartesianGrid strokeDasharray="2 4" stroke={GRID_COLOR} vertical={false} />
          <XAxis dataKey="year" tick={{ fill: TICK_COLOR, fontSize: 11, fontFamily: TICK_FONT }} axisLine={{ stroke: GRID_COLOR }} tickLine={false} />
          <YAxis tick={{ fill: TICK_COLOR, fontSize: 11, fontFamily: TICK_FONT }} axisLine={false} tickLine={false} tickFormatter={fmt} width={64} />
          <Tooltip
            contentStyle={{ background: '#ffffff', border: '1px solid #c5d9d4', borderRadius: '2px' }}
            labelStyle={{ color: TICK_COLOR, fontSize: '0.65rem', letterSpacing: '0.12em', textTransform: 'uppercase', fontFamily: TICK_FONT }}
            itemStyle={{ color: '#0c1e1c', fontSize: '0.75rem', fontFamily: TICK_FONT }}
            formatter={(v) => fmt(v)}
          />
          {types.map(t => (
            <Line
              key={t}
              type="monotone"
              dataKey={t}
              stroke={TYPE_COLORS[t] || '#4a6861'}
              strokeWidth={1.5}
              dot={false}
              activeDot={{ r: 3 }}
            />
          ))}
          <Legend wrapperStyle={{ paddingTop: '12px' }} formatter={(v) => (
            <span style={{ color: TICK_COLOR, fontSize: '0.65rem', letterSpacing: '0.12em', textTransform: 'uppercase', fontFamily: TICK_FONT }}>{v}</span>
          )} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function TenureSplitChart() {
  const { activeFilters } = useFilters()
  const { data, loading, error } = useApiData(fetchTenureByBorough, activeFilters)

  if (loading) return <ChartSkeleton height={300} />
  if (error) return <ErrorState message="Could not load tenure data" />
  if (!data) return null

  return (
    <div className="chart-well">
      <ResponsiveContainer width="100%" height={300}>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 16, bottom: 4, left: 4 }}
          barCategoryGap="30%"
        >
          <XAxis type="number" tick={{ fill: TICK_COLOR, fontSize: 10, fontFamily: TICK_FONT }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
          <YAxis dataKey="borough" type="category" width={130} tick={{ fill: TICK_COLOR, fontSize: 10, fontFamily: TICK_FONT }} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{ background: '#ffffff', border: '1px solid #c5d9d4', borderRadius: '2px' }}
            labelStyle={{ color: TICK_COLOR, fontSize: '0.65rem', letterSpacing: '0.12em', textTransform: 'uppercase', fontFamily: TICK_FONT }}
            itemStyle={{ color: '#0c1e1c', fontSize: '0.75rem', fontFamily: TICK_FONT }}
            formatter={(v) => `${v}%`}
          />
          <Bar dataKey="freehold"  name="Freehold"  fill="#158f81" fillOpacity={0.85} stackId="a" maxBarSize={12} />
          <Bar dataKey="leasehold" name="Leasehold" fill="#c17c3a" fillOpacity={0.85} stackId="a" maxBarSize={12} />
          <Legend wrapperStyle={{ paddingTop: '12px' }} formatter={(v) => (
            <span style={{ color: TICK_COLOR, fontSize: '0.65rem', letterSpacing: '0.12em', textTransform: 'uppercase', fontFamily: TICK_FONT }}>{v}</span>
          )} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function PropertyTypeChart() {
  const [tab, setTab] = useState('type')
  return (
    <section className="mb-10">
      <SectionTitle
        title="Property Class Analysis"
        subtitle="Median price by type over time, and freehold vs leasehold split by borough"
      />
      <div className="section-panel">
        <div className="flex gap-1 mb-4" style={{ borderBottom: '1px solid #c5d9d4' }}>
          {[{ key: 'type', label: 'By Type' }, { key: 'tenure', label: 'Tenure Split' }].map(t => (
            <button key={t.key} className={`tab-btn ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'type' ? <ByTypeChart /> : <TenureSplitChart />}
      </div>
    </section>
  )
}
