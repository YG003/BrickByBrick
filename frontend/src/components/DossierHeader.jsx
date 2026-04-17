export function DossierHeader({ summary }) {
  const year = summary?.recent_year ?? new Date().getFullYear()

  return (
    <header className="mb-10">
      {/* Teal accent rule — solid, no gradient */}
      <div
        className="mb-5"
        style={{ height: '2px', width: '48px', background: '#158f81' }}
      />
      <div className="label-caps mb-3" style={{ color: '#158f81' }}>BrickByBrick</div>
      <h1
        className="font-serif text-on-surface mb-3"
        style={{ fontSize: '2.4rem', fontWeight: 700, lineHeight: 1.1, letterSpacing: '-0.02em' }}
      >
        London Residential Property
        <br />
        <span style={{ color: '#158f81' }}>Market Dashboard</span>
      </h1>
      <p
        className="font-sans text-on-surface-muted"
        style={{ fontSize: '0.95rem', fontWeight: 400, maxWidth: '560px', lineHeight: 1.7 }}
      >
        An interactive analysis of price paid transactions across 33 London boroughs,
        using HM Land Registry data from 1995 to 2025.
      </p>
    </header>
  )
}
