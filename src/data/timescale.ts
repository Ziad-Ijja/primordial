/** Phanerozoic periods: base in Ma and official colour, ICS International Chronostratigraphic Chart. */
export const TIMESCALE = [
  { name: 'Cambrien', from: 538.8, color: '#7fa056', era: 'cambrian' },
  { name: 'Ordovicien', from: 486.85, color: '#009270' },
  { name: 'Silurien', from: 443.1, color: '#b3e1b6' },
  { name: 'Dévonien', from: 419.62, color: '#cb8c37' },
  { name: 'Carbonifère', from: 358.86, color: '#67a599', era: 'carboniferous' },
  { name: 'Permien', from: 298.9, color: '#f04028', era: 'permian' },
  { name: 'Trias', from: 251.902, color: '#812b92' },
  { name: 'Jurassique', from: 201.4, color: '#34b2c9' },
  { name: 'Crétacé', from: 143.1, color: '#7fc64e' },
  { name: 'Paléogène', from: 66, color: '#fd9a52' },
  { name: 'Néogène', from: 23.04, color: '#ffe619' },
  { name: 'Quaternaire', from: 2.58, color: '#f9f97f' },
] as const

/** Eras of the Phanerozoic, same chart. Each one runs to the start of the next. */
export const ERATHEMS = [
  { name: 'Paléozoïque', from: 538.8 },
  { name: 'Mésozoïque', from: 251.902 },
  { name: 'Cénozoïque', from: 66 },
] as const

/** Start and end of a period, in Ma. */
export function boundsOf(era: string) {
  const i = TIMESCALE.findIndex((p) => 'era' in p && p.era === era)
  return { from: TIMESCALE[i]?.from ?? 0, to: TIMESCALE[i + 1]?.from ?? 0 }
}
