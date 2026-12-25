/** French formatting shared by the sheets. Units are always spelled out. */
export const fr = (n: number, digits = 0) =>
  n.toLocaleString('fr-FR', { maximumFractionDigits: digits }).replace('-', '−')

export const plural = (n: number, one: string, many = `${one}s`) => `${fr(n)}\u00a0${n >= 2 ? many : one}`

/** One decimal under 10, none above: the maps do not support more. */
export const million = (km2: number) => {
  if (km2 < 1) return `${fr(Math.round(km2 * 100) * 10_000)}\u00a0km²`
  return `${fr(km2, km2 < 10 ? 1 : 0)}\u00a0million${km2 >= 2 ? 's' : ''} de\u00a0km²`
}

export const latitude = (deg: number) =>
  deg === 0 ? 'l’équateur' : `${fr(Math.abs(deg))}°\u00a0${deg < 0 ? 'Sud' : 'Nord'}`

const YARDSTICKS = [
  { name: 'l’Afrique', km2: 30.4 },
  { name: 'l’Australie', km2: 7.7 },
  { name: 'la France métropolitaine', km2: 0.55 },
]

/** Area told as a multiple of a country or continent people can picture. */
export function compare(km2: number) {
  const y = YARDSTICKS.find((y) => km2 >= y.km2 * 0.85)
  if (!y) return `${fr(km2 / 0.55, 1)} fois la France métropolitaine`
  const times = km2 / y.km2
  if (times < 1.15) return `à peu près ${y.name}`
  return `environ ${fr(times, times < 3 ? 1 : 0)} fois ${y.name}`
}
