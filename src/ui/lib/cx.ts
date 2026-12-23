/** Joins class names, skipping falsy values. Internal to src/ui. */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
