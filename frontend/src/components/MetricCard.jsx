function formatValue(value, type) {
  if (value == null) return '—'
  if (type === 'currency') {
    if (value >= 1_000_000) return `£${(value / 1_000_000).toFixed(2)}m`
    if (value >= 1_000) return `£${(value / 1_000).toFixed(0)}k`
    return `£${value.toFixed(0)}`
  }
  if (type === 'number') {
    if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}m`
    if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`
    return value.toLocaleString()
  }
  if (type === 'percent') return `${value > 0 ? '+' : ''}${value.toFixed(1)}%`
  return String(value)
}

export function MetricCard({ label, value, type = 'number', delta, deltaLabel, signed }) {
  const deltaPositive = delta != null && delta > 0
  const deltaNegative = delta != null && delta < 0

  // When `signed` is true, colour the main value by its sign
  const signedColor = signed && value != null
    ? value >= 0 ? '#158f81' : '#b86a20'
    : undefined

  return (
    <div className="precision-card">
      <div className="label-caps mb-2">{label}</div>
      <div
        className="font-serif text-2xl font-semibold leading-tight"
        style={{ letterSpacing: '-0.02em', color: signedColor || '#0c1e1c' }}
      >
        {formatValue(value, type)}
      </div>
      {delta != null && (
        <div className="flex items-center gap-1.5 mt-2">
          <span
            className="label-caps"
            style={{ color: deltaPositive ? '#158f81' : deltaNegative ? '#b86a20' : '#4a6861' }}
          >
            {delta > 0 ? '▲' : delta < 0 ? '▼' : '—'}&nbsp;
            {Math.abs(delta).toFixed(1)}%
          </span>
          {deltaLabel && (
            <span className="label-caps text-on-surface-muted">{deltaLabel}</span>
          )}
        </div>
      )}
    </div>
  )
}
