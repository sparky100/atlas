/**
 * Set aside (don't publish), real database: a platform admin sets a draft aside with a reason
 * (the server stamps who and when, ignoring any name sent), it leaves the review queue and the
 * claim checks, searches still count it as in the library, it cannot be published until brought
 * back, a published product cannot be set aside, nothing is deleted, and a signed-in user from
 * another organisation (not a platform admin) cannot do any of it.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServiceRoleClient, createSupabaseClient, type Client } from './client';
import { loadEnv } from './env';
import {
  bringBackCatalogueProduct, listClaimsForCheck, listClaimsWaitingForReview, listCatalogueProducts, listLibraryProductKeys,
  publishCatalogueProduct, readCatalogueProduct, reviewProductClaims, saveCatalogueProduct, setAsideCatalogueProduct,
} from './catalogueAdmin';

const env = loadEnv();
const service = createServiceRoleClient(env);
// Letters only: a hex tail such as 3cad reads as a currency code to the no-prices rule.
const suffix = randomUUID().slice(0, 8).replace(/[0-9]/g, (digit) => String.fromCharCode(103 + Number(digit)));

function check(result: { error: { message: string } | null }): void {
  if (result.error) throw new Error(result.error.message);
}

async function signedIn(label: string): Promise<{ id: string; client: Client }> {
  const email = `set-aside-${label}-${randomUUID()}@example.test`;
  const password = `${randomUUID()}Aa1!`;
  const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw new Error(created.error.message);
  const client = createSupabaseClient(env);
  check(await client.auth.signInWithPassword({ email, password }));
  return { id: created.data.user.id, client };
}

describe('catalogue set aside, real database', () => {
  let admin: { id: string; client: Client };
  let outside: { id: string; client: Client };
  let draftId = '';
  let liveId = '';
  const content = (code: string, product: string) => ({
    code: `${code}-${suffix}`, product, vendor: `Asidevendor ${suffix}`, summary: 'Used by the set aside test.', capabilities: [],
    claims: [{ position: 1, kind: 'functional' as const, statement: `${product} is described by the vendor.`, sourceUrl: `https://example.test/${code}-${suffix}`, sourceDate: '2026-11-28' }],
  });

  beforeAll(async () => {
    admin = await signedIn('admin');
    outside = await signedIn('outside');
    check(await service.from('platform_admins').insert({ user_id: admin.id, granted_by: null }));
    draftId = (await saveCatalogueProduct(admin.client, null, 0, content('aside-draft', `Asidedraft ${suffix}`))).productId;
    liveId = (await saveCatalogueProduct(admin.client, null, 0, content('aside-live', `Asidelive ${suffix}`))).productId;
  });

  afterAll(async () => {
    await service.from('platform_admins').delete().eq('user_id', admin.id);
    for (const user of [admin, outside]) { await user.client.auth.signOut(); await service.auth.admin.deleteUser(user.id); }
  });

  it('refuses a signed-in user who is not a platform admin, and changes nothing', async () => {
    await expect(setAsideCatalogueProduct(outside.client, draftId, 'Trying it.')).rejects.toThrow(/platform admin required/);
    await expect(bringBackCatalogueProduct(outside.client, draftId)).rejects.toThrow(/platform admin required/);
    const row = await service.from('catalogue_products').select('set_aside_at').eq('id', draftId).single();
    expect((row.data as { set_aside_at: string | null }).set_aside_at).toBeNull();
  });

  it('sets a draft aside with a reason, stamps who and when, and takes it out of the review queue and claim checks', async () => {
    await expect(setAsideCatalogueProduct(admin.client, draftId, '   ')).rejects.toThrow(/reason/);
    expect((await listClaimsWaitingForReview(admin.client)).claims.some((claim) => claim.productId === draftId)).toBe(true);
    await setAsideCatalogueProduct(admin.client, draftId, 'Not needed for the demo.');
    const detail = await readCatalogueProduct(admin.client, draftId);
    expect(detail.product.set_aside_reason).toBe('Not needed for the demo.');
    expect(detail.product.set_aside_at).not.toBeNull();
    expect(detail.product.set_aside_by_name).not.toBeNull();
    const summary = (await listCatalogueProducts(admin.client)).find((row) => row.id === draftId);
    expect(summary?.setAside?.reason).toBe('Not needed for the demo.');
    expect((await listClaimsWaitingForReview(admin.client)).claims.some((claim) => claim.productId === draftId)).toBe(false);
    expect((await listClaimsForCheck(admin.client)).some((claim) => claim.productId === draftId)).toBe(false);
    const events = await service.from('catalogue_product_events').select('action,note').eq('product_id', draftId).order('happened_at');
    expect((events.data as { action: string; note: string | null }[]).map((event) => event.action)).toEqual(['created', 'set_aside']);
    await expect(setAsideCatalogueProduct(admin.client, draftId, 'Again.')).rejects.toThrow(/already set aside/);
  });

  it('still counts it as in the library, so a search or load does not add it again, and cannot publish it until it is brought back', async () => {
    expect((await listLibraryProductKeys(admin.client)).some((row) => row.id === draftId)).toBe(true);
    await reviewProductClaims(admin.client, draftId, (await readCatalogueProduct(admin.client, draftId)).claimReviews.map((review) => review.claimId));
    await expect(publishCatalogueProduct(admin.client, draftId)).rejects.toThrow(/set aside/);
    await bringBackCatalogueProduct(admin.client, draftId);
    const back = await readCatalogueProduct(admin.client, draftId);
    expect(back.product.set_aside_at).toBeNull();
    expect(back.product.set_aside_reason).toBeNull();
    expect((await listClaimsForCheck(admin.client)).some((claim) => claim.productId === draftId)).toBe(true);
    await expect(bringBackCatalogueProduct(admin.client, draftId)).rejects.toThrow(/not set aside/);
    const events = await service.from('catalogue_product_events').select('action').eq('product_id', draftId).order('happened_at');
    // Saving may record other events (for example "saved") between these, so check these four appear in this order and that nothing was published.
    const actions = (events.data as { action: string }[]).map((event) => event.action);
    expect(actions.filter((action) => ['created', 'set_aside', 'reviewed', 'brought_back', 'published'].includes(action)).filter((action, index, all) => index === 0 || action !== all[index - 1])).toEqual(['created', 'set_aside', 'reviewed', 'brought_back']);
  });

  it('refuses to set aside a published product: it is withdrawn instead', async () => {
    const detail = await readCatalogueProduct(admin.client, liveId);
    await reviewProductClaims(admin.client, liveId, detail.claimReviews.map((review) => review.claimId));
    // A published product needs a capability link: seed one shared capability, as the e2e specs do.
    const capabilityId = randomUUID();
    const name = `Asidecap ${suffix}`;
    check(await service.from('reference_capabilities').insert({ id: capabilityId, stable_key: `aside-cap-${suffix}` }));
    check(await service.from('reference_capability_revisions').insert({ capability_id: capabilityId, revision: 1, name, definition: `${name} definition.`, status: 'published', published_at: new Date().toISOString() }));
    await saveCatalogueProduct(admin.client, liveId, (await readCatalogueProduct(admin.client, liveId)).product.edit_revision, {
      ...detail.content, generalCapabilities: [{ capabilityId, howItSupports: 'Used by the set aside test.' }],
      claims: detail.content.claims.map((claim) => ({ ...claim, review: true })),
    });
    await publishCatalogueProduct(admin.client, liveId);
    await expect(setAsideCatalogueProduct(admin.client, liveId, 'Too late.')).rejects.toThrow(/published/);
  });
});
