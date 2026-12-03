/**
 * Organisation slugs are unique across the whole service (`organisations_slug_key`)
 * and must match `^[a-z0-9-]{3,63}$`. A person's own name is a common slug base
 * ("simon"), so a clash is normal, not an error: the caller tries the next
 * candidate. Candidates are deterministic (build rule 6) — the suffix is taken
 * from the user's own id, never from `Math.random`.
 */

const MAX_BASE = 48;

export function slugifyOrganisationName(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** The first slug to try, then up to `count - 1` fallbacks: `base`, `base-<6 chars of id>`, `base-<10 chars>`, `base-<10 chars>-2` ... */
export function organisationSlugCandidates(name: string, userId: string, count = 5): string[] {
  let base = slugifyOrganisationName(name).slice(0, MAX_BASE).replace(/-+$/g, '');
  if (base.length === 0) base = 'personal';
  if (base.length < 3) base = `${base}-workspace`;
  const compact = userId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const out = [base];
  if (compact.length >= 6) out.push(`${base}-${compact.slice(0, 6)}`);
  if (compact.length >= 10) out.push(`${base}-${compact.slice(0, 10)}`);
  for (let n = 2; out.length < count; n += 1) out.push(`${base}-${compact.slice(0, 10)}-${String(n)}`);
  return out.slice(0, count);
}
