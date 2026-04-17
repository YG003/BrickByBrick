import { useState, useEffect, useRef } from 'react'

/**
 * Generic hook for fetching data that re-fetches when activeFilters changes.
 * fetchFn receives activeFilters as its argument.
 */
export function useApiData(fetchFn, activeFilters, deps = []) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const abortRef = useRef(null)

  useEffect(() => {
    // Don't fetch if filters haven't been initialised yet
    if (activeFilters == null || Object.keys(activeFilters).length === 0) return

    setLoading(true)
    setError(null)

    let cancelled = false
    ;(async () => {
      try {
        const result = await fetchFn(activeFilters)
        if (!cancelled) {
          setData(result)
          setError(null)
        }
      } catch (err) {
        if (!cancelled) setError(err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => { cancelled = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFilters, ...deps])

  return { data, loading, error }
}
