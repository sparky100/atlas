# Platform administrator

Atlas's first cross-org role. Everything else in this product is scoped to
one organisation (owner/architect/contributor/viewer, `member_role` — see
`docs/SPEC-data-model.md` §9 and `docs/ADR-000-foundations.md`'s ADR-009).
A platform administrator is scoped to the whole deployment instead.

For the short "where do I start and how do I keep it up" guide to the product library, see `docs/GUIDE-catalogue-build-and-upkeep.md`.

## What a platform admin can do today

These are reached from `/platform-admin`, each on its own route (the section
opens with a nav and every area has a URL that survives refresh). Nothing
else in this product checks platform-admin status.

1. **See every organisation and person** (read-only) at `/platform-admin`.
   The Organisations list shows created date, people, elements on main,
   changes and active people in the last 30 days, last sign-in and last
   change. The People list shows email, each organisation with role and join
   date, sign-up date, last sign-in and last change, with a search by email.
   Anything with no sign-in or change in 30 days gets a "Not used in 30+ days"
   marker. Counts and dates only; no element names or other model content.
   "Last signed in" comes from `auth.users.last_sign_in_at`; "last change" is
   the newest commit the person (or organisation) made, so a read-only user
   shows "Never" for changes. Both come from
   `atlas.platform_admin_organisations()` / `atlas.platform_admin_people()`
   (`20261114080000_platform_admin_overview.sql`), which raise unless
   `atlas.is_platform_admin()` is exactly true (written `is not true`, so a
   NULL cannot pass), never consult org roles, and so refuse an organisation
   Owner.
2. **View and change `llm-proxy`'s own application-level settings** at
   `/platform-admin/llm-proxy` (provider, model, per-org rate-limit cap,
   optionally the API key).
3. **Edit the platform capability sets and the product catalogue**:
   `/platform-admin/capability-sets` lists sectors and versions, a version has
   its own read-only page, and a draft has its own editor;
   `/platform-admin/catalogue` lists the product library, and
   `/platform-admin/catalogue/sectors` lists the sector catalogues and their
   drafts. Capability sets use a guarded draft workspace and publish one fixed
   `capability_maps` version (`docs/ADR-037-platform-capability-set-editor.md`).
   The product catalogue has one row per real product. A product links once to a
   shared capability (the general capabilities, the same in every sector) or to
   a sector capability, and a sector link carries over to that sector's newer
   capability sets by its code. The product files under `content/catalogue` were loaded into the library once (as claims waiting for review) and are history now: the loader scripts refuse to write to the live project. Sector catalogues are fixed
   publication snapshots that select products and pin one published set
   (`docs/ADR-038-product-catalogue-admin.md`). Both editors are
   platform-admin-only; ordinary organisation owners cannot reach them.
   `/platform-admin/catalogue/review` ("Waiting for review") lists every
   product claim that is drafted and not yet reviewed. A claim is drafted
   first (typed by a person, loaded from a file, or later found by the
   Researcher) and reviewed second. Anyone with platform admin rights can
   review, including the person who drafted the claim. The server records who
   drafted and who reviewed each claim, with dates, and who published a
   catalogue version, and a product cannot be published while any of its claims
   is waiting for review.
   **Claims to review is one flat list (4 December 2026).** Each row shows the
   product, the full statement, the source as a link that opens in a new tab,
   the source date, where the claim came from and what the AI check said
   ("still supported", "could not confirm" or "not run"). Press "Mark reviewed by
   me" on a row, or tick rows and press "Mark N selected as reviewed by me",
   which asks once. Nothing is ticked at first. Search and the filters for where
   it came from and the AI check help you take the claims in an order that suits
   you; the AI result never marks a claim reviewed, only you do. Each product is
   marked through its checked save, one by one, so a failure is named and the
   rest still go through. Fix a claim's wording on its product page (the product
   name is a link).
   **Two pages, one pattern (28 November 2026).** **Waiting for review** holds
   only what needs a person to decide, in five blocks: Claims to review, Claims
   to look at, Source links to look at, Possible duplicates and Suggested
   platforms. **Add products** (`/platform-admin/catalogue/add`, the button on Products) gathers the ways to add products: type one, load your own research, or let the Researcher search; products the Researcher finds are checked against every published capability set automatically. **Find and check** (`/platform-admin/catalogue/tools`, in the
   Product library group) holds the tools that run and report: Monthly check,
   Check source links and claims, Find new products and Find products for a
   set. Every block has the same header (title, how many are waiting, one line
   on what to do) and opens and closes the same way; the first block with
   something waiting opens, and a block with nothing waiting is dimmed and still
   opens. Where this text says "the same screen" or "also on Waiting for
   review" below for a tool, read Find and check; the lists of what to look at
   stay on Waiting for review.
   The same screen has a **Source links** section: **Check source links**
   requests each distinct claim source link once (public https pages only, no
   AI) and saves the result, with the date and your name, as **Works**,
   **Moved**, **Gone** or **Could not check**. Links that are not working are
   listed with the product and claim that cite them, and the product editor says
   what was found for each claim's link. A check only records what was found: it
   never edits a claim or unpublishes a product. It needs the
   `catalogue-link-check` function deployed (`pnpm functions:deploy:catalogue-link-check`);
   until then the screen says the checker is not available.
   Links that are not working are grouped as **Moved**, **Gone** and **Could not
   check**, each closed until you open it, with counts and a search box. For a
   **Moved** link you can **Use the new address** (the claims that cite it are
   edited through the guarded save, recorded with your name; the product shows
   "published, with changes" and its claims need review again), **Keep the old
   address** (hides it for 90 days), or **Check the claims against it** (the AI
   reads the new page; results appear under Claims). One button accepts all the
   moved links that stay on the same site in one go; a move to a different site or
   a different part of the site is only offered one at a time. For a **Gone** link
   you can **Check again**, **Replace the address** (the new address is checked and
   must work) or **Keep for now** (hides it for 30 days); **Could not check** has
   **Check again** and **Keep for now**. A kept link shows who kept it and when, can
   be brought back, and returns to the list by itself when the date passes or the
   next check finds something different.
   Below it, **Claims against their sources** has **Check claims against their
   sources**: the AI reads each claim's page and says whether it is still
   supported, has changed, or it can't tell. It must quote a sentence from the
   page, and the quote is verified against the page text; without a real quote
   the answer is saved as "Can't tell", never "Still supported". Claims that
   changed or can't be told are listed under **Claims to look at**, marked as
   checked by the AI and not by a person; **I looked: it still stands** records
   your name and the date. A claim that could not be checked is never shown
   as checked: if the page could not be read it is listed as **Not checked**
   with the reason, and if the call to the AI failed (for example the key was
   refused) nothing is saved, the run stops after a batch that all failed, and
   the page says why. Those claims stay waiting for a check. The check only flags: it never edits a claim or
   unpublishes a product, and it uses the platform AI key. There is no daily token limit
   (Simon, 2026-12-04); each request is limited to 5 claims, and the platform's own
   spending limit is the backstop. It needs the
   `catalogue-claim-check` function deployed
   (`pnpm functions:deploy:catalogue-claim-check`) and the platform AI key set.
   Above both, **Monthly check** has a switch, **Check source links and claims
   every month**, which starts off. Switching it on or off records your name
   and the date. While it is on, a database job calls the
   `catalogue-monthly-check` function on days 1 to 3 of each month, every 30
   minutes from 03:00 to 05:30 UTC. Each call checks a batch of 20 claims that
   have no check from the last 25 days: links first, then the claims, with the
   same quote rule as the buttons, and no daily token limit. Results are
   saved as "Monthly check (switched on by <your name>)". **Latest checks**
   lists the last five runs, by a person or by the monthly job, with links and
   claims checked, how many need a look, and tokens used. It only flags.
   One-off setup after the function is deployed
   (`pnpm functions:deploy:catalogue-monthly-check`, which turns off the
   Supabase sign-in check because the caller is the database job): store the
   function's address in Vault as `catalogue:schedule_url`. Until it is set, or
   while the switch is off, the job does nothing. The shared secret is created
   by the migration inside the database and is never shown.
   **Find new products** (on Find and check) finds products for one
   capability. Choose a published capability set, search for and pick a
   capability, and press **Find products for this capability**. The platform AI
   searches the public web (at most 5 searches, 8 products) and must quote one
   sentence from the vendor's page for every claim; the quote is verified against
   the page, and a product with no verified claim is dropped. Products already in
   the library (same vendor and name) are shown and not duplicated. New ones are
   saved as drafts linked to that capability, with claims marked "Found by the
   Researcher" and dated today; nothing is published. Only the capability's name
   and definition, the sector and the word "product" are sent to the provider.
   There is no daily token limit, and every run appears in
   **Latest checks**. It needs the `catalogue-find-products` function deployed
   (`pnpm functions:deploy:catalogue-find-products`), the platform AI key set, and
   web search switched on for the platform AI account in the provider's console;
   otherwise the screen says so and adds nothing. The model is `CATALOGUE_FIND_MODEL`
   (default Sonnet class).
   **Find products for a set** (on Find and check) works on a whole
   published capability set. It shows how many capabilities have a product, then
   **Proposed links**: links from products already in the library, worked out by
   rules (no AI): the same code as a capability the product is linked to in
   another version of the same sector's set, or the same name in any set. Each
   proposal says why. **Accept** adds the link to the product as an edit (a
   published product shows "published, with changes" until you republish it);
   **Reject** needs a reason and is recorded with your name and the date, and the
   pair is not proposed again. General capabilities (codes 1 to 8) link through
   their shared identity and are never proposed. Below, **Capabilities with no
   product** lets you choose up to 10 and press **Find products for these**: the
   single-capability search above runs on each in turn, with **Stop**, with no daily token limit. A product the search finds that is already in
   the library becomes a proposed link, not a duplicate. The run appears in
   **Latest checks**. Nothing is published.
   **Possible duplicates** (also on Waiting for review) lists products by the same
   vendor whose names are the same once the vendor's name is left out ("Esri
   ArcGIS Utility Network" and "ArcGIS Utility Network") or sit inside one another.
   You choose which to keep; the other is **merged** into it: the links and claims
   the kept product lacks are added to it (claims as new drafts to review), the
   merge is recorded with your name and the date, and the merged product is left out
   of the lists but kept. A published product must be withdrawn before it is merged,
   and **Undo merge** brings the product back (what was added stays). Find products
   treats the same name with or without the vendor's name in front as already in the
   library.
