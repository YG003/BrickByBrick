import { useFilters } from '../context/FilterContext'
import { useApiData } from '../hooks/useApiData'
import { fetchSummary } from '../api/client'
import { MetricCard } from './MetricCard'
import { MetricCardSkeleton } from './Skeleton'
import { SectionTitle } from './SectionTitle'

export function MetricRow() {
  const { activeFilters } = useFilters()
  const { data, loading, error } = useApiData(fetchSummary, activeFilters)

  return (
    <section className="mb-10">
      <SectionTitle
        title="Key Metrics"
        subtitle="Headline figures for the filtered dataset"
      />
      <div className="grid grid-cols-4 gap-3">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <MetricCardSkeleton key={i} />)
        ) : error ? (
          <div className="col-span-4 label-caps text-primary-container py-6 text-center">
            Could not load summary metrics
          </div>
        ) : data ? (
          <>
            <MetricCard
              label="Median Sale Price"
              value={data.median_price}
              type="currency"
            />
            <MetricCard
              label="YoY Price Change"
              value={data.yoy_change_percent}
              type="percent"
              signed
              deltaLabel={`vs ${(data.recent_year ?? new Date().getFullYear()) - 1}`}
            />
            <MetricCard
              label="Total Transactions"
              value={data.total_transactions}
              type="number"
            />
            <MetricCard
              label="Volume Change"
              value={data.volume_change_percent}
              type="percent"
              signed
              deltaLabel="YoY"
            />
          </>
        ) : null}
      </div>
    </section>
  )
}
