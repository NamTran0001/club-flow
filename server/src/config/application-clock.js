// APP_TODAY pins the application clock to noon in Vietnam on a demo date.
export function getEffectiveApplicationTime() {
  const demoDate = process.env.APP_TODAY?.trim();
  if (!demoDate) return Date.now();

  const instant = /^\d{4}-\d{2}-\d{2}$/.test(demoDate)
    ? Date.parse(`${demoDate}T12:00:00+07:00`)
    : NaN;

  // Noon in Vietnam falls on the same UTC date. The round trip detects
  // calendar values that Date.parse normalizes, such as February 30.
  if (!Number.isFinite(instant) || new Date(instant).toISOString().slice(0, 10) !== demoDate) {
    throw new Error('APP_TODAY must be a valid calendar date in YYYY-MM-DD format');
  }

  return instant;
}
