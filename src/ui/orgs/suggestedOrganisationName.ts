/**
 * The name offered on the first "Create your organisation" step. On a first sign-in
 * there is no display name yet (it is asked for right after), so the email's first
 * word is the usual source: "stephen.beer+test@example.com" gives "Stephen's organisation".
 * Always editable; never stored until the person presses Create.
 */
export function suggestedOrganisationName(displayName: string | null | undefined, email: string | null | undefined): string {
  const fromDisplay = displayName?.trim().split(/\s+/)[0];
  const fromEmail = email?.split('@')[0]?.split('+')[0]?.split(/[^A-Za-z]+/).find((part) => part.length > 0);
  const first = fromDisplay !== undefined && fromDisplay !== '' ? fromDisplay : fromEmail;
  if (first === undefined || first === '') return 'My organisation';
  return `${first.charAt(0).toUpperCase()}${first.slice(1).toLowerCase()}'s organisation`;
}
