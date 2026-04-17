import { useFilters } from '../../context/FilterContext'
import { useApiData } from '../../hooks/useApiData'
import { fetchDistributionStats } from '../../api/client'
import { Skeleton } from '../Skeleton'
import { ErrorState } from '../ErrorState'

function StatMini({ label, displayValue, note }) {
  return (
    <div className="precision-card py-3 px-4">
      <div className="label-caps mb-1.5">{label}</div>
      <div
        className="font-serif font-semibold text-lg leading-tight"
        style={{ color: '#0c1e1c' }}
      >
        {displayValue ?? '—'}
      </div>
      {note && (
        <div className="label-caps mt-1" style={{ fontSize: '0.58rem', color: '#4a6861' }}>
          {note}
        </div>
      )}
    </div>
  )
}

const fmtPrice = (v) => {
  if (v == null) return '—'
  if (v >= 1_000_000) return `£${(v / 1_000_000).toFixed(2)}m`
  if (v >= 1_000) return `£${(v / 1_000).toFixed(0)}k`
  return `£${v}`
}

function BoxPlot({ stats }) {
  if (!stats) return null
  const { min, q1, median, q3, max } = stats
  const iqr = q3 - q1

  // Cap visual range at Tukey whiskers (1.5×IQR) so the box fills the chart
  // The actual min/max are shown in labels; outliers are marked with dots
  const vizMin = Math.max(min, q1 - 1.5 * iqr)
  const vizMax = Math.min(max, q3 + 1.5 * iqr)
  const vizRange = vizMax - vizMin || 1

  const pct = (v) => `${Math.max(0, Math.min(100, ((v - vizMin) / vizRange) * 100)).toFixed(2)}%`
  const hasLowOutlier = min < vizMin
  const hasHighOutlier = max > vizMax

  return (
    <div className="chart-well mb-4">
      <div className="label-caps mb-1">Price Distribution</div>
      <div className="label-caps mb-5" style={{ fontSize: '0.58rem', color: '#4a6861' }}>
        Whiskers show 1.5×IQR · box is middle 50% (Q1–Q3)
      </div>

      <div className="relative" style={{ height: '52px' }}>
        {/* Outlier dots beyond whisker range */}
        {hasLowOutlier && (
          <div className="absolute flex items-center" style={{ left: 0, top: '50%', transform: 'translateY(-50%)' }}>
            <span style={{ fontSize: '10px', color: '#b86a20' }}>◆</span>
          </div>
        )}
        {hasHighOutlier && (
          <div className="absolute flex items-center" style={{ right: 0, top: '50%', transform: 'translateY(-50%)' }}>
            <span style={{ fontSize: '10px', color: '#b86a20' }}>◆</span>
          </div>
        )}

        {/* Whisker line — left tail */}
        <div className="absolute" style={{
          left: hasLowOutlier ? '14px' : '0',
          width: pct(q1),
          top: '50%', height: '1px',
          background: '#a8c4be',
          transform: 'translateY(-50%)',
        }} />
        {/* Whisker line — right tail */}
        <div className="absolute" style={{
          left: pct(q3),
          right: hasHighOutlier ? '14px' : '0',
          top: '50%', height: '1px',
          background: '#a8c4be',
          transform: 'translateY(-50%)',
        }} />

        {/* Left whisker end cap */}
        <div className="absolute" style={{ left: hasLowOutlier ? '14px' : '0', top: '28%', height: '44%', width: '1px', background: '#4a6861' }} />
        {/* Right whisker end cap */}
        <div className="absolute" style={{ right: hasHighOutlier ? '14px' : '0', top: '28%', height: '44%', width: '1px', background: '#4a6861' }} />

        {/* IQR box */}
        <div className="absolute" style={{
          left: pct(q1),
          width: `${((q3 - q1) / vizRange) * 100}%`,
          top: '15%', height: '70%',
          background: 'rgba(21,143,129,0.1)',
          border: '1px solid rgba(21,143,129,0.4)',
          borderRadius: '2px',
        }} />

        {/* Median line */}
        <div className="absolute" style={{
          left: pct(median),
          top: '10%', height: '80%', width: '2px',
          background: '#158f81',
          transform: 'translateX(-50%)',
          borderRadius: '1px',
        }} />
      </div>

      {/* Labels row */}
      <div className="mt-3" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr 1fr' }}>
        {[
          { label: 'Min', value: min, note: hasLowOutlier ? '◆ outlier' : null },
          { label: 'Q1',  value: q1 },
          { label: 'Median', value: median },
          { label: 'Q3',  value: q3 },
          { label: 'Max', value: max, note: hasHighOutlier ? '◆ outlier' : null },
        ].map(s => (
          <div key={s.label} className="text-center">
            <div className="label-caps">{s.label}</div>
            <div className="font-sans text-on-surface font-medium mt-0.5" style={{ fontSize: '0.7rem' }}>
              {fmtPrice(s.value)}
            </div>
            {s.note && (
              <div className="label-caps mt-0.5" style={{ fontSize: '0.52rem', color: '#b86a20' }}>{s.note}</div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

export function StatInsights() {
  const { activeFilters } = useFilters()
  const { data, loading, error } = useApiData(fetchDistributionStats, activeFilters)

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-24 w-full" />
        <div className="grid grid-cols-2 gap-2">
          {[1,2,3,4].map(i => <Skeleton key={i} className="h-16" />)}
        </div>
      </div>
    )
  }

  if (error) return <ErrorState message="Could not load statistics" />

  const fmtIQR = (d) => {
    if (!d) return null
    const q1 = d.q1 >= 1_000 ? `£${(d.q1 / 1_000).toFixed(0)}k` : `£${d.q1}`
    const q3 = d.q3 >= 1_000 ? `£${(d.q3 / 1_000).toFixed(0)}k` : `£${d.q3}`
    return `${q1} – ${q3}`
  }

  const fmtSpread = (d) => {
    if (!d?.std_dev) return null
    return d.std_dev >= 1_000_000
      ? `±£${(d.std_dev / 1_000_000).toFixed(2)}m`
      : `±£${Math.round(d.std_dev / 1_000)}k`
  }

  return (
    <div>
      <BoxPlot stats={data} />
      <div className="grid grid-cols-2 gap-2">
        <StatMini
          label="Typical Range"
          displayValue={fmtIQR(data)}
          note="Middle 50% of sales"
        />
        <StatMini
          label="Price Spread"
          displayValue={fmtSpread(data)}
          note="Std deviation (σ)"
        />
        <StatMini
          label="Volatility"
          displayValue={data?.volatility != null ? `${data.volatility.toFixed(1)}%` : null}
          note="σ as % of mean"
        />
        <StatMini
          label="Market Skew"
          displayValue={data?.skewness != null ? `${data.skewness > 0 ? '+' : ''}${data.skewness.toFixed(2)}` : null}
          note={data?.skewness > 0 ? 'More budget sales' : data?.skewness < 0 ? 'More premium sales' : null}
        />
      </div>
    </div>
  )
}
