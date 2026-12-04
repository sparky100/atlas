# Building and keeping the product catalogue

For platform admins. Written 3 December 2026 from what is merged (#735 to #767), not from the plan. Details of each tool are in `docs/PLATFORM-ADMIN.md`.

**Status: proposal for Simon to review.** Nothing here changes the app, the database or security.

## 1. What comes first: the capability sets

Yes, the capability sets come first. A product is only useful when it is linked to the capability it supports, and every tool below works against a published capability set: finding products, proposing links, the coverage report. A product with no capability link cannot be published.

There are two kinds of capability to link to:

- **General capabilities** (codes 1 to 8, 49 shared identities). They are the same in every sector, so a product links to one once and it counts everywhere.
- **Sector capabilities**, from each sector's published set. A link carries over to that sector's newer sets by its code.

So the order is: capability sets, then products, then links, then review and publish, then upkeep.

## 2. First build, in order

Everything is reached from **Home, the account menu (top right), Platform admin**. The left rail then has **Capability sets** and, under **Product library**, **Products**, **Checks** and **Sector catalogues**. On a phone, the bottom bar shows Overview, Products and Checks; the rest is under More. The **Products** page is the work queue: the step bar (Tidy up, Link, Review, Publish, All products) counts what is waiting on each next step, and every row shows the product's type, vendor, description, links and claims. Open a step to work through it.

1. **Publish the capability sets you want products for.** *Platform admin, Capability sets.* Choose a sector, **View current set** to check it, copy it into a draft if it needs changing, then publish. Check each sector you care about has a published set before going on.
2. **Get products into the library.** Pick whichever fits:
   - **Load your own research** (*Find and check*): paste a table from a spreadsheet or an AI chat. **Copy the research prompt** gives you the prompt and the columns; claims are drafted under your name. No AI is called.
   - **Add products** (button on *Products*, page `/platform-admin/catalogue/add`) puts the three ways in one place: type one (**New product** or **Add a platform**), **Load your own research**, or **Let the Researcher search** from a capability or a sector's main platforms. After products are added the page shows them and runs **Find what it supports** automatically for products the Researcher found; for typed or loaded products press the button. The older copies of these tools on *Find and check* stay until the Checks screen replaces that page.
   - **New product**: one at a time. A search of the library runs first so you do not make a second copy.
   - **Find new products** (*Find and check*): pick a published set and a capability, and the platform AI searches the web and drafts products, each with a quoted sentence from the vendor's page.
   - **Find the main platforms for a sector** and **Find components of X** (a platform's own page): for platforms such as SAP or Esri and their modules.
   The old JSON product files were loaded once and are history. Do not maintain products in files.
3. **Link products to capabilities.** For a whole set, use **Suggest links and find products for a set** (*Find and check*): choose the set, then **Accept** or **Reject** the proposed links (rules, no AI; a reject needs a reason and is never proposed again). For products that have no link at all, open the **Link** step of *Products* and press **Find what these support** (the AI reads each product's own summary and claims, compares them with every published capability set at once, and proposes links for you to accept). **Capabilities with no product** lists the gaps and lets you search for up to 10 at a time.
4. **Review the claims.** *Waiting for review.* Every drafted claim, from any route, waits here for a person. Any platform admin can review, including the drafter. The server records who drafted, who reviewed and when. Also here: possible duplicates (merge, undoable) and suggested platforms.
5. **Decide what to do with the rest.** On a product's page, **Set aside (don't publish)** keeps a draft out of review and out of future searches; **Set aside drafts from…** does a whole loaded batch. Bring one back at any time.
6. **Publish each product.** *Products*, open the product, **Publish product**. It needs 1 to 8 reviewed claims and at least one link (a platform needs one published component instead). Publishing freezes a revision; later edits show "published, with changes" until you publish again. **Withdraw from users** needs a written reason.
7. **Check coverage.** **Coverage by sector** (*Find and check*) shows, per published set, which capabilities have a published product, only drafts, or none.

## 3. Ongoing upkeep

**When a new capability set is loaded or published:**

1. *Find and check, Find products for a set:* choose the new set. Links from the old set arrive as proposals by code or name. Accept or reject them.
2. Search for **Capabilities with no product** (10 at a time).
3. Review what arrived in *Waiting for review*, then publish.

**Monthly, or on demand:**

1. *Find and check, Check source links* (no AI). Work through Moved, Gone and Could not check. Moved links can be accepted in one go when they stay on the same site.
2. *Check claims against their sources* (AI). Anything marked Changed or Can't tell appears under **Claims to look at**. A person decides, or presses **I looked: it still stands** (records name and date).
3. **Monthly check** automates both for claims with no check in 25 days, on days 1 to 3 of the month. It starts **off**; switching it on is recorded with your name. **Latest checks** shows the last runs.

The checks only flag. They never edit a claim or unpublish a product.

## 4. Who does what

| Who | What |
|---|---|
| Any platform admin | Everything above: drafting, reviewing (including their own drafts), publishing, set aside, merging, running the tools |
| The AI | Drafts products and claims, proposes links, flags claims that may have changed. Always marked as the Researcher or AI, never as reviewed |
| Simon | Signs the first catalogue's claims (decided 20 Nov) and switches the monthly check on |
| Organisation owners and everyone else | Cannot reach any of this; they only see published products |

There is no daily token limit on the catalogue checks (each run is still limited in size, and Stop ends one); the platform's own spending limit is the backstop. Nothing sends organisation data to the provider.

## 5. Things to know

- **Suggest links** has not yet been run on a real model, so check its proposals closely.
- **The monthly check starts off**, and the Find tools need web search switched on for the platform AI account; if it is not, the screen says so and adds nothing.
- **AI search finds few platform modules** (SAP's classic modules, for example). Use Load your own research for those.

**Checks** (button on Products): what the checks could not confirm (claims and source links to look at), running the link and claim checks, the Monthly check and Coverage by sector. Where the steps above say *Find and check* for a check or Coverage, open **Checks**; for adding products, use **Add products**. Until the last tools move, the old *Find and check* and *Waiting for review* addresses still open but are not in the menu.
