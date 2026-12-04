/**
 * A lead's display name from its two name fields: "Ann Lee", "Ann", or null when both are empty.
 * One definition, so the list, the detail page, the overview, the AI prompt and the alerts all
 * show the same name.
 */
export function personName(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
): string | null {
  return [firstName, lastName].filter(Boolean).join(' ') || null;
}
