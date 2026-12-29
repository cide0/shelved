// The calendar of the users. The browser sends its time zone, and the backend finds out what day it is there.
import type { FormErrors } from '../../shared/accounts.ts'

export const unknownZone: { errors: FormErrors } = { errors: { form: 'The time zone of your device is not known.' } }

/** Whether it is the name of a time zone, such as "Europe/Berlin". An offset like "+02:00" is none. */
export function isTimeZone(zone: unknown): zone is string {
  if (typeof zone !== 'string' || !/^[a-z]/i.test(zone)) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
    return true
  } catch {
    return false
  }
}

/** For requests that also work without the time zone, such as saving a book. */
export const zoneOrUtc = (zone: unknown): string => (isTimeZone(zone) ? zone : 'UTC')

/** Such as "2026-12-24". */
export const today = (zone: string): string =>
  Temporal.Instant.fromEpochMilliseconds(Date.now()).toZonedDateTimeISO(zone).toPlainDate().toString()
