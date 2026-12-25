export function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  return hour < 17 ? "Good afternoon" : "Good evening";
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || "there";
}
