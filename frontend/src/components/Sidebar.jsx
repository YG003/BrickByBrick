import { useState } from 'react'
import { useFilters, INNER_LONDON } from '../context/FilterContext'
import { Slider } from './ui/slider'

function YearRangeSlider({ label, min, max, valueStart, valueEnd, onChangeStart, onChangeEnd }) {
  return (
    <div className="mb-7">
      <div className="label-caps mb-3">{label}</div>
      <div className="flex justify-between mb-3">
        <span className="font-sans text-on-surface font-medium" style={{ fontSize: '0.8rem' }}>{valueStart}</span>
        <span className="font-sans text-on-surface font-medium" style={{ fontSize: '0.8rem' }}>{valueEnd}</span>
      </div>
      <Slider
        min={min}
        max={max}
        step={1}
        value={[valueStart, valueEnd]}
        onValueChange={([start, end]) => {
          onChangeStart(start)
          onChangeEnd(end)
        }}
      />
    </div>
  )
}

function FilterSection({ label, children }) {
  return (
    <div className="mb-7">
      <div className="label-caps mb-3">{label}</div>
      {children}
    </div>
  )
}

function ToggleChip({ active, onClick, children }) {
  return (
    <button
      className="label-caps px-2.5 py-1 transition-colors"
      style={{
        background: active ? 'rgba(27,122,110,0.1)' : '#f0f7f4',
        color: active ? '#158f81' : '#4a6861',
        border: `1px solid ${active ? '#158f81' : '#c5d9d4'}`,
      }}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

function MultiSelect({ options, selected, onChange, placeholder = 'Select...' }) {
  const [open, setOpen] = useState(false)
  const toggle = (v) => onChange(
    selected.includes(v) ? selected.filter(s => s !== v) : [...selected, v]
  )
  const allSelected = selected.length === options.length

  return (
    <div className="relative">
      <button
        className="w-full flex items-center justify-between px-3 py-2 bg-surface-lowest text-on-surface-muted hover:text-on-surface transition-colors"
        style={{ fontSize: '0.65rem', letterSpacing: '0.12em', border: '1px solid #c5d9d4' }}
        onClick={() => setOpen(o => !o)}
      >
        <span className="uppercase font-medium truncate">
          {selected.length === 0 ? placeholder
            : selected.length === options.length ? 'All selected'
            : `${selected.length} selected`}
        </span>
        <span className="ml-2 text-on-surface-muted" style={{ fontSize: '0.55rem' }}>
          {open ? '▲' : '▼'}
        </span>
      </button>
      {open && (
        <div
          className="absolute z-50 w-full bg-white max-h-52 overflow-y-auto"
          style={{ top: '100%', left: 0, border: '1px solid #c5d9d4', borderTop: 'none' }}
        >
          <button
            className="w-full px-3 py-2 text-left hover:bg-surface-lowest transition-colors"
            style={{
              fontSize: '0.65rem', letterSpacing: '0.12em', textTransform: 'uppercase',
              color: allSelected ? '#158f81' : '#4a6861',
              fontFamily: "'Barlow', system-ui, sans-serif",
              fontWeight: 500,
            }}
            onClick={() => onChange(allSelected ? [] : [...options])}
          >
            {allSelected ? 'Deselect all' : 'Select all'}
          </button>
          {options.map(opt => (
            <button
              key={opt}
              className="w-full px-3 py-2 text-left hover:bg-surface-lowest transition-colors flex items-center gap-2"
              onClick={() => toggle(opt)}
            >
              <span
                className="flex-shrink-0 w-3 h-3 border flex items-center justify-center"
                style={{ borderColor: selected.includes(opt) ? '#158f81' : '#c5d9d4' }}
              >
                {selected.includes(opt) && (
                  <span className="block w-1.5 h-1.5" style={{ background: '#158f81' }} />
                )}
              </span>
              <span
                style={{
                  fontSize: '0.65rem', letterSpacing: '0.12em', textTransform: 'uppercase',
                  fontFamily: "'Barlow', system-ui, sans-serif", fontWeight: 500,
                  color: selected.includes(opt) ? '#0c1e1c' : '#4a6861',
                }}
              >
                {opt}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function Sidebar() {
  const {
    options, optionsLoading,
    yearStart, setYearStart,
    yearEnd, setYearEnd,
    boroughPreset, setBoroughPreset,
    customBoroughs, setCustomBoroughs,
    propertyTypes, setPropertyTypes,
    tenures, setTenures,
  } = useFilters()

  const presets = [
    { key: 'all',    label: 'All Boroughs' },
    { key: 'inner',  label: 'Inner London' },
    { key: 'outer',  label: 'Outer London' },
    { key: 'custom', label: 'Custom' },
  ]

  return (
    <aside
      className="fixed top-0 left-0 h-screen bg-surface-low flex flex-col overflow-y-auto"
      style={{ width: '280px', zIndex: 40, borderRight: '1px solid #c5d9d4' }}
    >
      {/* Brand */}
      <div className="px-6 pt-6 pb-5" style={{ borderBottom: '1px solid #c5d9d4' }}>
        <div
          className="font-serif font-semibold mb-1"
          style={{ fontSize: '1.35rem', color: '#158f81', letterSpacing: '-0.01em' }}
        >
          BrickByBrick
        </div>
        <div className="label-caps text-on-surface-muted">London Property Analytics</div>
      </div>

      {/* Filters */}
      <div className="flex-1 px-6 py-5">
        {optionsLoading || !options ? (
          <div className="space-y-3 mt-2">
            {[80, 60, 70, 50, 60].map((w, i) => (
              <div key={i} className="skeleton h-3" style={{ width: `${w}%` }} />
            ))}
          </div>
        ) : (
          <>
            {/* Time Range */}
            <YearRangeSlider
              label="Time Range"
              min={options.year_min}
              max={options.year_max}
              valueStart={yearStart ?? options.year_min}
              valueEnd={yearEnd ?? options.year_max}
              onChangeStart={setYearStart}
              onChangeEnd={setYearEnd}
            />

            {/* Borough Preset */}
            <FilterSection label="Target Boroughs">
              <div className="grid grid-cols-2 gap-1 mb-3">
                {presets.map(p => (
                  <ToggleChip
                    key={p.key}
                    active={boroughPreset === p.key}
                    onClick={() => setBoroughPreset(p.key)}
                  >
                    {p.label}
                  </ToggleChip>
                ))}
              </div>
              {boroughPreset === 'custom' && (
                <MultiSelect
                  options={options.boroughs || []}
                  selected={customBoroughs}
                  onChange={setCustomBoroughs}
                  placeholder="Select boroughs"
                />
              )}
            </FilterSection>

            {/* Property Class */}
            <FilterSection label="Property Class">
              <div className="flex flex-wrap gap-1.5">
                {(options.property_types || []).map(pt => (
                  <ToggleChip
                    key={pt}
                    active={propertyTypes.includes(pt)}
                    onClick={() =>
                      setPropertyTypes(propertyTypes.includes(pt)
                        ? propertyTypes.filter(x => x !== pt)
                        : [...propertyTypes, pt])
                    }
                  >
                    {pt}
                  </ToggleChip>
                ))}
              </div>
            </FilterSection>

            {/* Tenure Type */}
            <FilterSection label="Tenure Type">
              <div className="flex flex-wrap gap-1.5">
                {(options.tenures || []).map(t => (
                  <ToggleChip
                    key={t}
                    active={tenures.includes(t)}
                    onClick={() =>
                      setTenures(tenures.includes(t)
                        ? tenures.filter(x => x !== t)
                        : [...tenures, t])
                    }
                  >
                    {t}
                  </ToggleChip>
                ))}
              </div>
            </FilterSection>
          </>
        )}
      </div>

      {/* Footer */}
      <div className="px-6 py-4" style={{ borderTop: '1px solid #c5d9d4' }}>
        <p className="label-caps leading-relaxed" style={{ fontSize: '0.6rem' }}>
          HM Land Registry Price Paid Data
          <br />© Crown copyright &amp; database right 2024
          <br />Open Government Licence v3.0
          <br />1995–2026 · 33 London Boroughs
        </p>
      </div>
    </aside>
  )
}
