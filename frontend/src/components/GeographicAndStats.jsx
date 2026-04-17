import { SectionTitle } from './SectionTitle'
import { BoroughRankingsChart } from './charts/BoroughRankingsChart'
import { StatInsights } from './charts/StatInsights'

export function GeographicAndStats() {
  return (
    <section className="mb-10">
      <SectionTitle
        title="Borough Rankings"
        subtitle="Compare boroughs by median price, 5-year growth, or first-rung entry cost"
      />
      <div className="flex gap-4" style={{ alignItems: 'flex-start' }}>
        {/* Geographic — 60% */}
        <div className="section-panel" style={{ flex: '0 0 60%' }}>
          <BoroughRankingsChart />
        </div>
        {/* Stats — 40% */}
        <div className="section-panel" style={{ flex: '1 1 0' }}>
          <div className="label-caps mb-4">Price Distribution Stats</div>
          <StatInsights />
        </div>
      </div>
    </section>
  )
}
