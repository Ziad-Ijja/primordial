import type { ReactNode } from 'react'

/** A part of a record, shown on its own under a tab. */
export interface Chapter {
  id: string
  label: string
  /** Number of entries, for the chapters that are lists. */
  count?: number
  body: ReactNode
}

/**
 * What the catalogue shows for one level of the navigation (time, place, organism, word). A new level is one more
 * function returning a View; new content is one more chapter. The shell in Catalogue.tsx does not change.
 */
export interface View {
  /** The chapter being read is remembered per level, so that two continents can be compared on the same one. */
  level: 'era' | 'region' | 'taxon' | 'term'
  title: string
  /** Names of genera are set in italics. */
  genus?: boolean
  summary: ReactNode
  chapters: Chapter[]
}
