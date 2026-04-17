import { useFilters } from './context/FilterContext'
import { fetchSummary } from './api/client'
import { useApiData } from './hooks/useApiData'
import { Sidebar } from './components/Sidebar'
import { DossierHeader } from './components/DossierHeader'
import { MetricRow } from './components/MetricRow'
import { BoroughChoroplethMap } from './components/charts/BoroughChoroplethMap'
import { PriceTrendChart } from './components/charts/PriceTrendChart'
import { GeographicAndStats } from './components/GeographicAndStats'
import { PropertyTypeChart } from './components/charts/PropertyTypeChart'
import { YoYGrowthChart } from './components/charts/YoYGrowthChart'
import { BoroughComparison } from './components/charts/BoroughComparison'

function MainContent() {
  const { activeFilters } = useFilters()
  const { data: summary } = useApiData(fetchSummary, activeFilters)

  return (
    <main
      className="min-h-screen px-8 py-8 w-full"
      style={{ marginLeft: '280px' }}
    >
      <div>
        {/* Section 01 — Header */}
        <DossierHeader summary={summary} />

        {/* Section 02 — Key Metrics */}
        <MetricRow />

        {/* Section 03 — Choropleth Map */}
        <BoroughChoroplethMap />

        {/* Section 04 — Market Dynamics */}
        <PriceTrendChart />

        {/* Section 04 — Geographic + Stats */}
        <GeographicAndStats />

        {/* Section 05 — Property Class */}
        <PropertyTypeChart />

        {/* Section 06 — YoY Growth */}
        <YoYGrowthChart />

        {/* Section 07 — Borough Comparison */}
        <BoroughComparison />

        {/* Footer rule */}
        <div
          className="mt-10 mb-6 label-caps text-center"
          style={{ borderTop: '1px solid #c5d9d4', paddingTop: '1.5rem' }}
        >
          HM Land Registry Price Paid Data · © Crown Copyright 2024 · Open Government Licence v3.0
        </div>
      </div>
    </main>
  )
}

export default function App() {
  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <MainContent />
    </div>
  )
}