4. **Withdraw or reinstate a published sample model** at
   `/platform-admin/sample-models`, with each sample's own page at
   `/platform-admin/sample-models/:slug`. A sample is withdrawn
   by its slug, which hides every version from ordinary users without editing
   or deleting the published rows. The reason, actor and time are recorded;
   existing organisation copies are untouched. See
   `docs/ADR-033-sample-models.md`.

Reviewer metadata is audit data. A catalogue claim's drafter and reviewer, and
a capability-set source's reviewer, are recorded by the server from the signed-in
platform admin; a browser cannot supply a name. The names are shown to platform
admins in the product editor and the review queue only, and never in any
catalogue reader view, an exported document or a decision pack.

Provider is a real picker, not a label — `LLM_PROXY_PROVIDER_OPTIONS`
(`src/ui/admin/useLlmProxyConfig.ts`) holds one entry today ("Anthropic"),
matching what `llm-proxy` actually routes to, but it's the same
data-driven shape as the Model picker beside it. This is deliberate: the
config schema and this form shouldn't need to change the day a second
provider's routing is actually built — only the option list and
`llm-proxy`'s own routing would. See `docs/ADR-000-foundations.md`'s
ADR-014 amendment.

There is deliberately no UI to grant or revoke *other* platform admins —
that's a real, named gap (CLAUDE.md rule 7), not silently implied to exist.
A natural follow-up if it's ever needed: list `platform_admins`, grant/revoke
via a new admin-gated RPC, the same shape as the two `llm-proxy` RPCs below.

