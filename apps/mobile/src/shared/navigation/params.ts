/** A route parameter can arrive as a list when a link repeats it. The first one counts. */
export function singleParam(
  value: string | string[] | undefined,
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
