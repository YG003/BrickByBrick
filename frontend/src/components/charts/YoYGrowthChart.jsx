import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, ReferenceLine
} from 'recharts'
import { useFilters } from '../../context/FilterContext'
import { useApiData } from '../../hooks/useApiData'
import { fetchYoYGrowth } from '../../api/client'
import { ChartSkeleton } from '../Skeleton'
import { ErrorState } from '../ErrorState'
import { SectionTitle } from '../SectionTitle'

const TICK_FONT = "'Barlow', sans-serif"
const TICK_COLOR = '#4a6861'
const GRID_COLOR = '#c5d9d4'

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const v = payload[0].value
  return (
    <div className="bg-white px-3 py-2 text-sm shadow-md" style={{ border: '1px solid #c5d9d4' }}>
      <div className="label-caps mb-1">{label}</div>
      <div className="font-sans font-medium" style={{ color: v >= 0 ? '#158f81' : '#b86a20' }}>
        {v > 0 ? '+' : ''}{v?.toFixed(1)}%
      </div>
    </div>
  )
}

export function YoYGrowthChart() {
  const { activeFilters } = useFilters()
  const { data, loading, error } = useApiData(fetchYoYGrowth, activeFilters)

  return (
    <section className="mb-10">
      <SectionTitle
        title="Year-on-Year Growth"
        subtitle="Annual change in median sale price — positive years in teal, contractions in amber"
      />
      <div className="section-panel">
        {loading && <ChartSkeleton height={240} />}
        {error && <ErrorState message="Could not load growth data" />}
        {!loading && !error && data && (
          <div className="chart-well">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
                <CartesianGrid strokeDasharray="2 4" stroke={GRID_COLOR} vertical={false} />
                <XAxis dataKey="year" tick={{ fill: TICK_COLOR, fontSize: 11, fontFamily: TICK_FONT }} axisLine={{ stroke: GRID_COLOR }} tickLine={false} />
                <YAxis tick={{ fill: TICK_COLOR, fontSize: 11, fontFamily: TICK_FONT }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} width={48} />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(27,122,110,0.05)' }} />
                <ReferenceLine y={0} stroke={GRID_COLOR} strokeWidth={1} />
                <Bar dataKey="growth_percent" maxBarSize={20} radius={[2, 2, 0, 0]}>
                  {(data || []).map((entry, i) => (
                    <Cell key={i} fill={entry.growth_percent >= 0 ? '#158f81' : '#b86a20'} fillOpacity={0.8} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  )
}