## Revoking a person's access (4 December 2026)

A platform admin can revoke access from **Platform admin > Overview > People > Access…**
(`proposals/revoke-access/PROPOSAL-platform-admin-revoke-access.md`). Two actions, both
reversible, both needing a written reason (up to 1,000 characters), both asking twice (choose and
write the reason, then confirm what stays):

- **Remove from one organisation.** The person keeps their account and other organisations. Their
  `members` row goes through the existing audited delete (the membership log names the platform
  admin), and nothing can add them back (the Entra join, a pending invite, an owner adding them
  directly) until the revoke is restored.
- **Stop sign-in to Atlas altogether.** The `platform-admin-access` edge function bans the account
  and ends every session; memberships are kept so **Restore sign-in** is exact. A page already open
  may keep working until its token expires (up to an hour by default).

What stays: nothing the person wrote is removed. Changes, comments and approvals keep their name and
date, because `former_members` records who was a member and `profiles_select` lets current members
read a former member's profile (this also fixes names disappearing after an owner removed someone).

Guards: the only owner of an organisation cannot be removed or stopped (the answer names the
organisation); you cannot revoke yourself; a platform admin cannot be stopped from here.

Record: `platform_access_events` is append-only (revoked / restored, scope, who, when, reason,
previous role and join date). Platform admins read all of it; an organisation's owners read that
organisation's own events, shown under "Access changed by the platform administrator" in its
Membership audit with the reason. Restore is a new row.

