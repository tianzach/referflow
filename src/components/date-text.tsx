const DATE = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const DATE_TIME = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

/** A date in UTC, so the server render and every viewer read the same day. */
export function DateText({ date, withTime = false }: { date: Date; withTime?: boolean }) {
  const text = (withTime ? DATE_TIME : DATE).format(date);
  return <time dateTime={date.toISOString()}>{withTime ? `${text} UTC` : text}</time>;
}
