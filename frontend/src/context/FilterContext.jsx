import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import { fetchFilterOptions } from '../api/client'

const FilterContext = createContext(null)

export const INNER_LONDON = [
  'Camden', 'City Of London', 'City Of Westminster', 'Hackney',
  'Hammersmith And Fulham', 'Haringey', 'Islington', 'Kensington And Chelsea',
  'Lambeth', 'Lewisham', 'Newham', 'Southwark', 'Tower Hamlets', 'Wandsworth'
]

export function FilterProvider({ children }) {
  const [options, setOptions] = useState(null)
  const [optionsLoading, setOptionsLoading] = useState(true)

  // Filter state
  const [yearStart, setYearStart] = useState(null)
  const [yearEnd, setYearEnd] = useState(null)
  const [boroughPreset, setBoroughPreset] = useState('all') // 'all'|'inner'|'outer'|'custom'
  const [customBoroughs, setCustomBoroughs] = useState([])
  const [propertyTypes, setPropertyTypes] = useState([])
  const [tenures, setTenures] = useState([])

  // Debounced active filters (used for all API calls)
  const [activeFilters, setActiveFilters] = useState({})
  const debounceRef = useRef(null)

  useEffect(() => {
    setOptionsLoading(true)
    fetchFilterOptions()
      .then(data => {
        setOptions(data)
        setYearStart(data.year_min)
        setYearEnd(data.year_max)
        setPropertyTypes(data.property_types || [])
        setTenures(data.tenures || [])
      })
      .catch(console.error)
      .finally(() => setOptionsLoading(false))
  }, [])

  // Derive active boroughs from preset
  const getActiveBoroughs = useCallback(() => {
    if (!options) return []
    if (boroughPreset === 'all') return []
    if (boroughPreset === 'inner') return INNER_LONDON
    if (boroughPreset === 'outer') {
      return (options.boroughs || []).filter(b => !INNER_LONDON.includes(b))
    }
    return customBoroughs
  }, [boroughPreset, customBoroughs, options])

  // Recompute activeFilters whenever filter state changes
  const scheduleUpdate = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      setActiveFilters({
        yearStart,
        yearEnd,
        boroughs: getActiveBoroughs(),
        propertyTypes,
        tenures,
      })
    }, 300)
  }, [yearStart, yearEnd, getActiveBoroughs, propertyTypes, tenures])

  useEffect(() => {
    if (options) scheduleUpdate()
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [yearStart, yearEnd, boroughPreset, customBoroughs, propertyTypes, tenures, options])

  return (
    <FilterContext.Provider value={{
      options,
      optionsLoading,
      yearStart, setYearStart,
      yearEnd, setYearEnd,
      boroughPreset, setBoroughPreset,
      customBoroughs, setCustomBoroughs,
      propertyTypes, setPropertyTypes,
      tenures, setTenures,
      activeFilters,
    }}>
      {children}
    </FilterContext.Provider>
  )
}

export const useFilters = () => {
  const ctx = useContext(FilterContext)
  if (!ctx) throw new Error('useFilters must be used inside FilterProvider')
  return ctx
}
