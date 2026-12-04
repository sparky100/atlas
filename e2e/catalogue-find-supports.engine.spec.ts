/**
 * Find what it supports (proposals/PROPOSAL-catalogue-one-journey.md, PR 3): on
 * the Link step the AI compares each unlinked product's own text with every
 * published capability set. The product list, the proposals, the accept and
 * reject (real edits through the guarded save and the rejected-links table) and
 * the run record are real; only the function's answer is faked, and the fake
 * checks it was sent only the product's own text. Not a
 * golden-path spec: becoming a platform admin needs a service-role insert, so
 * this is an `*.engine.spec.ts`.
 *
 * Needs a real Supabase like every Playwright spec here.
 */
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { createServiceRoleClient, createSupabaseClient } from '../src/db/client';
import { loadEnv } from '../src/db/env';

async function signUpAdmin(page: Page): Promise<void> {
  const env = loadEnv();
  const service = createServiceRoleClient(env);
  const email = `catalogue-supports-${randomUUID()}@example.test`;
  const password = `${randomUUID()}Aa1!`;
  await page.goto('/sign-in');
  await page.getByText("Don't have an account? Create one").click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Your organisations' })).toBeVisible();
  const signedIn = createSupabaseClient(env);
  const { error: signInError } = await signedIn.auth.signInWithPassword({ email, password });
  if (signInError) throw new Error(`catalogue-supports fixture sign-in: ${signInError.message}`);
  const { data, error: userError } = await signedIn.auth.getUser();
  if (userError) throw new Error(`catalogue-supports fixture: ${userError.message}`);
  const { error } = await service.from('platform_admins').insert({ user_id: data.user.id, granted_by: null });
  if (error) throw new Error(`catalogue-supports fixture: ${error.message}`);
  await page.reload();
}


