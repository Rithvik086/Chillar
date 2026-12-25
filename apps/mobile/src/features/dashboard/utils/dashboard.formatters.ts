import { formatPaise } from "@chillar/core";

export function formatRupees(paise: number, withSign = false): string {
  return formatPaise(paise, { signed: withSign });
}

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(new Date(value));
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
