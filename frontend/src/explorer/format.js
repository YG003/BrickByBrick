// Small helpers for writing numbers the way people read them.
export const gbp = (n) => '£' + Math.round(n).toLocaleString('en-GB')
export const short = (n) =>
  n >= 999500 ? '£' + (n / 1e6).toFixed(2).replace(/0$/, '') + 'm' : '£' + Math.round(n / 1000) + 'k'
export const num = (n) => n.toLocaleString('en-GB')
export const Y0 = 1995
export const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th')
export const TYPE = ['homes', 'flats', 'terraced houses', 'semi-detached houses', 'detached houses']
