export function SectionTitle({ title, subtitle }) {
  return (
    <div className="mb-5">
      <h2
        className="font-serif text-on-surface"
        style={{ fontSize: '1.2rem', fontWeight: 600, letterSpacing: '-0.01em' }}
      >
        {title}
      </h2>
      {subtitle && (
        <p
          className="font-sans text-on-surface-muted mt-1"
          style={{ fontSize: '0.8rem', fontWeight: 400 }}
        >
          {subtitle}
        </p>
      )}
    </div>
  )
}