The person is emailed (Resend, best effort) with what changed and who to ask, never the reason; the
admin can add a short note. If the email could not be sent the panel says so. A person whose
sign-in was stopped sees "Your access to Atlas has been stopped" on the sign-in page.

Not built: permanently deleting a person (erasure), a screen to manage platform admins, instant
cut-off of an already-open page, and making another member owner so a sole-owner revoke can proceed
(the block tells the admin to ask the organisation first).

## Publishing one product

On a product's page, **Publication** shows whether it is not published,
published (revision, who approved, when) or published with unpublished
changes. **Publish product** is offered when every claim is reviewed, the
product has 1 to 8 claims and at least one capability link. A platform needs no claims of its own, because claims sit on its components; it publishes once at least one component is published. Publishing freezes a

**Add a platform** (on the Product catalogue page) takes a name and a vendor. It searches the library first and opens the platform if it is already there (no second copy); otherwise it adds a draft platform with no links and no claims, and the Researcher's "Find components" search starts on the platform's page by itself. Each component is a draft with its claims waiting for review.

**Find the main platforms for a sector** (Find and check) starts from the sector instead of one platform. Pick a published sector; the Researcher searches for the main platforms organisations in it run, each backed by a quoted sentence on a public page. Platforms already in the library are named and not offered again. You tick the ones to add; each is saved as a draft platform and its components are searched for, one platform at a time, with a Stop button. Only the sector name is sent to the AI. There is no daily token limit. "Search again for more components" on a platform's page repeats the component search, skipping the modules it already has, up to 20 modules per search.

**Coverage by sector** (Find and check) shows, for one published capability set, which capabilities have a published product, which have only drafts, and which have none. General capabilities (codes 1 to 8, shared by every sector) come first, then the sector's own capabilities grouped by area. A product counts when it is linked at the same code in any version of that sector's set, or through a shared (general) link. Platforms and merged products are not counted, since a platform's modules carry the links. "Show gaps only" hides capabilities that already have a published product. The report only reads; fill a gap with Find new products or Find products for a set.

