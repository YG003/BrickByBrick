export function Skeleton({ className = '', style = {} }) {
  return <div className={`skeleton ${className}`} style={style} />
}

export function ChartSkeleton({ height = 300 }) {
  return (
    <div className="chart-well" style={{ height }}>
      <div className="skeleton w-full h-full" />
    </div>
  )
}

export function MetricCardSkeleton() {
  return (
    <div className="precision-card">
      <Skeleton className="h-3 w-20 mb-3" />
      <Skeleton className="h-7 w-32 mb-2" />
      <Skeleton className="h-3 w-16" />
    </div>
  )
}
