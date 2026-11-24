/**
 * Escapes all RegExp metacharacters in a user-supplied string so it can be safely
 * passed to `new RegExp(...)` without throwing SyntaxError or allowing ReDoS.
 */
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
