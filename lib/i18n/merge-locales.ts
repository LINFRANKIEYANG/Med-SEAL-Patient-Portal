/** Shallow-merge top-level namespace objects from multiple locale JSON imports. */
export function mergeTranslations(...parts: object[]): Record<string, unknown> {
  return Object.assign({}, ...parts) as Record<string, unknown>;
}
