import { formatPaise } from "@chillar/core";

export function formatRupees(paise: number, withSign = false): string {
  return formatPaise(paise, { signed: withSign });
}

/** Shows the year only when it is not the current one. */
export function formatDate(value: string, now: Date = new Date()): string {
  const date = new Date(value);
  const year = date.getFullYear() === now.getFullYear() ? undefined : "numeric";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year }).format(date);
}

export function memberCountLabel(count: number): string {
  return `${count} ${count === 1 ? "member" : "members"}`;
}

export function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  return hour < 17 ? "Good afternoon" : "Good evening";
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || "there";
}

export function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
}

export function relativeActivityDate(value: string | null): string {
  return value ? formatDate(value) : "No activity yet";
}