**Load your own research** (Find and check) is for research you do yourself, in a spreadsheet or any AI chat, when the search tools miss products or modules. "Copy the research prompt" gives a prompt that asks an AI chat for a table in the right shape; "Copy a blank table" gives the header row for a spreadsheet. The columns are Platform, Vendor, Product or module, Summary, Source link, Quoted sentence and Kind, in any order; one row is one claim, so a product with two sources has two rows. Paste the table (tab, pipe or comma separated, with its header row, up to 200 rows) and press "Check the rows". Rows with a problem (no quoted sentence, a link that is not public https, a price) are named by line and not loaded. Products already in the library are shown and left as they are (add a source to one from its page). Untick any you do not want, then "Load as drafts": a platform that is not in the library is added first as a draft, then each product or module, with up to 8 claims, drafted by you and waiting for review. No capability links are made and nothing is published or sent to an AI; afterwards link each product from its page and run "Check source links and claims" to confirm the quoted sentences are on the pages.
revision; editing afterwards never changes it. **Withdraw from users** needs a
written reason and keeps the revision readable.

The products list is a work queue. A step bar counts what is waiting on each next step: **Tidy up** (possible duplicate products and suggested platforms: merge or confirm, the same lists as on Waiting for review, with the same undo), **Link** (no capability link yet; a platform's links come from its components), **Review** (claims waiting for a person, or no claim yet; the step lists the claims themselves, each with its quoted statement, source and AI check, nothing ticked at first, and marks them reviewed one by one or the ticked ones together after you confirm) and **Publish** (every claim reviewed and a capability link, or a platform with a published component), plus **All products**. A product's step is worked out from what is true, never stored, and it is in the first step that applies: link, then review, then publish. Published, withdrawn and set aside products, and a platform still waiting on its components, are in no step; find them in **All products**, which has a filter (Everything, Not published yet, Published, Set aside, Withdrawn). The first step with products opens; above each list, a **Search** (name, vendor or code) and a **Vendor** list narrow it, and the step cards then show how many products the filters leave in each step ("9 of 19, filtered"). Tidy up is not filtered. An empty step says whether the filters are the reason and names the steps where the matches are. Typing never moves you off the step you are on. Long lists show 25 rows and a "Show all" button. Every row reads the same: the name, its type (**Platform**, **Component of** a named platform, or **Application** for a stand-alone product), vendor and code, its description, how many capabilities it supports (or "No capability link yet"), its claims, what stops it being published, where it came from and when, and a tag saying its next step. A platform, which is in no step, is found in All products. **Set aside (don't publish)** is how an admin says a draft is not for the published catalogue. On a product's page (Publication), give a reason and press "Set aside"; "Bring back" undoes it. Setting aside records your name, the date and the reason. The product moves to the **Set aside** block of the list, its claims leave Waiting for review and the claim checks, it cannot be published until it is brought back, and searches still count it as in the library, so Find products, Find components, Find platforms and Load your own research do not add it again. A published product cannot be set aside: withdraw it instead. Nothing is deleted. For a group, filter the list (for example Link, vendor Salesforce): the panel offers "Set aside drafts from the filtered products…", lists them with a tick each (untick any to keep), and records one reason on each. A product that fails is named and the rest still go through. Any platform admin can do this.

The product's **summary** is always shown under its title, as the reminder of what it does. **Rename a product.** On a saved product's page, press **Rename** beside the title, change the product name, vendor or summary, press **Done**, then **Save product**. A published product then shows "published, with changes" and the new name goes live when you publish again. The stable code is changed only in Details.

**Publish several at once.** The Publish step has a button "Publish N ready products…" (it follows the search and the vendor). It lists the products with a tick each, all ticked; untick any to hold back, then "Publish N". Each is published one by one through the same checks as the product page, your name and today's date are recorded as approver on each, and a product the server refuses is named while the rest go through. It never marks a claim reviewed: only products already ready are offered.

Each product row says where it came from and when, read from its first claim: loaded from a file, found by the Researcher, or entered by a named admin (including Load your own research); a product with no claim yet counts from the day it was added.

**Suggest links for products with none** (Find and check, in Suggest links and find products for a set) is for products that have no capability link at all, such as modules found by Find components or loaded from your own research. Choose a published capability set and press "Suggest links for products with none". For up to 30 products per run, the AI reads only the product's summary and claim sentences already in the library (no web search, no outside knowledge) and suggests up to three capabilities from that set, quoting the words it relied on. A suggestion is kept only if its capability is on the set's list and its quoted words are really in the product's text. Platforms (their modules carry the links), set-aside and merged products are not offered. Suggestions appear with the other proposed links, under one line saying they are suggested by the Researcher (AI), each showing the reason and the product text it relied on, and nothing is stored or linked until you accept; Accept makes the link as an edit through the guarded save, and Reject needs a reason and stops that pair coming back. Each run is recorded as "Suggest links" with its tokens. Only the product's name, vendor, summary and claim sentences, and the set's capability names and definitions, are sent to the AI.

**Find what these support** (the Link step) is for products with no capability link at all, such as modules found by Find components or loaded from research. It compares each product with **every published capability set at once**: the current published set of each sector plus the general capabilities, not one set you pick first. A confirmation says how many products, capabilities, sets and AI calls the run covers before anything is sent (up to 30 products per run; the capabilities are sent in groups of 60, one call per group). The AI sees only the product's name, vendor, summary and claim sentences and the capabilities' names and definitions: no web search and nothing about any organisation. It suggests up to three capabilities per group, each labelled with its set and the sentence it relied on, marked as the Researcher's. Nothing is linked until you tick and accept (an edit through the guarded save, so a published product shows "published, with changes"); rejecting needs a reason and is never proposed again for that product. A run can be stopped, and is recorded under Check runs as Suggest links. The older Suggest links tool on Find and check (one chosen set) stays until that page is retired. Platforms are not counted: their components carry the links.

## Platforms and components

A product can be a component of a platform (for example "ArcGIS Utility Network" is part of "ArcGIS"). Open the component, choose the platform under **Part of** and save. One level only: a component has no components, and a platform that has components cannot become a component. The platform's page lists its components, the product list marks both, and a platform and its own component are not offered as possible duplicates. Link capabilities on the components, not on the platform. A platform with components can be published with no capability links and no claims of its own once one of its components is published; if it does carry claims, they must be reviewed. If the platform is not in the library yet, add it as a new product first, or let **Suggested platforms** do it (below).

**Suggested platforms** is a block on the Waiting for review screen. It lists products by the same vendor whose names start the same way (for example several "Oracle Utilities ..." products) as the components of one platform. Tick the products that really are components and choose "Make N selected part of ...". If the platform is not in the library yet it is added as a draft with no links and no claims, and you describe and source it before publishing. "Not a platform: stop suggesting this" is remembered with your name and the date. Nothing changes until you choose.

A published version records its platform, and a platform's published version records its components, by name, as they were when it was published. Only published products are named. So publish a platform after its components, or publish a component again after its platform, for "Part of ..." and "Components: ..." to show on capability pages.

## Viewing a capability set before copying

In **Platform admin → Capability sets**, choose a sector and select **View current set** before creating the next draft. The read-only view shows the published version, summary, searchable capability hierarchy and definitions, value-stream stages and their capability links, sources and origin. **Versions for [sector]** also lets you inspect older versions. An older version cannot be copied as a new draft; **Create draft from current** always uses the current published version. Viewing a set changes neither published content nor models previously seeded from it. On a narrow screen, the capability list and selected definition stack as cards.

## Granting the first (and only, for now) platform admin

No self-serve path exists — granting platform-admin status is a one-off
SQL statement run as the service role (the Supabase SQL editor, or `psql`),
the same convention already established for `platform_config` itself
(`docs/EDGE-FUNCTIONS.md`):

```sql
insert into platform_admins (user_id, granted_by)
values ((select id from auth.users where email = 'you@example.com'), null);
```

To revoke it:

```sql
delete from platform_admins where user_id = (select id from auth.users where email = 'you@example.com');
```

## Why a dedicated table, not a flag on `atlas.profiles`

`atlas.profiles` is the one existing table with no `org_id` — a person's
identity follows them across every org they belong to — so it looked like
a natural home for a global admin flag. It isn't: `profiles_select`'s own
RLS makes a profile visible to *any* fellow org member, so a boolean there
would leak "who's a platform admin" to every org-mate of every admin.
`platform_admins` is a dedicated table instead, matching this schema's own
existing idiom — presence in a table is the fact (the same shape `members`
already uses for org membership) — with a self-row-only select policy, so
the only thing a client can ever learn from it is its own status, never
anyone else's.

## RLS shape

- `platform_admins`: select policy `user_id = auth.uid()` only; no
  insert/update/delete grant to `authenticated` at all.
- `platform_config` itself gets **no** new RLS policy — it stays exactly as
  locked down as `docs/EDGE-FUNCTIONS.md` already describes (no client
  access at all, since a row may hold a live secret). `atlas.get_platform_llm_config`/
  `atlas.set_platform_llm_config` (both `security definer`, both re-derive
  `atlas.is_platform_admin()` themselves) are the only client-reachable
  path into it, alongside the `llm-proxy` edge function's own service-role
  client.
- `atlas.get_platform_llm_config` never returns the raw API key — only
  `has_api_key`. `atlas.set_platform_llm_config` leaves an existing key
  untouched unless a new one is supplied or `p_clear_api_key` is explicitly
  passed, so the UI never needs to display or round-trip a live secret.
- The key is stored in Supabase Vault (secret `platform:llm_api_key`), never
  in `platform_config`, from `20261114090000_security_hardening.sql`.
  `llm-proxy` reads it through `atlas.platform_llm_api_key()`, which only the
  service role can call.
- `atlas.set_platform_llm_config` also rejects any `p_provider` other than
  `'anthropic'` — the config shape has room for a second provider, but
  nothing routes to one yet, and storing an id `llm-proxy` would silently
  ignore is worse than refusing it outright.

See `supabase/migrations/20260917030000_platform_admin.sql` and
`20260921020000_platform_llm_provider.sql`'s own module comments for the
full SQL and reasoning.

**Find and platforms.** When a found product's source page says it is part of a larger platform, the draft is saved as a component of that platform. A platform that is not in the library is added as a draft with no description yet; write and source its description before publishing it.

**Find components.** On a platform's product page, "Find components of X" searches the public web for the vendor's list of its modules. Modules whose source page quotes a sentence and names the platform are added as draft components with no capability links; link them and review their claims before publishing. Modules already in the library are left as they are.

**Checks (4 December 2026).** The rail now shows Products and **Checks** (`/platform-admin/catalogue/checks`, the Checks button on Products). Checks holds the claims and source links the checks could not confirm, running the link and claim checks, the Monthly check, and Coverage by sector. A check never unpublishes anything. The "claims waiting" badge is on Products, where the Review step lists them. **Waiting for review** and **Find and check** are no longer in the menu; their old addresses (`/catalogue/review`, `/catalogue/tools`) still open while the last tools (Find components for a set, Suggest links for a set, Find the main platforms) are moved, and the Checks item stays lit on them. Where this document says "Find and check" or "Waiting for review" for a check, read Checks; for adding products, read Add products.