for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`an admin finds what unlinked products support across all sets and accepts and rejects at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const service = createServiceRoleClient(loadEnv());
    const seed = randomUUID().slice(0, 8);
    const suffix = seed.replace(/[0-9]/g, (digit) => String.fromCharCode(103 + Number(digit)));
    const zero = '00000000-0000-0000-0000-000000000000';
    const checked = (result: { error: { message: string } | null }) => { if (result.error) throw new Error(`find-supports seed: ${result.error.message}`); };
    const mapId = randomUUID();
    // Its own sector, so this set is the current one for that sector whatever else the database holds.
    checked(await service.from('capability_maps').insert({ id: mapId, sector: `steptest_${suffix}`, version: 1, status: 'draft', title: `Support set ${suffix}`, summary: 'Support.', source_description: 'Playwright seed.' }));
    checked(await service.from('capability_map_items').insert([
      { id: randomUUID(), map_id: mapId, code: '9.1', parent_code: null, name: `Field scheduling ${suffix}`, description: 'Plan and dispatch field crews.', level: 1, item_order: 10 },
      { id: randomUUID(), map_id: mapId, code: '9.2', parent_code: null, name: `Outage reporting ${suffix}`, description: 'Report outages.', level: 1, item_order: 20 },
    ]));
    checked(await service.from('capability_maps').update({ status: 'published', published_at: new Date().toISOString() }).eq('id', mapId));
    const quote = `schedules field crews across the network ${suffix}`;
    const inserted: { data: { id: string } | null; error: { message: string } | null } = await service.from('catalogue_products').insert({
      code: `000-supports-${suffix}`, product: `000 Supports ${suffix}`, vendor: `Vendor ${suffix}`, summary: `This product ${quote}.`, created_by: zero, updated_by: zero,
    }).select('id').single();
    if (inserted.error || !inserted.data) throw new Error(`find-supports seed: ${inserted.error?.message ?? 'no row'}`);
    const productId = inserted.data.id;

    let outside = 0;
    let calls = 0;
    await page.route('**/functions/v1/catalogue-find-products', async (route) => {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 200, headers: cors, body: 'ok' }); return; }
      calls += 1;
      const body = route.request().postDataJSON() as { purpose?: string; product?: { name: string }; capabilities?: { code: string; name: string }[] };
      if (body.purpose !== 'suggest_links') outside += 1;
      const mine = body.product?.name === `000 Supports ${suffix}`;
      const field = body.capabilities?.find((capability) => capability.name === `Field scheduling ${suffix}`);
      const outage = body.capabilities?.find((capability) => capability.name === `Outage reporting ${suffix}`);
      const suggestions = mine ? [field, outage].flatMap((capability) => capability === undefined ? [] : [{ code: capability.code, howItSupports: `It covers ${capability.name}.`, quote }]) : [];
      await route.fulfill({
        status: 200, headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'ok', inputTokens: 900, outputTokens: 120, model: 'test-model', note: null, dropped: 0, suggestions }),
      });
    });

    await signUpAdmin(page);
    await page.goto('/platform-admin/catalogue');
    await expect(page.getByTestId('catalogue-products-admin')).toHaveAttribute('data-ready', 'true');
    await page.getByLabel('Find a product').fill(suffix);
    await page.getByTestId('step-link').click();
    await expect(page.getByTestId('section-products-link')).toContainText(`000 Supports ${suffix}`);

    // Nothing is sent until the person has seen what a run covers and said start.
    await page.getByTestId('find-supports-start').click();
    await expect(page.getByTestId('find-supports-confirm')).toContainText('AI call');
    await expect(page.getByTestId('find-supports-confirm')).toContainText('No web search, nothing about any organisation');
    expect(calls).toBe(0);
    await page.getByTestId('find-supports-confirm').getByRole('button', { name: 'Start' }).click();
    await expect(page.getByTestId('find-supports-result')).toContainText('2 capabilities suggested for 1 product');
    expect(outside).toBe(0);
    expect((await service.from('catalogue_product_capabilities').select('product_id').eq('product_id', productId)).data).toEqual([]);

    // Each suggestion says which set it is from and the words it relied on, and is the Researcher's.
    const proposals = page.getByTestId('find-supports-proposals');
    await expect(proposals).toContainText('Suggested by the Researcher (AI). Nothing is saved until you accept it.');
    await expect(proposals).toContainText(`Field scheduling ${suffix}`);
    await expect(proposals).toContainText(`Support set ${suffix}, version 1`);
    await expect(proposals).toContainText(`From the product text: “${quote}”`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
    await page.screenshot({ path: `test-results/catalogue-find-supports-${String(viewport.width)}.png`, fullPage: true });

    // Accept one: a real edit through the guarded save.
    await proposals.getByRole('checkbox', { name: new RegExp(`supports Field scheduling ${suffix}`) }).check();
    await proposals.getByRole('button', { name: 'Accept 1 selected' }).click();
    await expect(page.getByRole('status').filter({ hasText: '1 link accepted' })).toBeVisible();
    const links = await service.from('catalogue_product_capabilities').select('capability_map_id,capability_code').eq('product_id', productId);
    expect(links.data).toEqual([{ capability_map_id: mapId, capability_code: '9.1' }]);

    // Reject the other: it needs a reason and is recorded.
    await proposals.getByRole('checkbox', { name: new RegExp(`supports Outage reporting ${suffix}`) }).check();
    await expect(proposals.getByRole('button', { name: 'Reject 1 selected' })).toBeDisabled();
    await proposals.getByLabel('Why reject them (needed to reject)').fill('Not what this product does.');
    await proposals.getByRole('button', { name: 'Reject 1 selected' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'rejected' })).toBeVisible();
    const rejected = await service.from('catalogue_rejected_links').select('capability_code,reason').eq('product_id', productId);
    expect(rejected.data).toEqual([{ capability_code: '9.2', reason: 'Not what this product does.' }]);
  });
}
