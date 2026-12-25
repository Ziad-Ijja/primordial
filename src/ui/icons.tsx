/** Line drawings on a grid of 20, one stroke width, in the colour of the text beside them. */
const PATHS = {
  back: 'M16.5 10h-13M9 4.5L3.5 10 9 15.5',
  labels: 'M3 4.5h8l5.5 5.5-5.5 5.5H3zM6.5 10h.01',
  graticule:
    'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM2.5 10h15M10 2.5c-5 4.5-5 10.5 0 15M10 2.5c5 4.5 5 10.5 0 15',
  coasts:
    'M6 3c1.8-.8 3.2.6 5 .4s3.3 1.3 4 3 1.8 1.2 1.5 2.6-2.3 1.7-2.5 3.5-1.2 4.5-3 4.5-1.8-2.2-2.3-3.9-.2-2.6-1.7-3.3S3.2 9 3.2 7 4.4 3.7 6 3z',
  clouds: 'M5.5 15.5a3.25 3.25 0 0 1-.3-6.5 4.75 4.75 0 0 1 9.2-.6 3.6 3.6 0 0 1 .1 7.1z',
  rotate: 'M16.5 10a6.5 6.5 0 1 1-2.2-4.9M14.8 2v3.5h-3.5',
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
