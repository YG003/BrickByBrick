import axios from 'axios'

const BASE_URL = 'http://localhost:8000/api'

const api = axios.create({ baseURL: BASE_URL })

/**
 * Convert filter state to query params object.
 * Omits empty/null/default values so the backend receives clean params.
 */
export function filtersToParams(filters) {
  const params = {}
  if (filters.yearStart != null) params.year_start = filters.yearStart
  if (filters.yearEnd != null) params.year_end = filters.yearEnd
  if (filters.boroughs && filters.boroughs.length > 0) {
    params.boroughs = filters.boroughs.join(',')
  }
  if (filters.propertyTypes && filters.propertyTypes.length > 0) {
    params.property_types = filters.propertyTypes.join(',')
  }
  if (filters.tenures && filters.tenures.length > 0) {
    params.tenures = filters.tenures.join(',')
  }
  return params
}

export const fetchFilterOptions = () =>
  api.get('/filters/options').then(r => r.data)

export const fetchSummary = (filters) =>
  api.get('/summary', { params: filtersToParams(filters) }).then(r => r.data)

export const fetchYearlyTrends = (filters) =>
  api.get('/trends/yearly', { params: filtersToParams(filters) }).then(r => r.data)

export const fetchTrendsByType = (filters) =>
  api.get('/trends/by-type', { params: filtersToParams(filters) }).then(r => r.data)

export const fetchBoroughMap = (filters) =>
  api.get('/boroughs/map', { params: filtersToParams(filters) }).then(r => r.data)

export const fetchBoroughRankings = (filters, sortBy = 'highest', limit = 15) =>
  api.get('/boroughs/rankings', {
    params: { ...filtersToParams(filters), sort_by: sortBy, limit }
  }).then(r => r.data)

export const fetchDistributionBrackets = (filters) =>
  api.get('/distribution/brackets', { params: filtersToParams(filters) }).then(r => r.data)

export const fetchDistributionStats = (filters) =>
  api.get('/distribution/stats', { params: filtersToParams(filters) }).then(r => r.data)

export const fetchTenureByBorough = (filters) =>
  api.get('/tenure/by-borough', { params: filtersToParams(filters) }).then(r => r.data)

export const fetchYoYGrowth = (filters) =>
  api.get('/growth/yoy', { params: filtersToParams(filters) }).then(r => r.data)

export const fetchBoroughTrends = (boroughs, filters) =>
  api.get('/boroughs/trends', {
    params: {
      boroughs: boroughs.join(','),
      ...(filters?.yearStart != null ? { year_start: filters.yearStart } : {}),
      ...(filters?.yearEnd != null ? { year_end: filters.yearEnd } : {}),
    }
  }).then(r => r.data)

export default api
