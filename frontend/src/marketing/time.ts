export function wall(value: string, zone: string) {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(value))
  const x = Object.fromEntries(parts.map((p) => [p.type, p.value]))
  return x.year + '-' + x.month + '-' + x.day + 'T' + x.hour + ':' + x.minute
}
export function utc(value: string, zone: string) {
  const baseline = Date.parse(value + 'Z')
  let time = baseline
  for (let n = 0; n < 3; n++) time += baseline - Date.parse(wall(new Date(time).toISOString(), zone) + 'Z')
  const iso = new Date(time).toISOString()
  // Reject ambiguous fall-back times as well as missing spring-forward times.
  const repeated = [-120, -60, -30, 30, 60, 120].some(
    (minutes) => wall(new Date(time + minutes * 60000).toISOString(), zone) === value
  )
  if (repeated || wall(iso, zone) !== value || time <= Date.now()) throw Error('time')
  return iso
}
