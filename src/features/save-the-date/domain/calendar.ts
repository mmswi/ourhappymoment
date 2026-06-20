// Pure .ics (VEVENT) builder for "add to calendar" on the save-the-date landing. UTC instants.
type IcsInput = { coupleNames: string; eventDate: Date; url: string; uid: string }

const toIcsUtc = (date: Date): string => `${date.toISOString().replace(/[-:]/g, '').split('.')[0]}Z`

export const buildIcs = ({ coupleNames, eventDate, url, uid }: IcsInput): string => {
  const stamp = toIcsUtc(eventDate)
  // All-day-ish: a single instant; calendars accept DTSTART=DTEND for a marker.
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ourhappymoment//save-the-date//EN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${stamp}`,
    `SUMMARY:${coupleNames}`,
    `URL:${url}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
}
