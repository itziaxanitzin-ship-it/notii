export function getLocalDateParts(date = new Date()): {
  dateStr: string;
  hour: number;
  minute: number;
  cycleMinute: 0 | 30;
} {
  const tz = process.env.APP_TIMEZONE || "America/Mexico_City";
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = fmt.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || "00";
  const dateStr = `${get("year")}-${get("month")}-${get("day")}`;
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute")) % 60;
  const cycleMinute: 0 | 30 = minute >= 30 ? 30 : 0;
  return { dateStr, hour, minute, cycleMinute };
}

export function formatCycleSlot(hour: number, minute = 0): string {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}
