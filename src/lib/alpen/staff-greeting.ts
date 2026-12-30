export function staffGreeting(date: Date = new Date()) {
  const hour = Number(
    new Intl.DateTimeFormat("de-CH", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: "Europe/Zurich",
    })
      .formatToParts(date)
      .find((part) => part.type === "hour")?.value,
  );

  if (hour >= 5 && hour < 11) return "Guten Morgen";
  if (hour >= 11 && hour < 17) return "Hey zurück";
  if (hour >= 17 && hour < 22) return "Guten Abend";
  return "Noch wach?";
}
