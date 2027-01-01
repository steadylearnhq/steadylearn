import { COURSES, DOMAINS, TOTAL_LESSONS } from '../../data/catalog'

export const FREE_COURSE = COURSES.find((c) => c.isFree)!

export type Feature = { label: string; meta?: string }

export const PRICE = '$24'
export const VAT = 'VAT included'
export const PERIOD = `per month, ${VAT}`

/** What a subscription gives, as the review before payment lists it. */
export const SUBSCRIPTION_FEATURES: Feature[] = [
  { label: `All ${COURSES.length} courses`, meta: `${DOMAINS.length} subjects, ${TOTAL_LESSONS} lessons` },
  { label: 'New courses as they come out' },
  { label: 'Calibration across every subject' },
  { label: 'Cancel any time', meta: 'Your courses stay open to the end of the month' },
]
