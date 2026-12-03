import { describe, expect, it } from 'vitest';
import { createOrganisation, OrganisationSlugTakenError } from './organisations';
import type { Client } from './client';

function clientFailingWith(error: { code?: string; message: string }): Client {
  const chain = { insert: () => chain, select: () => chain, single: () => Promise.resolve({ data: null, error }) };
  return { from: () => chain } as unknown as Client;
}
const input = { id: 'o1', name: 'Simon', slug: 'simon', createdBy: 'u1' };

describe('createOrganisation', () => {
  it('reports a slug clash as OrganisationSlugTakenError so the caller can pick another', async () => {
    const c = clientFailingWith({ code: '23505', message: 'duplicate key value violates unique constraint "organisations_slug_key"' });
    await expect(createOrganisation(c, input)).rejects.toBeInstanceOf(OrganisationSlugTakenError);
  });
  it('leaves other failures as ordinary errors', async () => {
    const c = clientFailingWith({ code: '42501', message: 'permission denied' });
    await expect(createOrganisation(c, input)).rejects.not.toBeInstanceOf(OrganisationSlugTakenError);
  });
});
