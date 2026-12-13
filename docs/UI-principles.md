# UI Principles and Design System Brief

**Status:** Proposed
**Depends on:** `docs/ADR-000-foundations.md`, `docs/SPEC-data-model.md`
**Governs:** everything under `src/ui`

Atlas has two audiences with opposite usage patterns: an architect who lives in it, and a service owner or director who opens it twice a quarter and must not need training. Every screen is judged against both. "Materially better than Sparx, Ardoq, LeanIX and Structurizr" is a testable claim, defined in §1; the rest of this document is how we meet it.

The single idea underneath all of it: **the UI shows facts, and every fact shows why we believe it.** Every displayed value has a route to its provenance. Diagrams show query results.

---

## 1. What "materially better" means

Concrete, measurable, and checked in Playwright where possible:

| Claim | Measure |
|---|---|
| A director answers "what supports capability X, and what is changing about it" | ≤ 60 seconds from cold open, no training, no search syntax. |
| An architect turns a spreadsheet into reviewed facts | One sitting; ≥ 40 proposed facts per minute reviewed with keyboard only. |
| Anyone can answer "why do we believe this" | One hover on any value, anywhere. |
| Anyone can answer "what changed" | One toggle on any view; the answer is legible in greyscale. |
| Any element, at any level, in any version | Has a URL. Pasting it into a browser lands on it, with the right ref selected. |
| Pan and zoom | 60 fps on 2,000 elements on a 2020 laptop, integrated GPU. |
| Nothing is ever drawn by hand | Zero hand-placed shapes. Zero. |

The incumbents fail most of these: Sparx has no provenance and hand-drawn diagrams; Ardoq and LeanIX are metamodel-first with provenance at best at import-job level; Structurizr has diagrams-as-code but no changes, no review, no "why".

---

## 2. Navigation model

### 2.0 Persistent model navigation

Every model-scoped route renders the same navigation alongside the page, grouped into four named clusters (**amended, F9 step 1, 2026-10-01** — see §10 item 18; the table as originally written listed seven items in three groups, and had grown to eleven in three by the time F9 replaced it):

| Group | Items |
| --- | --- |
| **Model** | Capability map, Landscape, Value streams, Elements |
| **Analyse** | Portfolio, Roadmap, Reports (Integrations is a row on the Reports hub, not a rail item) |
| **Work** | Projects *(F10)*, Changes, Decisions, Capture |
| **Record** | Versions |

- **Elements** is the browse table (`/elements`), previously reachable only from the model home's "Browse all elements →" link.
- **Reports** is a small hub page listing the model's standing reports — Boundary crossings, External interfaces, Duplicates — each with its current count; those pages keep their own URLs and had no nav entry before.
- **Review queue is a tab inside Changes, not a nav item.** The Changes page (`h1` "Changes") has two tabs, **All** and **Review queue**, each a plain link to its own URL with `aria-current="page"` on the current one (F9 step 2). "All" rather than "All changes", so no tab's name repeats the nav item's. The Changes nav item carries a count badge of **open changes** — draft, proposed, in review or approved; never merged, cancelled, rejected or archived (visible text, never colour alone, §8.4; read by assistive tech as "Changes (N changes)"; zero shows nothing). **Amended (2026-10-03):** the badge first counted items waiting for review, then every change that wasn't cancelled; the product owner settled it as open changes only. The Decisions item carries the same kind of badge for **proposed decisions in no project**, the ones the Decisions page lists (read as "Decisions (N proposed)"); Projects shows only a count of proposed projects waiting to be accepted. On the phone bar, where Decisions sits behind More, a dot on **More** says something inside has a count (and its accessible name gains "changes open" or "decisions proposed", whichever apply) (2026-10-03). The Review queue tab carries its own count — exactly what the queue lists, open requests for propose/explore changes plus capture drafts waiting — so a viewer, who can't see merge requests, gets no queue items. The architect door's "review queue" stat links to the queue. `/review`, `/review/{id}` and `/review/capture/{id}` keep working as URLs (§2.4) and open with the Changes item highlighted.
- **Projects** joined Work with F10 (`docs/ADR-024-projects.md`), first in the group: the list, each project page, and "Start a project" from findings and element pages. On a phone the bar carries Work overview (labelled "Work") instead; Projects, Decisions, Changes and Import are in the More sheet.

It is chrome, not a per-page affordance — a page never grows its own "back to X" link, or any other hand-rolled equivalent, to stand in for it: one shared component (`ModelNav`), everywhere, not a per-route re-implementation of the same nav (**amended, S1 item 17 — see §10 item 10: this is not a ban on `<ul>`/`<li>` markup itself, which §8 has never actually prohibited**).

- **Desktop (≥ 1024px)**: a left rail, 200px wide, between the app header and the page content — icon and label side by side for every item.
- **Narrow desktop (768–1023px)**: the same left rail, but icon-only — the label is still present for assistive tech (visually hidden, not removed) and available as a native tooltip (`title`) on hover/focus.
- **Mobile** (< 768px): a bottom bar, fixed to the viewport, below the page content (which gains bottom padding so nothing sits underneath it) — icon plus a short label, **five items only**: Capability map (shown as "Capabilities"; the accessible name stays "Capability map"), Landscape, Portfolio, Work, **More** (Changes sat on the bar until 2026-12-11, when Projects replaced it; on 2026-12-13 Work overview replaced Projects, matching the rail where it is the Work group's first item, and the Needs you strip tops it). Every tap target is at least 44 × 44px. **More** opens a sheet above the bar listing every other item, grouped and captioned exactly as the rail is, each row a 44px target; `Esc` or a tap outside closes it (focus returns to More), and moving to a page always lands with it closed. The More item is shown as current whenever the current route belongs to one of the items inside it, and its accessible name says which ("More (current: Reports)"). Built in F9 step 4: `ModelNav.tsx`'s `BAR_SECTIONS`, the sheet rendered only while open. (**Amended, F9 step 1:** the bar previously showed every nav item icon-only, which at eleven items left each one about 35px wide at 390px.)
- On the rail, each group is visually separated by a 1px divider and a small uppercase caption naming it (**"Model" / "Analyse" / "Work" / "Record"**, table above). The bottom bar has no groups; the More sheet carries the captions.
- The item for the current route is highlighted: a filled background (`--accent-surface`, a low-opacity tint of `--accent` — the same "tinted, not solid" formula `--status-weak-bg` already uses off `--status-warn`) with accent-coloured text, plus `aria-current="page"`. There is no separate edge-bar treatment — the fill alone (with the colour-contrasted text, never colour-only per §8.4/§8.7) carries the active state.
- The `[ref]` chip (§2.2) sits alongside the nav items — same `main` / tag / branch-title rendering as the breadcrumb's chip — so which state you're looking at travels with you across a jump, not just within one page's breadcrumb. Every nav link carries the selected ref (`ModelNav.tsx`'s own "Bug fix" comment — this bullet previously said Home/Changes/Decisions/Review queue carried none, which stopped being true before F9).
- Any section is reachable from any other within two taps on a mobile viewport: one tap for the four bar items, More plus one tap for everything else. Playwright at 390 proves both this and the 44px targets.

**Search anywhere** (F9 step 5, built): `Ctrl+K` / `⌘K` on any model route, or the nav's **Search** button (the rail's first row, with the shortcut shown beside it; the first row of the phone's More sheet), opens one modal search dialog over elements (name and aliases — the same pool and ranking as Home's search box, at main plus the change being edited), changes and decisions. It is fully keyboard-operable (a combobox: arrows move the highlight, `Enter` opens, `Esc` closes), results are grouped by kind (Elements, Changes, Decisions), and each result opens its canonical URL (§2.4) — an element at the current ref. Its reads are RLS-scoped, so it never shows a result the viewer can't open. The shortcut is left alone when the focused field handles it itself (a handler that calls `preventDefault`, or a rich-text editor). **Amended in the build:** Home's own search box is *not* replaced by the dialog — it stays the search-and-create box (ADR-019's search-first creation lives there, and the dialog only jumps to existing things); the dialog adds jumping from every other page. Implementation: `src/ui/search/SearchDialog.tsx`, opened from `ModelNav.tsx`.

**Icons** (added alongside this grouping, V2b): one icon library, one weight — [lucide-react](https://lucide.dev/), stroke icons, imported directly (no wrapper/abstraction layer). This is a deliberate amendment to this repo's earlier "no icon library" stance (still true for *element-type* glyphs — `ElementTypeGlyph`'s own module comment, §9's "what we will not build," is unchanged): lucide is for **chrome only** — navigation, panel controls, view actions — never a per-element or per-type icon, and never used interchangeably with `ElementTypeGlyph`. The curated set, and the only icons in use anywhere in the product — extend this list here before using anything not on it:

| Name (`lucide-react` export) | Used for |
| --- | --- |
| `Grid` | Nav: Capability map |
| `Map` | Nav: Landscape |
| `Workflow` | Nav: Value streams |
| `List` | Nav: Elements *(F9)* |
| `Wallet` | Nav: Portfolio |
| `Plug` | Marks the managing platform on the Integrations page |
| `Milestone` | Nav: Roadmap |
| `ClipboardList` | Nav: Reports *(F9)* |
| `FolderKanban` | Nav: Projects *(F10)* |
| `GitBranch` | Nav: Changes |
| `Scale` | Nav: Decisions |
| `Upload` | Nav: Capture |
| `History` | Nav: Versions |
| `Ellipsis` | Mobile bottom bar: More *(F9)* |
| `Search` | Search anywhere: the nav's Search button (rail and More sheet) and the dialog's input *(F9)* |
| `SlidersHorizontal` | Inspector panel (§6.5): the Filters section |
| `ChevronLeft` / `ChevronRight` | Inspector panel (§6.5): collapse/expand toggle |
| `Info` | Capability map (§6.5): each domain/card row's own small inline "Inspect" button (capability map density redesign — no longer a tile-corner overlay) — the view's only way into the Inspector, since it has no click-to-focus concept of its own (every row's primary link still navigates) |
| `CircleHelp` | App header (`AppHeader.tsx`): the Help chat toggle — shown only when the current route has an org in scope (`AppHeader`'s own `orgId` prop comment) |
| `Settings` | App header (`UserMenu.tsx`): the Settings toggle — theme and density |

Implementation: `src/ui/components/ModelNav/ModelNav.tsx`, section membership resolved by path in `src/ui/nav/modelNavSection.ts`. (`Workflow`, `Wallet`, `Milestone` and `Upload` were already in use before F9 without being listed here; F9 step 1 adds them to the list rather than leaving the code ahead of this table. Icons marked *(F9)*/*(F10)* are listed ahead of the code that uses them.)

The app header's own user menu (`src/ui/components/AppHeader/AppHeader.tsx`/`UserMenu.tsx`, Sprint U3b — email/theme/density/sign-out, the same < 768px collapse-behind-a-toggle shape as above but its own separate component, unconditional on every route) is untouched by this sprint. Sprint U4-1 E2 re-verified it specifically on the two pages that gained their own header-level disclosure this sprint (the element page's D1/D3 "⋯" menu, Landscape's E1 "+ Add"/"⋯" menus) — distinct accessible names keep the three from colliding, and opening one never disturbs another (`e2e/element-header.spec.ts`, `e2e/landscape-actions.spec.ts`).

**Shared header pattern** (2026-10-15, amends the paragraph above): the app header's right-hand side is the same in all five simmodlr apps (Loop, Flow, Lens, Compass, Atlas) — `[🔔 Notifications] [? Help] [avatar + name] [⚙ Settings] [••• Account menu]`, identical at every width except that the name text is dropped at ≤ 640px. All four controls are 40px circles (fixed, not `--row-height`, so compact density doesn't shrink them). Help keeps its org-only rule (shown wherever an org is in scope, absent — not disabled — elsewhere, decided 2026-10-15). Theme and density moved out of the account menu onto the Settings gear; the "•••" account menu holds Profile, Platform admin (platform admins only) and Sign out. Atlas has no Feedback or About feature, so — unlike the sibling apps — its menu has no rows for them (CLAUDE.md rule 7, decided 2026-10-15). The avatar is the person's own `atlas.profiles` avatar image, else an accent-filled monogram; the name is their display name, else handle, else the email's local part (`UserMenu/headerIdentity.ts`). Implementation: `AppHeader.tsx`, `UserMenu.tsx`.

### 2.1 One zoom gesture, four levels

The model is a hierarchy with one business layer on top (ADR-001). Navigation is a single continuous zoom that crosses semantic levels — originally five, until S1 item 18 removed the component level (ADR-001's own amendment: "nothing found a case for modelling one level below Container that Container itself couldn't already carry"):

```
capability map  →  landscape  →  system context  →  containers
   (all caps)     (systems by     (one system +      (inside one
                   capability)     neighbours)        system)
```

- **Geometric zoom** (scroll, pinch, `+`/`-`) scales the current level. Labels and detail change with level-of-detail rules (§8.6), never disappear abruptly.
- **Semantic zoom** happens when you zoom *into a thing*: the element under the cursor (or the selected element) becomes the scope of the next level down. Triggered by continuing to zoom past the threshold, double-click, or `Enter` on a selection. Zooming out past the threshold returns to the parent scope. Transitions animate the focused element from its position at level N to its frame at level N+1 (≤ 250 ms, respects `prefers-reduced-motion`).
- Every level is a `views` query (ADR-011). The zoom never "opens a diagram"; it changes the scope of the query.

Threshold rule: a semantic transition happens only when a single element occupies ≥ 60% of the viewport's shorter side, so it never triggers by accident during a pan.

### 2.2 Breadcrumb

Always visible at top-left of any canvas or element page:

`Org › Model › [ref] › Capability › System › Container`

- Each segment is a link to that scope at its natural level.
- `[ref]` is a chip showing which state you are looking at: `main`, `v2026-Q1` (tag), or `Change: Housing CRM replacement` (branch). Clicking it opens the ref selector (§6.2). The ref is part of every URL.
- Segments beyond the current scope are not shown; there is no "you could go deeper" affordance in the breadcrumb — that is what the canvas is for.

### 2.3 Back and forward

Browser history is the navigation stack. Every semantic transition, element page open, ref change, and view switch pushes a history entry. Continuous geometric zoom and pan *replace* the current entry on settle (300 ms idle) so the stack is scopes, not scroll positions. `Alt+←` / `Alt+→` and the browser buttons both work. Nothing in Atlas intercepts the back button.

### 2.4 Deep links

Every addressable thing has a canonical URL. The ref is a query parameter so the same element can be linked in any state.

| Thing | URL |
|---|---|
| Model address (redirects to your start page) | `/o/{orgSlug}/m/{modelSlug}` |
| Element page | `/o/{org}/m/{model}/e/{elementId}?ref={ref}` |
| Element on canvas at its level | `/o/{org}/m/{model}/e/{elementId}/canvas?ref={ref}` |
| Saved view | `/o/{org}/m/{model}/v/{viewId}` (ref comes from the view) |
| Ad-hoc view | `/o/{org}/m/{model}/view/{kind}/{scopeElementId}?ref={ref}&diff={baseRef}` |
| Change branch | `/o/{org}/m/{model}/changes/{branchSlug}` |
| Merge request in the queue | `/o/{org}/m/{model}/review/{mergeRequestId}` |
| Capture draft in the queue | `/o/{org}/m/{model}/review/capture/{captureJobId}` |
| Decision | `/o/{org}/m/{model}/d/{decisionId}` |
| Comment | any of the above `#c={commentId}` — opens the side panel scrolled to it |

`{ref}` grammar: `main` · `tag:{name}` · `branch:{slug}` · `commit:{id}`. Default when absent: `main`. A link to an element that does not exist at the given ref shows the element page in a "not present at this ref" state with the nearest ref where it does exist, rather than a 404.

Element ids in URLs resolve through `aliases` of type `merged_id` (ADR-008): a link to a merged-away element lands on its survivor, with a banner saying so.

---

## 3. The two front doors (retired 2026-12-13; kept for history)

> Home and its two doors no longer exist. The model's own address opens the person's start page (the capability map unless chosen otherwise). See the note below and the three lenses it names; the rest of this section describes what the doors were.

Same model, same data, different first screen. Which door a user gets is stored per user (`home_mode: director | architect`) and switchable from the top bar with one click; the switch is a preference, not a permission. Preferences live in `user_preferences` (SPEC §3.2), keyed on `user_id` alone — they belong to the person and follow them across organisations. Added in the first UI migration.

Default: Owners and Architects get the architect door; Contributors and Viewers get the director door.

**The split is by job, not by subject or by reader** (2026-10-03). The two doors are labelled **Overview** (the director's door, §3.1) and **My work** (the architect's door, §3.2):

- **Overview** is a briefing on the *state of the business*: where capabilities are weak, what we're doing about it, what's recent. It states conclusions; its only create controls start a project or a decision.
- **My work** is a worklist for the *state of the model*: what's waiting on me, what I'm part-way through, what changed under me, and what's missing or wrong in the model. It states work to do.

The rule that keeps them from overlapping: a finding about business state (a capability that is weak — exposed, unsupported, poorly fitted) has its one home on Overview; a finding about model state (a missing owner, link, label, classification or stale value; assurance) has its one home on My work. Neither door repeats the other's findings; each links across to the other instead. Applied 2026-10-03: My work's "capabilities with no known supporters" finding was the same classification as Overview's "nothing recorded" tiles and was removed from My work (the Elements browse filter for it stays). The same day, "poor-fit capability" left My work too: it flagged a primary supporter rated poor *or adequate*, where Overview's tiles flagged only poor, and the decision was that an adequate fit **is** a weakness on Overview — Overview's tiles now flag poor or adequate (naming each rating separately on the tile), and the My work finding is retired (ADR-023's fit-visibility amendment, second revision). One finding that looks like a duplicate is not, and stays on My work: "critical systems exposed" reads a critical system's own `plannedEnd` (within `STALE_AFTER_MONTHS`), whatever its lifecycle and whether or not it supports a capability, whereas Overview's exposure is a `retiring`/`retired` supporter of a capability.

**Home is being split into three lenses (2026-12-13, Simon; proposal `proposals/home-three-lenses` in the project files).** Step 1 (built): the capability map offers **Problems** beside List and Whole map, showing Overview's Where to focus unchanged (live model only, `?layout=problems`). Step 2 (built): Portfolio offers **Applications / Health** (`?view=health`), Health being My work's Health findings and Assurance unchanged, and the two views link to each other. Step 3 (built): a summary line at the top of the capability map ("N problems · N need you · N health findings", each a link, wraps at 390px with 44px targets) and a **Needs you** strip at the top of Projects (`useNeedsYou`: projects you can accept, decisions to choose, reviews waiting). Projects already has All / Mine / Needs me, and Decisions already groups Accepted, so those need no change. Step 4a (built): the start page defaults to the capability map for everyone and can be Portfolio or Projects (migration `20261213090000`, widens the allowed values only); search and Add application, the portfolio dashboard link move to Portfolio; Get started, Welcome and Model settings move to the capability map; Decisions and Changes get All / Mine; History gets What changed. Step 4b (built): Home is gone. `/o/{org}/m/{model}` redirects to the start page (an old `?add=` link goes to Portfolio with its query); the Home nav item and the Director/Architect doors, the door switch and `home_mode` control are removed; a saved start page of `home` is read as the capability map and is no longer offered; the phone bottom bar is Capabilities, Landscape, Portfolio, Projects and More (Work overview replaced Projects on the bar afterwards). The three lenses (capability map with Problems, Portfolio with Health, Projects with Needs you) replace the doors.

**Overview reads work through projects and decisions** (2026-10-04). Handoff 7d's "What's changing" listed every open change — corrections, records of what already happened, drafts, and each option of each decision (an `explore` change) — so a briefing read like a work queue. Since ADR-024 the project is the container for a piece of architecture work, so Overview's middle section is **What we're doing**: projects in hand (`active`, then `on_hold`), each with owner, target date, progress counts (ADR-024 §5, never a percentage) and overdue decisions; then open decisions that belong to no project (portfolio-level, ADR-024 §1). A change appears only as part of its project's progress; a change outside any project is not shown on Overview at all — it belongs to My work and the Changes page. Overview's "Propose a change" / "What happened" buttons became **Start a project** / **Start a decision**; a record is started from the Changes page's own form. **Each weak tile says what's in hand** (step 2): the open projects whose declared scope (`project_links`) names the tile's capability, any capability beneath it, or one of the systems causing its exposure, and the open decisions whose `decision_links` name any of those — each a link, up to two then "+N more", a decision inside a named project shown through its project — or "Nothing in hand". Only a tile with nothing in hand offers "Start a decision / Start a project"; once work is started, the tile points to it instead. Supporting systems in general don't count, only exposing ones: a project scoped to a shared platform would otherwise mark every tile that platform supports as in hand. **My work lists what the viewer owns** (step 3): "My decisions" (open decisions whose owner is the viewer — in a project or not — overdue first, then by needed-by date, each naming its project) and "My projects" (projects in hand the viewer owns, with the same progress counts Overview shows), above "My changes". Ownership, not authorship: a decision or project someone merely created for another owner is that owner's. **What's recent says what's moved since the last version** (step 4): before the version stamps, "Since {newest version}" lists the decisions made (accepted — a cancelled decision is no decision made) and projects closed or cancelled after that version was tagged, newest first, up to five then "+N more", each linking to its page; with no version tagged yet, every one. That answers "what's moved since the last committee paper" without opening anything. With step 4 the redesign agreed on 2026-10-04 is complete.

§3.1 and §3.2 below are the original pre-build specs, kept for their reasoning; the built doors follow `docs/HANDOFF-7d-director-door.md` and `docs/HANDOFF-7d-architect-door.md` and the job split above, and where §3.1/§3.2 disagree with that, the built doors win.

### 3.1 Director's door (Overview)

Opens on **the capability map at `main`**, with three overlays and nothing else:

1. **The capability map itself** — the sector map as tailored, level 1 and 2 visible, level 3 on zoom. Each capability tile carries a count of supporting systems and, if any, a change-in-flight marker.
2. **Health** — derived only from facts the model actually has. Atlas does not score maturity (ADR-000 preface #6), so "health" means:
   - **Coverage**: capabilities with no `supports` relationship (nothing runs this).
   - **Staleness**: capabilities where the newest fact on any supporting system is older than `STALE_AFTER_MONTHS` (§8.9).
   - **Confidence**: share of facts on supporting systems below `CONFIDENCE_MEDIUM` (§8.9).
   - **Lifecycle exposure**: a supporting system is `retiring` or `retired` and has no **planned replacement**. A planned replacement is: a system added (`element.create`) in a change branch with status `approved` (approved-not-yet-merged is "in delivery" — merging is what marks a change delivered, ADR-006), that `supports` the same capability, **where the same branch also contains an `element.retract` for the exposed system**. Adding a system beside an ageing one is not replacing it; without the retract delta the chip is shown, not weakened.
   - **Open questions**: linked assumptions `invalidated`, decisions `proposed` past 30 days.
   Each is a filter chip, not a score. Toggling a chip highlights matching tiles; the tile's tooltip lists the specific systems and facts. There is no traffic light on the whole organisation, because the model cannot honestly produce one.
3. **Changes in flight** — a right-hand list of change branches with status `proposed | in_review | approved`, each with title, the capabilities it touches, and a one-line to-be summary (counts of systems added/retired). Clicking opens the branch's to-be view scoped to the director's current zoom, not the review queue.

The director's door has no sidebar, no branch selector, no editing affordance. Comments are readable via the side panel toggle.

### 3.2 Architect's door (My work)

Opens on a three-column dashboard:

1. **Review queue** (left, widest): pending merge requests and capture drafts, sorted by age, with counts by conflict class (SPEC §7.3) and validation status. Keyboard `Enter` opens the top item in the queue (§5).
2. **My branches** (centre): change branches where the user has commits, with status, head validation, "behind main by N commits" and a `Refresh` affordance when behind.
3. **Recent activity** (right): commits, comments, decisions and merges across the model in the last 14 days, each linking to the element/branch. Mentions and replies to the user float to the top.

Below the fold: the same capability map as the director sees, at `main`, with the same health chips. (Never built, and superseded by the job split above: capability-level weakness is Overview's, and My work links to it rather than repeating it.)

### 3.3 The switch

Top bar, right side: `Overview` / `My work` segmented control — named for the job each view does (see §3's opening). Labelled `Director view` / `Architect view` until 2026-10-02, which read as a role or a permission, then briefly `Capability view` / `Application view`, which described a split by subject that the views never had (My work's findings are as often about capabilities as systems). "Director door"/"architect door" are the historical names for the same two views, and the stored preference still says `director`/`architect`. Switching is instant, remembered, and never changes what the user is permitted to do — a viewer who switches to My work sees an empty queue and no branches, with a line explaining why, not an error.

---

## 4. The element page

This page is the product's unit of trust. Every other screen is a way of getting here. If a director doubts a diagram, the answer is "click it"; the element page must then settle the doubt in one screen without further navigation.

### 4.1 Layout

Two columns on desktop (≥ 1024 px), stacked on narrower screens. Left column ~62%, right ~38%. Sections in fixed order, each collapsible, state remembered per user. No tabs: a director should never wonder which tab holds the answer.

```
┌──────────────────────────────────────────────────────────────────────┐
│ Breadcrumb                                                [ref chip] │
│ ▣ System  ·  Housing CRM                          ● active  ⇱ external│
│ id ⧉  ·  aka: "HCRM", "Northgate Housing"  ·  in 3 views  ·  ✎ Edit  │
├───────────────────────────────────────┬──────────────────────────────┤
│ 4.2 Attributes                        │ 4.5 Changes touching this    │
│ 4.3 Relationships                     │ 4.6 Decisions                │
│ 4.4 Structure (children / parent)     │ 4.7 Comments (side panel     │
│                                       │      docked here on wide)    │
└───────────────────────────────────────┴──────────────────────────────┘
```

### 4.2 Header: identity

- Type glyph (§8.5) and type word, then name as the page title (`h1`).
- Status chips, only those that apply: lifecycle (`planned | active | retiring | retired`, systems only), `external` with the external organisation on hover, `not present at this ref` (§2.4), `merged into …` banner if reached via a merged id.
- The id, truncated, with copy-to-clipboard. **Amended (Sprint U4-1 D1):** not shown directly in the header any more — it sits behind the header's own overflow menu ("⋯" → "Copy element ID"), one click away rather than unconditionally visible, so it stops competing with the one badge that actually matters here (the existence fact's, below). `ElementHeader.tsx`'s own comment has the full reasoning.
- Aliases (`aliases` rows other than `merged_id`), inline, each with its provenance badge on hover. **Amended (Sprint U4-1 D1):** moved out of the header entirely, into the element page's own Attributes section (§4.3) — one row per alias, labelled by its real `alias_type` (`src/ui/elements/aliasLabels.ts`'s `ALIAS_TYPE_LABELS`) rather than a single "aka" bucket, using the exact same attribute-row shape (and provenance badge) every other attribute gets, since an alias is exactly that: an identifying fact about the element, not header chrome.
- "in N views" links to the list of saved views whose query includes this element at the current ref.
- `Edit`: for a **contributor**, present only when the ref is a draft change branch; at `main` or a tag it reads `Propose a change…` and opens the branch picker — a contributor never edits main directly. For an **architect or owner**, `Edit` is also available directly at `main` (ADR-015, SPEC §5.3) — the same action, going straight to a commit on main rather than a change branch, since those two roles are the ones a commit to main is actually gated on. At a tag, for any role, it is always `Propose a change…`: a tag is never itself editable.
- `Rename` (capability only, Sprint U2 step 2; **amended, Sprint U4-1 D3**): a "Rename" item in the header's own overflow menu, same gate as `Edit` — not a standalone control sitting between `Edit` and Attributes (§4.3), which is what it used to be. Picking it replaces the static `h1` with an inline input, in place, with its own Save/Cancel — an independent action from the Attributes edit form, not merged into it. The old name is recorded as a `name`-type alias before the rename commits (`useElementRename.ts`'s own comment), so a later capture pass can still match on it.

### 4.3 Attributes with provenance badges

**Interaction update.** Activate the badge with a click, tap, Enter or Space to open the evidence panel. Close it with Escape, the Close button or an outside click. Fetch history when the panel first opens. If history fails, keep the current evidence visible and offer a retry. The panel distinguishes a failed request from a successful check that finds no earlier evidence. This interaction supersedes the hover and focus trigger described below.

A two-column key/value list, one row per attribute in `type_schemas` order, including empty required attributes (shown as `— required, not recorded` in the warning colour so gaps are visible, never hidden). **Amended (Sprint U4-1 D2), one named exception:** Capability's own `templateRef` (a `capability_map_items` id, meaningless as a value to a reader) is never a row here at all — `src/contracts/attributeSchema.ts`'s `hidden` flag, checked nowhere else. Its information isn't lost, just relocated: any fact seeded alongside it (`code`, `description`, …) carries the same `template`-kind source, so its own provenance card names the map it came from instead (below: "Seeded from …").

Every recorded value carries a **provenance badge** immediately to its right:

```
Vendor        Northgate Public Services       [⚙ 14mo · ●●○]
Lifecycle     active                          [👤 2mo · ●●●]
Owner         → Housing Digital (team)        [▤ 14mo · ●●○]  (relationship, shown here read-only)
```

**Amended (SPEC-capture.md K-1, F2 "full K1"):** the `Vendor` row above reads `⚙`, not `▤` — a capture run's own `sources` row is always `kind = 'capture_job'` (SPEC-data-model.md §3.6), never `spreadsheet`/`document`; those two kinds are reserved for a person transcribing by hand. This worked example originally showed `Vendor` as spreadsheet-sourced (`▤`); it's corrected here to show what a genuinely machine-extracted-then-reviewed fact reads as, since that distinction is exactly the point of having a separate glyph for it. `Owner`'s own `▤` is untouched — it illustrates the other case, a fact a person typed in from a spreadsheet directly, never through capture.

Badge anatomy, fixed width so columns align:
- **Source kind glyph**: `▤` spreadsheet, `▣` document/PDF, `🗣` interview, `👤` manual, `⚙` capture job, `⌂` template, `⇄` merge resolution. Glyphs are from the icon set, not emoji, in production.
- **Age**: time since `facts.effective_date` if set, else the delta's commit time. `< 1mo`, `Nmo`, `Ny`. Turns to the warning colour at `STALE_AFTER_MONTHS` (§8.9).
- **Confidence**: three dots, filled by band: `●●●` ≥ `CONFIDENCE_HIGH`, `●●○` ≥ `CONFIDENCE_MEDIUM`, `●○○` below (§8.9). Human assertion is 1.0 and reads `●●●`.

**Tap (or hover, or focus)** on a badge opens a **provenance card**: source name with link, source kind, `source_ref` (e.g. `Applications.xlsx › Sheet 1 › C14`, `page 7`), effective date, recorded date, recorded by, confidence as a number, and **the supersession chain**: `Previously: "Civica" (▤ 3y · ●○○) → superseded 14mo ago`. Chain entries link to the delta and to the commit. This card is the answer to "why do we believe this", and it is one tap or hover away from every value on every screen — canvas tooltips reuse it. **Amended:** the trigger was hover-or-focus only; tap is added for touch parity — a badge is a real control on a touchscreen, not just a mouse affordance, and nothing about the card's own content changes. **Amended (Sprint U4-1 D2):** when the badge's own source is `template`-kind (a fact seeded from a starter map), the card also names it plainly — `Seeded from electricity_network v1` — fetched lazily on first hover/focus, the same as the supersession chain (`ProvenanceCard.tsx`'s `seededFrom`, `FactBadge.tsx`'s own lazy lookup by the source's `capability_map_id`). **Amended (ADR-021, Sprint C2b):** a refresh that resolved a structural conflict leaves a restore/retract (or retract/restore) pair on the element's existence chain, from a `preparation` commit and the `merge` commit that follows it. The supersession chain shows that pair as **one collapsed entry** — `Kept retracted on refresh from main (⇄ 2mo)` / `Kept on refresh from main (⇄ 2mo)`, worded from the `resolved_conflicts` rationale — expandable to the two underlying deltas and their commits. Never two bare "Restored" / "Retracted" lines a minute apart with no reason between them.

**Amended, element page only:** because the element page is this product's unit of trust (every fact a reader might act on lives here first), each attribute row additionally carries an always-visible inline line under the value — `manual · 2mo` — spelling out the source kind in words and the age, with no tap, hover, or focus needed to see that much. This is strictly additional to the badge (glyph/age/dots), which stays exactly as specified above; `source_ref` and confidence as a number still live only in the card. Nowhere else (canvas tooltips, relationship rows elsewhere in the product, other pages' badges) gets this inline line — the badge alone, tap/hover/focus for the rest, is still the rule everywhere else, precisely because the element page alone is asked to answer "where did this come from" without an interaction and no other view is.

If the same attribute has a different live value on any open, `shared_for_review` branch, a **disagreement marker** `⚠ differs on 2 changes` appears at the end of the row and opens a list of those branches with their values and badges.

### 4.4 Relationships grouped by type

One group per relationship type in a fixed order: `supports` (systems only), `owns` / owned by, `uses` / used by, `flows_to` / receives from. Each group is a list of rows:

```
uses  (3)
  → Address Gateway            container · in Integration Platform     [⚙ 5mo · ●●○]  💬 1
  → GOV.UK Notify              system · external (Cabinet Office)       [👤 5mo · ●●●]
used by  (1)
  ← Tenant Portal              system                                    [▤ 14mo · ●●○]
```

- Direction is explicit (`→` this uses that, `←` that uses this); both directions are shown in separate sub-groups so an element page never hides an inbound dependency.
- Each row: the other endpoint (link), its type and structural context, the relationship's own provenance badge, and an unresolved-comment count if any.
- `flows_to` rows also show `data_classification` as a chip when set, because that is the attribute a director asks about.
- The `owns` group marks the primary owner with `★`.
- Row hover shows the relationship's attributes (description, protocol) inline; click opens a compact relationship sheet with the same attribute/provenance layout as §4.3 — relationships do not get their own page. **Amendment (Sprint U4-1 B5):** ahead of that sheet existing (still future scope, Sprint U1 step 5's own note above), a `uses`/`flows_to` row shows its `description` (the verb-phrase label, now required at creation for these two types — RelationshipAdd.tsx) directly in the row, always, in quotes — not gated behind hover, since it's the whole point of the label being there. `supports`/`flows_to`'s `data_classification` chip and the `owns` group's `★` stay as already documented.

### 4.5 Structure

Parent (link) and children (list with type glyph, name, lifecycle chip). For a capability: level, parent capability, child capabilities, and the systems that support it (the same rows as the `supports` group, repeated here because directors look for them under "structure").

### 4.6 Changes touching this

Two lists:

1. **In flight**: every branch with status `draft` (own, or `shared_for_review`) / `proposed` / `in_review` / `approved` that has any delta with this element as subject or as a relationship endpoint. Row: branch title, status chip, what it does to this element in plain words derived from the delta kinds — `retires this system`, `changes vendor, lifecycle`, `adds 2 uses relationships`. Click opens the branch's to-be view scoped to this element with diff on (§6).
2. **History**: a timeline of every fact ever asserted about this element, newest first, from `deltas`: `14mo ago · vendor: Civica → Northgate · ▤ Applications.xlsx · merged in "Housing CRM replacement"`. Filterable by attribute. Each entry links to its commit and, if the commit is a merge, to the merge request. Retractions and restores appear here as events. This is the audit trail, and it is on the page, not behind an "export audit log" button.

### 4.7 Decisions

Decisions linked to this element via `decision_links`, plus decisions on any in-flight branch that touches it. Row: title, status chip, decided by / date, count of arguments for / against, linked assumptions with their status (an `invalidated` assumption is shown in the warning colour with the re-review nudge). Click opens the decision page. `Record a decision…` for contributor+.

### 4.8 Comments

The side panel (§7) docked to the right column on wide screens, filtered to this element and to relationships/deltas whose subject is this element. Unresolved count in the section header.

### 4.9 Rules for this page

- Nothing on this page is computed client-side from anything but the `elements_head`, `relationships_head`, `facts`, `deltas` and workflow tables at the selected ref. If a number can't be sourced from those, it isn't shown.
- Every value has a badge. No exceptions for "obvious" fields. `name` and `parent` have badges.
- Empty states are informative: "No decisions recorded about this system. 2 in-flight changes touch it without a linked decision." is the empty state for §4.7, not "No decisions".
- The page renders fully at `main`, at any tag, and at any branch, with the ref chip making it unambiguous which. Switching ref keeps scroll position and section state.
- Initial paint ≤ 300 ms after data for an element with 200 relationships; history loads lazily below the fold.

---

## 5. The review queue

**Where it lives (amended, F9 steps 1–2):** the queue is the **Review queue** tab of the Changes page (`src/ui/changes/ChangesTabs/`), beside **All**, not its own nav item (§2.0); its URLs are unchanged.

The queue is where capture becomes fact and where a change becomes reality. It has two item kinds with different units of review (ADR-004): a **capture draft** is reviewed delta by delta; a **merge request** is reviewed as a whole with its conflicts. Both use the same three-pane layout and the same keys.

### 5.1 Layout

```
┌─────────────┬───────────────────────────────────┬──────────────────────────┐
│ Queue list  │ Proposed fact / conflict           │ Source passage           │
│ (j/k)       │                                    │                          │
│             │  ▣ System · "Tenant Portal"        │ Applications.xlsx        │
│ ▸ Capture   │  ┌ create ───────────────────────┐ │ Sheet 1, rows 12–14      │
│   34 left   │  │ name        Tenant Portal      │ │ ┌──────────────────────┐ │
│   Apps.xlsx │  │ vendor      Civica             │ │ │ 12 Tenant Portal ... │ │
│             │  │ lifecycle   active             │ │ │ 13 Civica  Active ...│ │
│ ▸ Merge req │  │ parent      —                  │ │ │ 14 Housing Digital   │ │
│   Housing…  │  └────────────────────────────────┘ │ └──────────────────────┘ │
│   2 conflicts│                                    │                          │
│             │  Matched: none (new)  ●○○ 0.62     │ Highlighted: the cells   │
│             │  Similar: "Tenants Portal" 0.71 ⚠  │ the extractor used       │
│             │                                    │                          │
│             │  [a] accept  [m] merge into…       │                          │
│             │  [r] reject  [s] split   [e] edit  │                          │
└─────────────┴───────────────────────────────────┴──────────────────────────┘
```

- **Left**: queue items grouped by kind, then the current item's own list of units (deltas for a capture; conflict cards then clean changes for a merge request). Progress `34 left` and a session tally `21 accepted · 3 merged · 2 rejected`.
- **Centre**: the unit under review. For a capture delta: the proposed fact rendered exactly as it will appear on the element page (same attribute rows, same badge), the match outcome (§8 of the spec: `exact id`, `alias`, `name+context 0.71`, `none`), and any *similar* elements above 0.5 with a warning so a near-duplicate is one keypress from a merge.
- **Right**: the **source passage**. `source_ref` is resolved to the actual cells / page region / text span and rendered with the extractor's evidence highlighted. For spreadsheets, the row plus header row; for PDFs, the page image with a highlight box; for text, the paragraph with the span marked. No source, no accept: a proposed fact with an unresolvable `source_ref` is shown with a red bar and cannot be accepted until the reviewer attaches a source manually (`e`).

### 5.2 Actions

| Key | Action | Capture delta | Merge request card |
|---|---|---|---|
| `a` | **Accept** | Promote this delta into the target change branch (chosen once per session, changeable with `t`). | Field conflict: keep this change. Structural: keep the change side. |
| `m` | **Merge into…** | Open the match picker (prefilled with similar elements); choosing one converts the proposed `create` into `update` deltas against the existing element and records an `aliases` row for the matched string. | Identity warning: run `atlas.merge_elements` with a chosen survivor. |
| `r` | **Reject** | Discard this delta from the draft (recorded, not deleted — the draft keeps it with `rejected` in `capture_jobs.stats`). | Field conflict: keep main. Structural: keep the retraction. |
| `s` | **Split** | For a create with several attributes: accept the existence and selected attributes, reject the rest — a checklist over the attribute rows. For a whole draft: send selected deltas to a *different* change branch than the session target. | Not applicable (`s` is a no-op with a hint). |
| `e` | Edit before accepting | Change a value; the accepted delta carries the reviewer's manual source and confidence 1.0, and `resolved_conflicts` records the extractor's value as discarded. | Enter a custom resolution value. |
| `t` | Set target branch | Pick or create the change branch accepted deltas go to. | — |
| `j` / `k` | Next / previous unit | | |
| `x` | Toggle multi-select; then `a`/`r` apply to the selection | | |
| `u` | Undo the last decision (within the session, before apply) | | |
| `Enter` | Open the proposed element / conflicting element page in a peek panel | | |
| `o` | Open the source in full (new tab for PDFs; the sheet with the row focused for spreadsheets) | | |
| `⌘/Ctrl+Enter` | **Apply decisions**: write one commit to the target branch (capture) or one refresh commit (merge request) | | |
| `?` | Key legend | | |

Decisions are staged in the session and applied as one commit (`⌘/Ctrl+Enter`), so `u` is cheap and a review of 300 deltas produces one commit with one message, not 300. The staged state survives a reload (stored locally, keyed by the queue item and the branch head; discarded if the head moved).

### 5.3 Merge-request specifics

The centre pane for a merge request follows SPEC §7.4: summary row, then conflict cards in order — structural, field, identity — then clean changes collapsed. Each field-conflict card is a three-column comparison (`base` / `this change` / `main now`) with badges on all three; the reviewer's choice is rendered as a preview of the resulting attribute row before apply. Structural cards show the retraction and every dependant, with the two resolutions spelled out in consequences ("keeping the retraction also retracts 3 relationships and re-parents 2 containers under Integration Platform"). **Amended (ADR-021 §4.1 Case B, Sprint C2b):** when main retracted the element and the reviewer keeps it, the card also lists the element's pre-existing relationships main retracted *in the same commit as the element*, each with a checkbox **defaulting to restored** — that is the reading "keep element" implies, and it is not decidable from history whether main meant to retire them independently — so the reviewer unticks any that should stay retracted rather than discovering afterwards that a relationship silently vanished or silently came back. `Approve` and `Merge` are buttons, not keys — they are rare and consequential — and are disabled with a stated reason until the four conditions in SPEC §7.4 hold.

### 5.4 Keyboard-first means

- Every action is reachable without a pointer; the pointer is never required to *discover* an action (keys are printed on the buttons).
- Focus is never lost: after any action, focus moves to the next unit.
- The queue is usable at 100% zoom on a 13" laptop with the source pane visible; if the viewport is too narrow, the source pane becomes a toggle (`v`), never hidden silently.

---

## 6. Views

### 6.1 The five view kinds

| Kind | Scope | Nodes | Edges | Layout |
|---|---|---|---|---|
| **Capability map** | model | capabilities L1–L3 | none (structure is nesting) | a vertical list of L1 domains, one row each, collapsed by default (capability map density redesign): a real `<button>` with a chevron, the domain name, a plain-text coverage sentence ("5 of 7 capabilities have a supporting system"), a small dot-plus-text fact indicator for the domain's colour-by tone and for "no owner recorded", and a segmented coverage mini-bar (`role="img"`, purely informational, one segment per subtree capability) — never a filled background, pill, or border; a domain opens on click (session-only state, at most one open at a time — opening a second domain closes the first), auto-opened on load only for a deep-linked-into domain (`?domain=`) or the one most recently opened this session. An open domain reveals its header actions ("Open <name> →", the zoom link, Inspect, Reorder) and a responsive card grid (`.cardGrid`: 1 column below 768px, 2 at 768px, 3 at 1024px, 4 at >=1280px) of compact single-row L2 cards (L3 nested inside, same row shape) — name, a thin left-edge colour-by indicator, a supporting-system count, the same dot-plus-text fact indicators as the domain row, no repeated "supporting systems" label text. The `CapabilityTile` component this replaced (Sprint U4-1 C3, blueprint-framed, tone-filled) was deleted outright; there is no hero panel and no aggregate stat anywhere on this screen — a domain/card's colour-by tone and ownership are the only per-item facts shown, computed from the same `computeCapabilityRollup`/`metrics.ts` colour-by logic as before (visual treatment changed, not the underlying data or findings logic — this view states facts, it does not surface findings; that stays Director/Architect Home's job). Colour-by's own default (Sprint U4-1 C4): exposure for director home mode, coverage for architect, "None" (with a hint to link systems) only while the model has no systems at all — a person's last choice, once they've made one, always wins over that default (`user_preferences.capability_map_colour_by`). "+ Add capability" lives in the page's own header action area (Sprint U4-1 C5, the same spot Landscape's "+ Add system"/"+ Add actor" use), not the view's toolbar — colour-by stays there instead, a view control rather than a page action. An owner/architect can also run the model's own tree the other way (Sprint U4-1 C6): "Export as starter map" writes a new draft `capability_maps` row from it, and the tailoring flow's import picker offers draft maps (flagged "Draft") alongside published ones, so a fresh export is seedable into a real model for review before anyone decides to publish it (SPEC-data-model.md §3.10) |
| **Landscape** | model, optional capability filter | systems, grouped into swim-lanes by the *level-1* capability their **primary** `supports` edge rolls up to (`supports.role`, Sprint U4-1 B4) — a system with no primary edge lands by whichever was added most recently, flagged "+N" for the other lanes it also touches (tapping the chip lists them, with links — Sprint U4-2b item 11); every other level-1 lane a system also supports gets a linked reference chip, never a second tile; externals in a bottom lane | `uses`, `flows_to` between systems — **hidden by default** (V2 "landscape focus and filters"); a "Show connections" toggle (`LandscapeFocusPanel.tsx`) draws every one when checked, routed around any tile they'd otherwise cross (Sprint U4-2b item 9 — a straight line when nothing's in the way, an orthogonal detour through a clear lane/column gutter otherwise, and V2 adds: never diagonally across a lane boundary, even when unobstructed). Clicking a tile enters **focus mode** regardless of that toggle: only the focused system's own edges draw, and every other node fades to 20% opacity (`focusAlpha`, composed into the existing diff/comments-filter alpha chain, `LandscapeCanvas.tsx`'s `drawNode`) — a second click on the *same*, already-focused tile navigates (today's pre-V2 click-to-navigate, unchanged in that one case), a click on a different tile re-focuses onto it instead, and a click on empty canvas background or `Escape` both clear focus. An edge that would otherwise terminate at a tile in the platform band instead ends at a small lane-edge chip, unless that platform is itself the focused element. With "Route via platforms" on (`LandscapeInspectorContent.tsx`'s own Connections checkbox), focusing an integration platform additionally highlights every `uses`/`flows_to` edge elsewhere in the model naming it as `via` — such a flow's own endpoints are the source/target, never the platform, so this is a real addition to the focus set, not just the platform's own (rare) direct edges. A URL-shareable filter bar (`LandscapeFilterBar.tsx`; `?capabilities=`/`?lifecycle=`/`?criticality=`/`?kind=`/`?domain=`, comma-separated, multi-select) narrows the canvas to matching systems before layout runs at all, so lane emptiness/height/edge geometry all reflect the reduced set — actors are exempt from every facet (they carry none of the five attributes filtered on) | layered, auto-laid-out on every open (§6.4 below), band width the canvas's own on-screen width at layout time (min 1280px, Sprint U4-2b item 7) — header actions ("+ Add system", "+ Add actor") sit inline at >= 768px (§2.0's own mobile breakpoint); Sprint U4-1 E1 collapses them below it into a single "+ Add" disclosure; 390px (the capability map row's own narrow-mobile floor, above) is the Playwright viewport this is checked at, not a second breakpoint. Sprint U4-2b item 13: below 768px the canvas doesn't render at all — `LandscapeMobileList.tsx` instead, a collapsible list grouped the same way (`landscapeGroups.ts`'s own module comment has the full ordering rules: actors first, capability lanes by name, Unassigned, External last), each system row showing its lifecycle status, "+N" fallback marker, and `uses`/`used by` counts, tapping through to its own element page with a separate "Context →" link alongside. V2: every lane (empty or not) can be collapsed/expanded and independently pinned to the top of the canvas, in a user-chosen order — a per-user preference (`user_preferences.landscape_collapsed_lane_keys`/`landscape_expanded_lane_keys`/`landscape_pinned_lane_keys`), not a filter: toggling it recomputes layout locally (`useLandscapeDisplay.ts`), with no refetch, and is entirely independent of whatever filter is active |
| **Context** | one system or container (V3: any container gets its own Context page now, not just a system — see decision 17) | the hub, every system/container/actor it has a relationship with — **except a platform with at least one module (V3), which renders `PlatformStructureView.tsx` instead: its own module tiles only, no neighbours at all** (decision 17 has the full split), **and except a system of `kind: 'integration_platform'`, which renders `IntegrationPlatformContextView.tsx` instead: not its own direct neighbours (rare in practice) but every `uses`/`flows_to` edge elsewhere in the model naming it as `via`** | `uses`, `flows_to` — the "which module?" marker (S1 item 20's own health finding) is unchanged as a data-quality nudge, but V3 removed its own on-canvas marker along with the platform-level diagram it used to draw on; a platform's own rare direct edge is listed as plain text on its structure page instead (`computePlatformConnections`) | V1 (docs/prompts/atlas-prompt-pack.md): a C4 system-context diagram, `ContextDiagramCanvas.tsx`, on the same canvas technology as Landscape — hub centred, neighbours wrapped around it, the enterprise boundary and external band reused verbatim from `layout.ts`'s own shape; below 768px, `ContextMobileList.tsx`, the same content grouped by direction (uses / used by / flows in / flows out / people). This finally delivers on this table's own "same renderer, different preset" framing for Context — decision 7 (§10) records why it didn't from Sprint U1 through S1, and decision 10 records V1 closing that gap. V3 then split this one view into two: a plain system, a container, or a platform with zero modules keeps exactly this diagram (now never handling more than one hub's own relationships at a time — no module nesting left in it at all, decision 17); a platform with modules gets `PlatformStructureView.tsx`'s own structure-only page instead, with no diagram, no neighbours, and no edges. The hub's own header block still shows "Supports: <capabilities, primary first>" and "Owned by: <team>" (`supports`/`owns` edges — real facts about the hub, never a Context node or a drawn edge, `contextGrouping.ts`'s own module comment), each name a link; the empty state ("No connections to other systems or actors yet", with a link to add one on the element page) is judged on system/container/actor connections alone, so it still shows alongside a "Supports:" line when the hub has capabilities but no `uses`/`flows_to`/`owns` neighbours. **Label routing rework (16 September; retargeted to a single hub's own neighbours by V3 — decision 17):** the diagram is built and tested against real density — its standing fixture is a container (SAP PM, one of SAP's own modules) with four internal neighbours carrying one or two flows each and one external actor (`src/ui/context/fixtures/sapContext.ts`, seeded for Playwright by `e2e/fixtures/sapContextFixture.ts`), never a synthetic two-neighbour case; the rework's own engineering was originally built and tested against the platform level, before V3 moved the whole density problem down to a single hub. Four rules, all in `contextDiagramLayout.ts`: (1) neighbours **fan** in one row, with a gap that grows with their count (five spread wider than two; the gap shrinks to the minimum gutter before the row ever wraps); (2) every edge is an **orthogonal route with its own lane** in the channel between hub and neighbours and its own attach point on the hub's bottom edge and the neighbour's top edge, so no two edges share a segment — an edge from a row further down (an external below the boundary, a wrapped row) rises outside the rows above it, never through a tile; (3) each verb is a **pill on its own edge's drop, just above the neighbour it leaves** (the drop is the leader), stacked per neighbour in a reserved band under the lanes and clamped to its tile's span, so adjacent neighbours' labels cannot overlap; (4) a **collision audit** over the real, font-measured pills decides the default: labels shown when clean, hidden when they would still stack — then hovering or tapping an edge reveals its label, and the toolbar's "Labels" toggle (`l`) forces either way. Labels are never pushed or wrapped into an unreadable layout to keep them visible. **Integration platform context (per-item-actions follow-up era):** a third branch alongside the two above — `useElementContext.ts` routes a `kind: 'integration_platform'` hub to `IntegrationPlatformContextView.tsx`, whose own layout (`integrationPlatformContextLayout.ts`) is a different shape entirely: three fixed columns (sources left, the platform centred, targets right), each via-flow drawn as two segments (source → platform, platform → target) with the relationship's own verb phrase on the first segment and its data classification on the second, an IT/OT boundary crossing highlighted on both. Deliberately simpler than the neighbour-fan engine above — no row wrapping, no label-collision audit (that module's own comment names both as scope decisions, not oversights). Header states "N flows via this platform · M sources · K targets"; the same "Flows via this platform" list the element page already shows (`PlatformFlowsSection.tsx`) sits below the canvas; mobile drops the canvas for a list grouped by source instead (`IntegrationPlatformMobileList.tsx`), which alone covers what the canvas and the below-canvas list together show on desktop. The architect door's own "integration platform with nothing via it" finding links a single unused platform straight to this page. The landscape's "Route via platforms" toggle gained the matching other half: focusing an integration platform there now highlights every via-flow through it, not just its own rare direct edges. |
| **Container** | one system | its containers, plus external systems/containers they `uses`/`flows_to` | `uses`, `flows_to` at container grain | layered inside the system frame; externals outside |
| **Roadmap** | model, as-is/to-be | systems with a recorded `introduced`/`plannedEnd`/`supportEndsAt` (a system with none of the three is dropped, never shown as an empty bar — rule 7), grouped into rows by the *level-1* capability their **primary** `supports` edge rolls up to (`l1AncestorOf`, same rollup Landscape/capability-map colour-by already use), unassigned last | none drawn as edges — a merged/planned `record`/`propose` branch's own `target_date` instead plots **markers** on the timeline: a system `element.create` (add), a `lifecycleStatus: 'retiring'` update (retire), and a same-change `supports` retract+create pair onto the same capability (replace, drawn as an arrow between the two systems' own rows) — `roadmapChangeEvents.ts`'s own module comment has the full derivation; an event with nowhere to place a marker (e.g. an added system with no lifecycle dates yet) still always shows in the always-present changes list below the timeline | plain DOM/CSS, not Canvas (decision 7 below) — one row per system, `left`/`width` computed as a percent of the model's own date range (`roadmapTimelineScale.ts`), quarterly axis ticks; below 768px, the fixed name column narrows and every other axis tick is hidden rather than either overlapping or truncating the axis to nothing. A capability filter/owner filter/criticality filter/"support ending soon" filter (`roadmapFilterBar.tsx`, URL-shareable, the same comma-separated multi-select convention as Landscape's own filter bar) and an as-is/to-be toggle (which *branches* count as a change marker at all — `roadmapEligibility.ts`; distinct from `BranchViewModeControl`'s own per-branch as-is/to-be, which picks one branch's own fork side) both apply identically to the on-screen view and to CSV/PNG export (`roadmapVisibleData.ts`'s own shared filter/mode application, so what's exported never drifts from what's shown). Known gaps, disclosed rather than silently handled: a split-branch rollup into "one logical change" (`resolveChangeLineage`) isn't wired in yet, so a partial-acceptance split branch can show as a second, separate roadmap entry alongside its original; there is no "contract ending" concept in the data model, so that prompt-pack wording is mapped onto `supportEndsAt` and labelled "Support ending" rather than inventing a new fact; version-upgrade markers and version-anchored tray deep links are two distinct, ambiguous senses of "version" with no existing read path and are out of scope here |

**Landscape node corner assignment (Sprint M1b, `docs/HANDOFF-M1b-comments.md`):** a landscape node can carry more than one small badge at once (the diff badge, the "+N" other-lanes marker, the unresolved-comment marker) and no corner is ever shared — each badge kind owns exactly one corner, permanently, so a future one doesn't have to relitigate this. Top-left: the diff badge (§6.3, Diff mode only). Top-right: "+N" other-lanes (Sprint U4-1 B4 — assigned first, so it keeps first claim). Bottom-right: the unresolved-comment marker (Sprint M1b). Bottom-left is unclaimed — the next badge kind takes it, not one of the other three.

All four were designed as the *same* renderer with a different query and layout preset — see decision 7 (§10) for where the implementation departed from that, and why. Nothing is drawn; a view with zero results says so. A fifth kind, Component, existed one level below Container until S1 item 18 removed the component level from the taxonomy entirely (ADR-001).

Sprint U1 step 4 builds the renderer and the **Landscape** kind end to end. Context and Container reuse the same renderer with their own query and layout preset in a later step. Capability map is Sprint U2 — it renders the model's own capability elements (SPEC §3.9), not the versioned starter-content maps (SPEC §3.10, ADR-012) used to seed them.

### 6.2 As-is / to-be selector

A segmented control on every canvas: `As-is` · `To-be` · `Diff`. It is bound to the ref chip:

**Built** (Sprint C1; see decision 8, §10): `src/ui/branches/BranchViewModeControl.tsx`, shown on every canvas whenever the current ref is a branch (hidden at `main`/a tag) and wired into Landscape, Context and Container (`src/ui/routes/{Landscape,Context,Container}Page.tsx` — Component's own `ComponentPage.tsx` had it too, until S1 item 18 removed that page along with the component level). `src/ui/routes/VersionDiffPage.tsx`'s standalone comparison page and the `?ref=&diff=` URL convention this section describes both still exist too — the control is a second way to reach the same comparison, in place on a canvas, not a replacement for the page. `1`/`2`/`3` (§8.8's keyboard table) as a shortcut for the three tabs is not wired yet — see SPEC §11 (target M1).

- At `main` or a tag, the control is hidden; there is nothing to compare.
- At a branch, **As-is** = `head(mergeBase(B))`, **To-be** = `head(B.head)`, **Diff** = to-be with change highlighting relative to as-is (SPEC §7.1). Positions come from the same `view_layouts` rows in all three so nothing jumps when toggling.
- The `diff=` URL parameter allows any two refs to be compared (`?ref=tag:v2026-Q2&diff=tag:v2026-Q1`), which is how a director sees "what changed since last quarter".

### 6.3 Diff highlighting rules

Colour is never the only signal. Each state has a colour, a marker glyph, a border style, and a legend entry, and the whole scheme must survive greyscale and each of protanopia, deuteranopia and tritanopia (checked with a simulator in CI screenshots).

| State | Colour token | Marker | Border | Fill |
|---|---|---|---|---|
| Unchanged | `--diff-none` (neutral, 60% opacity in Diff mode) | none | solid 1 px | surface |
| **Added** | `--diff-added` (blue #0072B2 / dark #7FBDE9) | `+` badge top-left | solid 2 px | surface tinted 12% |
| **Removed** | `--diff-removed` (vermillion #D55E00 / dark #F2A162) | `−` badge top-left | dashed 2 px | hatched, 50% opacity |
| **Changed** | `--diff-changed` (orange #E69F00 / dark #F3C64C) | `~` badge with count of changed attributes | solid 2 px | surface tinted 12% |
| Moved (parent changed) | `--diff-changed` | `⤴` badge | solid 2 px | as changed, plus a ghost at the old position at 25% |

Edges: added = solid 2 px in `--diff-added` with `+` at midpoint; removed = dashed in `--diff-removed`; changed attributes = `~` at midpoint. Removed nodes stay on the canvas in Diff mode (ghosted) so a director can see what is going away; they vanish in To-be.

Hover on any marker shows the changed attributes with base → new and both badges. The legend is pinned bottom-left whenever Diff is on and lists the three states with their markers, so the encoding is always on screen.

### 6.4 Layout persistence

Positions are hints (ADR-011). No view kind reads or writes `view_layouts` any more — the landscape (Sprint U1's own auto-layout target) was the only one that ever did, and Sprint U4-2b item 6 removed that: it now recomputes its layout fresh on every open, with no saved-position round trip, no staleness after the model itself changes shape, and no `Reset layout` action left to need (there's nothing to reset). Auto-layout is deterministic for the same query result and the same canvas width (§6.1's own width note, item 7), so two people looking at the same model, at the same window size, still see the same picture — "two people see the same picture until one of them drags" no longer needs a saved drag to be true; determinism alone gives it. There is no per-node drag-to-reposition gesture built for the landscape (only the canvas-wide pan `LandscapeCanvas.tsx` has) — if one is ever added, it is session-only state in that component, never written back to `view_layouts`.

`view_layouts` itself stays in the schema (`src/db/views.ts`'s own module comment) — a future feature may yet want per-user saved positions on some view kind — but nothing in the app currently writes to it.

### 6.5 Inspector panel

V2b's shared right-side panel — one component (`src/ui/components/Inspector`), not a per-view reimplementation, on any view that needs to show detail about a selection, the connections around it, and how the view is filtered. Landscape was the first view it landed on, replacing that view's own `LandscapeFocusPanel` (view options, per-lane collapse/pin) and `LandscapeFilterBar` (the capability/lifecycle/criticality/kind/domain filter strip that used to sit above the canvas). Capability map was the second. Context is the third and last, closing out the rollout — inheriting the shell the first two proved, with no further view currently planned to adopt it.

- **Collapsible, fixed width — not resizable.** Resizable was the original ask; deferred deliberately (a scope correction made when this was planned) to "collapsible at a fixed width first, drag-to-resize as a later refinement" — there is no drag handle anywhere in the product yet, and this isn't where one starts.
- **Collapses to a slim icon strip when nothing is focused; opens on focus.** Visibility is the union of two things: a saved per-user resting preference (`user_preferences.inspector_collapsed`, `useInspectorCollapsedPreference.ts` — one column, shared across every view the Inspector appears on, not per-view) and whether the calling view currently has something selected — a selection always forces the panel open, regardless of the saved preference; collapsing while something is selected updates the saved preference invisibly, taking visible effect once the selection clears. Read-only throughout (no editing affordance in the panel itself — every action opens the element's own page instead).
- **Sections**, each an ordinary `CollapsibleSection` (§4's own disclosure pattern — no tabs, consistent with every other multi-part surface in this product): Selection, Connections, Filters, Actions — a view omits any section it has nothing to offer rather than showing it empty (Capability map's own Selection/Connections/Actions below are absent with nothing inspected; a view with no filters at all would omit that section entirely, though neither Landscape nor Capability map is that view).
- Icons: `SlidersHorizontal` for Filters, `ChevronLeft`/`ChevronRight` for the collapse toggle (§2.0's own curated set).

**Landscape's own content:**
  - **Selection** — the focused element's name, type, lifecycle, criticality, domain, owners by role, and what it supports (with role).
  - **Connections** — neighbours with their verb and direction, plus the view's own edge-display options ("Show connections", "Route via platforms") and the per-lane collapse/pin controls carried over from the old focus panel (not named in the original ask, but dropping them would have been a real regression — no other section was given a home for them).
  - **Filters** — capability/lifecycle/criticality/kind/domain (unchanged in substance from the old filter strip, just relocated).
  - **Actions** — "Open element →" and "Context →", the same navigation every zoom-chain link elsewhere in this product already uses (§2.1), never a bespoke edit control.

**Capability map's own content** — genuinely new on this view (there was no existing focus/filter panel here to replace), so two things needed a fresh decision rather than a straight port:

- **Getting a tile into the Inspector.** Every tile (L1 header, L2 card, L3 leaf; desktop and the <768px accordion/dense-row layouts alike) is already a full stretched-link that navigates straight to the element page — there was no click-to-select precedent to repurpose the way Landscape's own canvas focus already worked, and intercepting the tile's own primary click (first click selects, second navigates) would have been a new interaction mode to learn on this view alone. Decided instead: a second small corner button per tile (`Info`, §2.0's curated set) — the same non-navigating-click pattern the comment-marker button already established on this exact tile — opens the Inspector scoped to that capability; the tile's own primary link keeps navigating on a direct click, unchanged.
- **Selection** — name, level (L1/L2/L3, read off the already-built tree rather than re-derived from `parent_id`), and the capability's own *direct* facts: oldest lifecycle stage, worst criticality, worst fit-for-purpose, OT share (`metrics.ts`'s per-tile functions — the same ones an L2/L3 tile's own tone already uses), and owners by role (an `owns` edge can target a capability directly, not just a system — the same `ownersByRole` helper Landscape uses, extracted to `src/ui/elements/ownersByRole.ts` once this became its second caller). A capability covered only via a supporting system's own owner (`selfOwnedIds`, the ancestor-aware definition L1 tiles already use for "no owner" gating) shows as "Owned (via a supporting system)" rather than a resolved name — resolving *that* owner would need new plumbing not worth it for this rollout. Deliberately **not** rolled up the way an L1 tile's own tone chip is (`aggregateTileColourFor`/`capabilityRollup.ts` — worst-of the whole subtree): Selection always shows this one capability's own direct facts, so an L1's Selection panel can read narrower than its own tile's aggregate tone. Both are true, just at different scopes.
- **Connections** — every system with a direct `supports` edge into this exact capability, plus the same "→ Landscape" zoom link every tile already shows next to its own count.
- **Filters** — colour-by (the `<select>` that used to sit in `CapabilityMapView`'s own toolbar) and Reorder mode (the checkbox from the same toolbar) — this view's whole filter/view-option surface, so nothing else moved in. Both keep controlling `CapabilityMapView` exactly as before (the view still reads `colourBy`/`reorderMode` to tint tiles and show move buttons); only the controls themselves relocated.
- **Actions** — "Open element →" only; a capability has no Context view of its own to link to.

**Context's own content** — the "hub + direct neighbours" diagram (`ContextView.tsx`'s `group` kind) only; the platform-structure page (a platform with modules, `PlatformStructureView.tsx`) is a plain module grid with no diagram or selection concept at all and does not get an Inspector. Two more decisions, both asked and resolved before building this one:

- **Getting a neighbour into the Inspector.** Context's diagram is Canvas 2D, the same renderer Landscape's own canvas already uses (`ContextDiagramCanvas.tsx`'s own module comment: "reusing its zoom/pan/fit shape verbatim") — unlike Capability map's DOM tiles, there was a real click-to-focus precedent one component over to follow, not just a comment-marker-style button to copy. Decided: click-to-focus, the same two-step model as Landscape — a first click on a neighbour tile opens the Inspector (no navigation); a second click on the already-focused tile navigates (to the neighbour's own Context page for a system/container, its element page for an actor), unchanged from before this rollout. The **hub tile itself never enters focus** — it already has a permanent header (`ContextView.tsx`'s own "Supports"/"Owned by" lines) describing it, so a single click on the hub still navigates straight to its own element page, same as always; focusing it in the Inspector too would just duplicate the header. A background click, or Escape, clears focus — same convention Landscape's canvas already uses. The focused tile reads with the same thicker, full-strength border the hub tile already gets — never colour-only, since the Inspector's own Selection heading names it too.
- **Desktop-canvas only, no Filters section.** Unlike Capability map (whose Inspector appears on both its desktop and mobile layouts), Context's Inspector only appears alongside the desktop canvas — `ContextMobileList.tsx`'s own rows already show a neighbour's name, type, lifecycle, external flag and edge verb inline, so there's little the Inspector would add on mobile, and no click-to-focus mechanism exists there either. There's also no Filters section: the diagram's existing Zoom/Fit/Labels toolbar stays exactly where it is (on-canvas viewport chrome, not a content-filtering view option the way Landscape's "Show connections"/"Route via platforms" were) — a view with nothing to filter omits the section entirely, per this subsection's own general rule above.
- **Selection** — the focused neighbour's name, type, lifecycle (system/container only) and an `external` chip when set. **Connections** — that neighbour's own edge(s) to the hub, via `contextGrouping.ts`'s existing `edgeLabel` (already the exact verb/direction text `ContextMobileList.tsx`'s own rows show) — never re-derived, since `useElementContext.ts` already hands the page a fully-grouped `ContextGroup` with each neighbour's edges resolved, unlike Landscape/Capability map's raw-edges-plus-a-by-id-map shape. **Actions** — "Open element →" always, "Context →" for a system/container neighbour only (an actor has none).

---

## 7. Comments

### 7.1 Anchors

Comments attach to elements, relationships, deltas, branches and decisions (SPEC §3.8) — never to a point on a canvas. On the canvas, a comment marker `💬 n` (unresolved count) sits at the top-right of the node or at the midpoint of the edge it is anchored to; on the element page, markers sit on the row. "Comment on this value" from an attribute row anchors to the *delta currently asserting it* — that is how attribute-level comments exist without an attribute anchor type, and why they survive supersession (the comment stays with the fact that was commented on, and the provenance card shows it in the chain).

Starting a comment from a canvas node optionally stores `view_id`/`hint_x`/`hint_y` so the marker can sit where the author pointed; deleting the view moves the marker to the node's default position, never loses the comment.

### 7.2 Side panel

One panel, right-docked, toggled with `c`, the same everywhere:

- Header: scope (`This element` · `This view` · `This change` · `Model`) with the unresolved count, and a `Show resolved` toggle.
- Threads: root comment, replies indented one level (flat thread, ADR-010), author, age. Each thread shows its anchor as a breadcrumb line; clicking it navigates (and, on a canvas, pans to it). (ADR-010's Sprint M1a amendment dropped the `team`/`internal` visibility split this line originally named a chip for.)
- Composer at the bottom, `⌘/Ctrl+Enter` to post, `@` mentions members.
- `Resolve` on the thread for architect+; resolved threads collapse to one line and remain in history.

### 7.3 Unresolved counts

Shown at every scope where a person makes a decision: element header, canvas node markers, view title, branch row in the queue and dashboards, merge-request summary. A merge request's summary shows `n unresolved`, and the `Merge` button's tooltip lists it alongside the real disabled reasons when > 0. **Comments never block a merge.** Comments are conversation; a gate needs an explicit mechanism (a blocking flag or a required approval), which would be a separate decision. ADR-006 stands as written.

---

## 8. Design system constraints

### 8.1 Typography

System font stack (`Inter` if bundled, else `-apple-system, Segoe UI, Roboto, sans-serif`), tabular numerals on. Scale (px / line-height), one scale for both density modes; density changes spacing, not type:

| Token | Size / LH | Use |
|---|---|---|
| `--text-xs` | 11 / 16 | badges, canvas labels at low zoom |
| `--text-sm` | 13 / 20 | table rows, secondary text, canvas labels |
| `--text-md` | 14 / 22 | body, forms, list rows |
| `--text-lg` | 16 / 24 | section headers, element page rows |
| `--text-xl` | 20 / 28 | page titles in compact, panel titles |
| `--text-2xl` | 24 / 32 | element page title |
| `--text-3xl` | 32 / 40 | director's door heading only |

Monospace (`ui-monospace, SFMono-Regular, Menlo`) for ids, `source_ref`, hashes. Minimum rendered text on canvas is 11 px; below that labels are hidden by the LOD rules, never scaled smaller.

### 8.2 Spacing

4 px base. `--space-1` 4 · `-2` 8 · `-3` 12 · `-4` 16 · `-6` 24 · `-8` 32 · `-12` 48 · `-16` 64. Radii: `--radius-sm` 4 (chips, badges), `--radius-md` 6 (cards, inputs), `--radius-lg` 10 (panels). Borders 1 px; 2 px only for diff and focus.

### 8.3 Density modes

`comfortable` (default for directors) and `compact` (default for architects), per-user preference, toggled with `⌘/Ctrl+Shift+D`.

| | comfortable | compact |
|---|---|---|
| list/table row height | 40 | 28 |
| attribute row on element page | 36 | 26 |
| canvas node min height | 48 | 36 |
| panel padding | `--space-4` | `--space-2` |
| queue units visible on 800 px tall viewport | ~14 | ~22 |

Type sizes do not change between modes.

### 8.4 Colour tokens

Semantic tokens only; components never reference a raw hex. Light / dark values; dark is a first-class theme from day one, not an inversion — chosen for AA contrast (≥ 4.5:1 text, ≥ 3:1 UI) in both.

**Surfaces and text**

| Token | Light | Dark |
|---|---|---|
| `--bg` | #FFFFFF | #0F1115 |
| `--bg-subtle` | #F6F7F9 | #161A21 |
| `--surface` | #FFFFFF | #1B2029 |
| `--surface-raised` | #FFFFFF + shadow | #222834 |
| `--border` | #D9DEE5 | #2E3644 |
| `--border-strong` | #B8C0CC | #465063 |
| `--text` | #14181F | #E6E9EF |
| `--text-muted` | #5B6472 | #9AA4B4 |
| `--text-faint` | #8A93A1 | #6B7585 |
| `--accent` | #0B5FFF | #6EA0FF |
| `--accent-fg` | #FFFFFF | #0F1115 |
| `--focus` | #0B5FFF, 2 px ring + 2 px offset | #6EA0FF |

**Diff** (Okabe–Ito derived, §6.3)

| Token | Light | Dark |
|---|---|---|
| `--diff-added` | #0072B2 | #7FBDE9 |
| `--diff-removed` | #D55E00 | #F2A162 |
| `--diff-changed` | #E69F00 | #F3C64C |
| `--diff-none` | `--border` at 60% | same |

**Status**

| Token | Meaning | Light | Dark |
|---|---|---|---|
| `--status-ok` | validation pass, `active`, `accepted`, `validated` | #009E73 | #5FD3A9 |
| `--status-warn` | stale (> `STALE_AFTER_MONTHS`), low confidence, `retiring`, `proposed` > 30 d, `invalidated` assumption | #E69F00 | #F3C64C |
| `--status-danger` | validation fail, blocking conflict, missing source, `rejected` | #D55E00 | #F2A162 |
| `--status-info` | `planned`, `in_review`, identity warning | #0072B2 | #7FBDE9 |
| `--status-neutral` | `retired`, `archived`, `draft`, resolved comment | #8A93A1 | #6B7585 |

Warn and danger deliberately share hue families with diff-changed and diff-removed; they never appear on the same node at the same time (diff markers are on the node, status is in the chip), and both always carry a glyph. `--status-ok` green is never used for "added" and `--status-danger` never for "removed" — diff and status are different vocabularies and must not be read across.

**Confidence dots** use `--text` filled / `--border-strong` empty, no colour: confidence is a count, not a judgement.

### 8.4a What each status colour means (2026-11-09)

One meaning per colour, everywhere a status chip, stripe or colour-by uses it. Always with a word beside it, never colour alone.

| Tone | Token | Means | Examples |
|---|---|---|---|
| Green | `ok` | Healthy, good, done | Active system, Invest, good or excellent fit, approved or merged change, closed project |
| Amber | `warn` | Needs attention soon | Retiring system, high criticality, adequate or poor fit, project on hold, changes requested |
| Red | `danger` | A problem now | Retired system, critical, rejected change |
| Blue | `info` | In progress or informational, never a risk | Planned system, Keep as is, Move to another system, Switch off, change in review, active project, replacement planned |
| Grey | `neutral` | Not assessed, inactive or ended | Draft, no system recorded, cancelled, low criticality, IT/OT domain |

A mapping that needs a new meaning picks the tone from this table rather than the nearest-looking colour; `src/ui/elements/statusToneMeaning.test.ts` pins the shared mappings so a drift fails a test. The IT/OT colour-by on the landscape is the one exception: it exists to tell domains apart, so non-IT tiles read blue.

### 8.5 Element type glyphs

One glyph per type, fixed, used in breadcrumbs, canvas, lists, badges: capability `◫`, system `▣`, container `▢`, actor `◉` (person) / `◎` (team). External elements get a dotted outline on the glyph. Relationship types on canvas: `supports` never drawn as an edge (it is the landscape's lane structure); `uses` solid arrow; `flows_to` solid arrow with a small `⇢` label glyph; `owns` never drawn on canvas (shown on the element page). One arrowhead style. See §9.

### 8.6 Performance: 60 fps on 2,000 elements

Budget: 16.6 ms per frame during pan/zoom, on a 2020 13" laptop with integrated graphics, 2,000 nodes and 4,000 edges in a landscape view.

Rules that follow from the budget:

- **Canvas 2D renderer** for nodes, edges and labels; DOM only for the hovered/selected node's overlay, tooltips, and the breadcrumb. WebGL is the upgrade path if Canvas 2D fails the budget at 2,000, not the starting point. SVG is not used for the graph at all.
- **Layout in a Web Worker**, never on the main thread; results are positions, written back in one message. First layout of 2,000 nodes ≤ 2 s; incremental re-layout after a diff toggle ≤ 500 ms.
- **Viewport culling**: only nodes intersecting the viewport (+ 20% margin) are drawn.
- **Level of detail**: labels drawn only when node width on screen ≥ 64 px; attributes chips ≥ 160 px; edges thinner than 0.5 px on screen are drawn as a single aggregated stroke per node pair; below 0.25 px not drawn.
- **Quantised zoom for text**: text is rasterised at the nearest of 8 zoom steps and scaled between, so no per-frame text layout.
- **Static during gesture**: hover effects, comment markers and diff badges freeze during a gesture and repaint on settle.
- **Playwright perf test**: a fixture model with 2,000 systems / 4,000 edges; a scripted 3 s pan+zoom measured via `requestAnimationFrame` timing, on CI's software renderer scaled by a measured factor. Regressions fail the build against a **gate** of ≥ 55 fps p50 and ≥ 28 fps p5 — a measured no-regression baseline (`e2e/landscape-perf.spec.ts`, Sprint C1-H item 1), not this section's own **target** of ≥ 45 fps p5, which the test cannot yet pass; closing that gap is tracked at `docs/SPEC-data-model.md` §11 (target R-perf), not silently lowered to match what's currently measured.

### 8.7 Accessibility

WCAG 2.2 AA. Every canvas interaction has a keyboard and a list equivalent (the element page and the relationships list *are* the accessible view of any diagram). Focus ring on everything focusable. `prefers-reduced-motion` disables transitions. Diff and status never colour-only (§6.3, §8.4). Minimum hit target 24 px.

### 8.8 Keyboard shortcuts

Global:

| Key | Action |
|---|---|
| `⌘/Ctrl+K` | Command palette: search elements, branches, decisions, views; run any action |
| `/` | Focus search |
| `g` then `h` / `c` / `l` / `q` / `b` / `d` | Go to: home · capability map · landscape · review queue · my branches · decisions |
| `[` / `]` | Previous / next ref in the ref chip (main, tags, branches in order) |
| `c` | Toggle comments panel |
| `?` | Shortcut legend |
| `⌘/Ctrl+Shift+D` | Toggle density |
| `⌘/Ctrl+Shift+L` | Toggle theme (system · light · dark) |
| `Esc` | Close panel / clear selection / exit peek |

Canvas:

| Key | Action |
|---|---|
| `+` / `-` / `0` | Zoom in / out / fit |
| `l` | Context diagram: show / hide every edge's verb label (the toolbar's "Labels" toggle; §6.1's Context row) |
| `Enter` | Zoom into selection (semantic) |
| `Backspace` | Zoom out to parent scope |
| Arrow keys | Move selection to nearest node in that direction |
| `Space` + drag | Pan |
| `i` | Open element page for selection |
| `p` | Peek: element page in a side sheet without leaving the canvas |
| `1` / `2` / `3` | As-is · To-be · Diff |
| `f` | Filter chips — real on the landscape as of V2 "landscape focus and filters" (`LandscapeCanvas.tsx`'s own `onOpenFilterBar`, opening `LandscapeFilterBar.tsx`'s facets and moving focus there), but not for the exact five facets this row originally named: V2 ships **capability, lifecycle, criticality, kind, domain** — of this row's own original list, only capability and lifecycle match; **external, stale, low confidence remain undelivered**, not silently covered by this binding |
| `.` | Focus the legend |

Element page:

| Key | Action |
|---|---|
| `e` | Edit (on a draft branch) / propose a change |
| `h` | Jump to History |
| `d` | Record a decision |
| `n` | New comment on the focused row |
| `⌘/Ctrl+C` on the title | Copy deep link |

Review queue: §5.2.

All shortcuts are single-key where safe, and every one is discoverable in the palette and the `?` legend. No shortcut is ever the only way to do something.

### 8.9 Thresholds

Three constants, global for v1, defined once in `src/contracts/thresholds.ts` and imported by engine, UI and tests. Nothing else may restate the numbers.

| Constant | Value | Used by |
|---|---|---|
| `STALE_AFTER_MONTHS` | 12 (the default; each organisation sets its own, `organisations.stale_after_months`, 1–60, owner or architect) | badge age colour (§4.3), staleness health finding, `--status-warn` |
| `CONFIDENCE_HIGH` | 0.9 | `●●●` band |
| `CONFIDENCE_MEDIUM` | 0.7 | `●●○` band, confidence health chip |

If per-model thresholds are ever wanted, they become a settings row plus a lookup that falls back to these constants — not a refactor. There is no evidence yet that organisations want different thresholds, and per-model settings would cost a UI and tests.

### 8.10 Buttons

One component (`src/ui/components/Button/Button.tsx`), three tiers, global — checked once here, not re-litigated per screen. A `LinkButton` (`Link` styled identically, for real navigation) shares the same three.

| Variant | Look | For |
|---|---|---|
| `primary` | Solid, `--accent` | The one main forward action per section — `Approve`, `Merge`, `Save`. At most one per section; a section with two equally-weighted forward actions has picked the wrong one to make `primary`, not grown a second. |
| `secondary` | Outlined, `--border-strong` | Any other safe, reversible action — `Cancel` (closing a form that hasn't committed anything yet), `Back`, `Refresh`, a lifecycle change with an easy way back (`Archive`/`Restore`, `Retire…`). |
| `destructive` | Outlined in `--status-danger` | An action that removes, retracts, cancels, revokes, or deletes something real — cancelling an already-open change, removing a relationship or an element from the model, revoking an invite, removing a member, deleting a model or organisation. |

`destructive` is never rendered as plain text, a bare link, or `ghost` — found in a walkthrough as "Cancel this change…" rendering `ghost`, indistinguishable from a safe action until read closely. A destructive action inside a non-Button list control (an element header's "⋯" overflow menu, a relationship row's own menu) isn't wrapped in the full outlined pill — that would look wrong in a menu — but still gets the warning tone as text colour (`--status-danger`), never the same neutral colour as the rest of the list.

The test that decides the tier: would picking this by accident or muscle memory lose something a reader can't get back in a click or two? A form's own `Cancel`/`Back` that discards nothing yet-committed is `secondary`; an action whose own effect sentence has to spell out what it retracts (`RemoveFromModelAction.tsx`'s own confirmation panel) is `destructive`. Not every "closes something" action is destructive — reversibility is what's being judged, not the verb alone; `Archive`/`Deprecate` stay `secondary` exactly because a `Restore` sits right next to them.

---

## 9. What we will not build

Stated so that a feature request has to argue against a written decision:

- **Freeform drawing.** No pen, no shapes tool, no text boxes on the canvas beyond `view_annotations` (which are sticky notes and highlights on a query result, visually quarantined, never exported as model).
- **Arbitrary shapes.** Every type has one shape. There is no shape picker, no icon library per element, no "make this one a cylinder".
- **Per-diagram styling.** No colours, fonts, line weights or themes per view. Styling is the design system's; the only per-view state is positions and annotations.
- **An arrow-head zoo.** One arrowhead. Direction is the only thing an arrowhead encodes. Relationship type is encoded by the relationship's label glyph and, where relevant, by not drawing the edge at all (`supports`, `owns`).
- **Layer/grouping boxes drawn by hand.** Grouping is structural (`parent_id`) or by query (lanes by capability). If you want a box around three systems, they need a shared capability or parent — otherwise the box would be a fact with no provenance.
- **Diagram export as the deliverable.** PNG/PDF export exists (with the diff legend and ref stamped on it), but the URL is the deliverable; the export is a courtesy.
- **A maturity heat-map.** See ADR-000 preface #6. Health chips (§3.1) are derived from facts; a maturity score would be an opinion without a source.

---

## 10. Decisions recorded

Raised as open items in the first draft; resolved by the product owner and now binding:

1. **`user_preferences` is its own table, keyed on `user_id`**, not folded into `members`. Preferences belong to the person and follow them across organisations; `members` is per-organisation and would duplicate them. Added in the first UI migration (SPEC §3.2).
2. **Staleness and confidence thresholds are global for v1**, in one config module (§8.9). Per-model settings, if ever wanted, are a settings row plus a lookup, not a refactor.
3. **Unresolved comments do not block a merge** (§7.3). A gate needs an explicit mechanism and is a separate decision if it ever comes up. ADR-006 unchanged.
4. **"Planned replacement" requires a retract delta** in the same approved change (§3.1). A new system beside an ageing one is not a replacement. With no retract delta, the exposure chip is shown, not weakened.
5. **A contributor never commits to main; an architect or owner may, directly** (§4.2, ADR-015, SPEC §5.3). This is a permanent role rule, not a placeholder for a not-yet-built review queue — once branches and a review queue exist in the UI, a contributor's route to main is still always through one, but an architect or owner committing directly to main was never gated on that queue existing in the first place.
6. **Sprint U1 step 5's `Edit` covers attribute values on an existing element only** — not creating or retracting an element, not relationship attributes, not re-parenting. Each is a real, larger feature of its own (a type/parent picker for creation; §4.4's compact relationship sheet becoming writable; a destructive confirmation for retraction) rather than a natural extension of one attribute-value form, and none of them is what §4.2's `Edit` button itself specifies. Named as scope, not silently deferred — a later step, not this one.
7. **Only Landscape uses the canvas renderer §6.1 originally specified for all view kinds — Container and Capability map are DOM/CSS instead; Context was too, until V1; Roadmap (F5) is too, and always was.** (`src/ui/structureView/StructureView.tsx`, `src/ui/capabilityMap/CapabilityMapView.tsx`, `src/ui/roadmap/RoadmapView.tsx` — each with its own module comment making the same case; `src/ui/context/ContextView.tsx`'s own history is decision 11, below). §8.6's 60fps/2,000-node performance budget is landscape-specific: one system's own containers are never landscape-scale, and neither is a roadmap's own row count, so the simpler, accessible-by-default DOM renderer is the right call for Container, Capability map and Roadmap alike, not a second Canvas layout engine built to handle a shape the landscape's lane-based engine has no use for anyway. §6.1's table stands as the shared query/layout-preset *design*; only the rendering technology underneath it differs by kind, and only Landscape and (as of V1) Context actually need it to be Canvas.
8. **§6.2's As-is/To-be/Diff segmented control is built into every canvas, as of Sprint C1.** Sprint U2 step 4 built the `?ref=&diff=` URL convention §6.2 describes and a genuinely new two-way diff view (`VersionDiffPage.tsx`) as its own standalone page, not as a control living on the landscape/context/container canvases themselves; Sprint C1 then wired the same comparison into `BranchViewModeControl.tsx`, a segmented control shown on Landscape, Context and Container whenever the current ref is a branch, so a director can flip `As-is`/`To-be`/`Diff` in place rather than navigating to a separate page. `VersionDiffPage.tsx` and the URL convention both remain — the control is a second way to reach the same comparison, not a replacement for the page.
9. **The Cyber Security and Resilience Bill's final scope should be verified before any marketing claim references it** (Prompt 7k item 5, regulatory alignment). The Bill was still working its way through Parliament as this sprint's own item 5 was written, and the specific obligations it will place on which sectors are not yet settled law. This product's own regulatory-alignment features (NIS/CAF essential functions, IEC 62443 zone/conduit questions answered as ordinary views — `docs/ADR-000-foundations.md`'s Prompt 7k item 5 amendment) stand on the current NIS Regulations and CAF/62443 frameworks, which are already in force; nothing here is built *against* the Bill itself, and no claim that this product satisfies the Bill's own requirements should be made until its final scope is known. A fact for whoever writes product marketing or sales copy, not an engineering constraint on what gets built.
10. **Plain `<ul>`/`<li>` is the correct element for a short, static, click-through list of links — not a design-system violation needing a shared `List`/`ListItem` component** (S1 item 17, resolving `docs/AUDIT-2026-09-12.md`'s "stated rule and shipped code disagree; no doc reconciles it" against `Home.tsx`'s own organisations list and `OrgHome.tsx`'s own archived-models list). §2.0's own aside used to read "§8 forbids raw HTML lists/links" — §8 has never actually said that, and no `List`/`ListItem` component exists anywhere in `src/ui/components`; native `<ul>`/`<li>` is the pervasive, unexceptional pattern across this codebase, including in `ModelNav.tsx` itself, the very component §2.0 holds up as the "one component, everywhere" reference implementation. `ElementBrowseTable.tsx`'s own module comment already treats this as settled: a real `<table>` is the right element for tabular data "the same way `<ul>`/`<li>` already is for plain lists elsewhere in this app." §2.0's actual rule — restated above — was always about not hand-rolling a *second, competing nav* per route, never about which HTML element a plain list uses. Building a shared list primitive remains open for a future list that genuinely needs it (selection, reordering, keyboard row navigation) — not justified by these two static link lists on their own.
11. **V1's context diagram deliberately narrows scope relative to `LandscapeCanvas.tsx`: no diff highlighting, no colour-by beyond a single lifecycle tone, no comment markers, no obstacle-routed edges, and a platform *neighbour*'s own modules are never nested (only the hub's are).** None of the first four are named anywhere in the V1 prompt's own wording, and a system's own immediate neighbours are always a small, bounded set — never landscape scale, so the extra machinery those features need has no real problem to solve here yet. The neighbour-module restriction is narrower for a different reason: nesting a *neighbour* platform's own modules risks the same module rendering twice — once as a cosmetic nested sub-tile, once as its own flat neighbour tile reached by a real edge — with no clean rule for picking one; the hub is the one place "tile contains its module tiles" is unambiguous, and V1's own named scenario (SAP as the hub) needs nothing more than that. Extending either narrowing is a future item's own decision, not assumed here. **Superseded by decision 17 (V3):** the *hub's* own modules are no longer nested either — a platform-with-modules hub never reaches this diagram at all any more.

12. **V2 "landscape focus and filters" keeps three mechanisms deliberately separate, rather than folding them into one "view state" concept: filters are a layout-level concern, focus is a draw-level concern, and lane collapse/pin is a per-user preference, not a filter.** Raised because all three sound like "things that change what the canvas shows" and could plausibly have been built as one mechanism. Resolved: **filters** (`landscapeFilter.ts`) remove non-matching systems *before* `computeLandscapeLayout` runs at all (`useLandscapeDisplay.ts`), so lane emptiness/height/edge geometry all correctly reflect the reduced set, and the existing `"N systems across M lanes"` aria-label needs no special-casing to stay accurate. **Focus** (`LandscapeCanvas.tsx`'s `focusedElementId`/`focusAlpha`/`visibleEdges`) never touches layout — it's a third multiplicative alpha term composed into the same chain diff-dimming and the comments-only filter already use, so it must feel instant (no worker round trip) and never changes which lanes exist or where a tile sits. **Lane collapse/pin** (`useLandscapeLaneDisplayPreference.ts`, `user_preferences.landscape_*_lane_keys`) sits at the layout level like filters (it changes lane height/order, so it does go through the worker) but is a *preference*, not a *filter*: toggling it must never re-fetch from Supabase, which is why `useLandscape.ts`'s fetch effect and `useLandscapeDisplay.ts`'s recompute effect are two separate hooks with two separate dependency arrays, not one. A person filtering to one capability, focusing a tile, and collapsing an empty lane all change what's on screen through three independent code paths that never call into one another.
13. **Prompt pack F0 ("change intent — the why"): the change page's header line, its date field, and the Changes list's own grouping are all driven by the one `branches.intent` column, through one module — never a parallel "workspace mode" concept invented alongside it.** `src/ui/changes/branchIntent.ts` is the single source every one of these reads: `intentHeaderLine` (the change page's own `<h1>` — "Recording:"/"Proposing:"/"Correction"/"Exploring:", `correct` deliberately getting no title suffix since "provenance answers who says so, not a summary sentence"), `dateFieldLabelForIntent`/`isDateRequiredForIntent` (record's "delivered date" and propose's "target date" are the *same* `branches.target_date` column relabelled, a deliberate reuse rather than a second near-duplicate date column; `correct`/`explore` get no date field at all — omitted entirely, never shown disabled, the same convention every other optional action on this page already uses), and the Changes list's own four `CollapsibleSection`s in `INTENT_OPTIONS`' order (no tabs anywhere in this product, per decision 10's already-established substitute) — shown only when a group actually has a branch in it. The stepper (`changeStepper.ts`) distinguishes `record`/`correct`'s single-approver wording from `propose`/`explore`'s shared-review-queue wording in its own sentence text; the underlying `merge_requests` mechanism is identical for every intent (no new privilege model — `atlas.approve_merge_request` already has no self-review check, confirmed directly). Review weight itself (a later PR of the same sprint) reuses that same mechanism rather than inventing a second: `useApproveAndMerge.ts`'s "Approve & merge" button on the change page calls `approveMergeRequest` then `mergeApprovedRequest` in sequence — the same two RPCs `ReviewRequestView.tsx`'s own separate Approve/Merge buttons already call — and `useReviewQueue.ts` filters `record`/`correct` requests out of the shared `/review` list purely for display; the `merge_requests` row itself is identical either way, so nothing about the audit trail differs by intent.
14. **Prompt pack F3 ("decisions and options") PR4: a decision's own "options" are `decision_links` rows, not a second table — the same polymorphic-anchor pattern ADR-010 already established for comments, reused rather than reinvented for a second concept that happens to also need typed links.** `docs/ADR-022-decisions-schema.md` records the schema decision in full; the UI-facing consequence is that `src/ui/decisions/` (new: `useDecisions`/`useDecision`, `DecisionsView`/`DecisionView`, `DecisionLinkPicker`) has exactly one links query (`listDecisionLinksForDecision`) for everything a decision points at — a capability/system it concerns (`linked_type: 'element'`), and, once PR5 ships `atlas.choose_decision_option`, an option it's comparing (`linked_type: 'branch'`, always an `explore`-intent branch per F0) — never two parallel mechanisms for what is structurally the same fact. `decision_arguments`/`assumptions`/`evidence` ship schema-complete this PR with genuinely no writer for the first (PR5's own RPC) and no authoring UI for the other two (SPEC §11's own deferred row) — the decision page queries and renders all three anyway, so each section reads as an honest "none yet," never a hardcoded placeholder. New seventh `ModelNav` section, "Decisions" (`/decisions`, `/decisions/:decisionId`) — a decision is model-wide, never branch-scoped, the same "not ref-scoped but still carries the session's selected ref" shape `Changes`/`Review queue` already have.

15. **Prompt pack F3 PR5: "choosing" an option is one RPC call from the UI's own point of view, never a client-side sequence of writes — and the comparison table is new orchestration over old queries, never a new metric.** `useDecisionOptions.ts`'s `chooseOption` calls `chooseDecisionOption` (`atlas.choose_decision_option`) exactly once; every consequence of choosing (closing the decision, recording the one `decision_arguments` reasons row, flipping the chosen branch's `intent` to `propose`, cancelling the other options) happens inside that one `security definer` transaction, so there is no window where the UI could observe (or a race could produce) a decision that's `accepted` with the losing options still `draft`. The comparison table (`compareOptions.ts`, mounted in `DecisionView.tsx` once `concernedCapabilityIds.length > 0`) is deliberately not a new capability-map metric: it folds each option's own head commit (and main's) via `branchProjection.ts` — the same in-memory fold `useLandscape.ts`/`useElementPage.ts` already use for a branch ref — then re-runs `src/ui/capabilityMap/metrics.ts`'s existing `supportingSystemIds`/`oldestLifecycleStage`/`worstCriticality` and `healthFindings.ts`'s `findBoundaryCrossings` against each projected state; main is folded and displayed through the identical code path as every option, not a special first column. Once chosen, the option's own change page (`ChangePage.tsx`) shows the ordinary `propose`-intent header/required fields/review-queue flow (decision 13, above) with zero new code — "choosing" only ever changes `intent` and cancels siblings, it never creates a second review mechanism. A still-`draft` option's row on the decision page gets a "Choose" button (owner/architect only, `canChooseDecisionOption`); a cancelled option's row shows its `cancelled` status chip like any other cancelled branch, with no separate "why was this cancelled" affordance beyond the branch's own existing `cancel_reason` — the decision's own arguments panel is where the reasons for the *winning* choice live, not a per-loser explanation.

16. **Prompt pack F3 PR6, the sprint's last: "Start a decision" hands the Decisions list a pre-filled form over an ordinary URL, never router state — and both new entry points share one small `StartDecisionLink` rather than each building its own link.** `src/ui/decisions/decisionPrefill.ts`'s `decisionPrefillToSearchParams`/`parseDecisionPrefillFromSearchParams` carry `title`/`statement`/`sourceFindingKey`/the one linked element as plain `?startTitle=&startStatement=&startFindingKey=&startElementId=&startElementName=` params — a real, bookmarkable/shareable link, the same reasoning `landscapeFilterParams.ts`/`zoomParams.ts` already establish for this app's other prefill-shaped links, not a same-click-only router-state handoff. `DecisionsView.tsx` reads it via lazy `useState` initializers only — never an effect that could stomp on a field someone's already started editing — and the prefilled link is added to the picker's own `selected` list exactly like a manually-picked one, removable the same way. `HealthFinding.tsx` gained a genuinely new per-row action slot (`itemAction`) for this — the first thing a finding has ever offered per-item rather than per-group — but only `ArchitectHome.tsx`'s `critical-support-end` check actually passes one; every other finding is unaffected. `DirectorHome.tsx`'s weak-capability tile needed a small structural change to host the same action: since the whole tile is already a stretched-link `<a>` (`CapabilityTile`'s own convention), "Start a decision" renders as a sibling *after* that link inside a new wrapping `<div>`, never nested inside it (an `<a>` cannot legally contain another `<a>`) — deliberately not extended to the capability map's own L2/L3 tiles (at the time, the shared `CapabilityTile.tsx`, which had no `role` prop at all — since deleted; the capability map density redesign replaced it with `CapabilityMapView.tsx`'s own `CapabilityRow`, which still carries no such per-item action today); see `docs/ADR-022-decisions-schema.md`'s "Closed by PR6" paragraph for that scope call recorded in full.

"Why is this here" (`ElementPage.tsx`'s "Decisions" section, `src/ui/components/ElementDecisionsSection/`) queries `decision_links` for the element itself plus — only for a capability — its own capability ancestors (`useElementPage.ts` already computes `parent`/a capability's `grandparent` for `capabilityLevel`; this reuses that same pair rather than a second lookup), capped at the two extra ids SPEC's own L1/L2/L3 nesting ceiling allows, never a list that scales with model size (`assertInFilterSize` doesn't apply here for exactly that reason). Decisions are read live, model-wide, regardless of the page's own selected ref — same reasoning `useDecision.ts` already established.

"Export as ADR markdown" (`exportDecisionAsAdr.ts`) is copied to the clipboard, never offered as a file download — `ElementHeader.tsx`'s own "Copy element ID" is the only clipboard precedent anywhere in this app, and nothing here has ever built a download mechanism to extend instead. Every section of the exported markdown renders only what the decision actually has (CLAUDE.md rule 7): "Options considered" is omitted entirely for a decision with no options linked yet, and "Decision" reads "Not yet decided" rather than inventing a reasons paragraph before one exists.

17. **V3 ("container context pages, and platform context simplified to structure-only"): a container gets a real Context page of its own, and a platform-with-modules hub is split off the ordinary Context diagram entirely, onto its own structure-only page — never both a module grid and a set of neighbours on the same diagram again.** Raised because "component"'s earlier removal (S1 item 18) left a container structurally terminal — it had a Structure page listing its own containers, in reverse, but nothing scoped to itself the way a system's Context page always was — and because V1's own "platform tile contains its module tiles, neighbours wrapped around it" design (decision 11, above) only postponed the crowding problem V1's own scope-narrowing paragraph already worried about: a platform with several modules and several neighbours each attached to different modules eventually needs real edge-routing and label-collision engineering at platform scale, not just at a single hub's scale. Resolved by removing the shared diagram's third dimension (module) rather than engineering around it: `useElementContext.ts` now branches before building anything — `isPlatform(hub) && modules.length > 0` renders `PlatformStructureView.tsx` (the platform tile, its own module tiles with name/capability chip/lifecycle tone, no neighbours, no edges, no labels; a genuine direct edge on the platform itself lists as plain text via `computePlatformConnections`, never a canvas node) — anything else (a plain system, a container, or a platform with zero modules) keeps the ordinary `ContextView.tsx`/`ContextDiagramCanvas.tsx` diagram, now provably simpler: `contextDiagramLayout.ts` lost every module/column-alignment concept it used to carry (`ModuleTile`, a widened hub tile, `anchorFor`'s `isPlatformFallback`, `layoutNeighbourBand`'s column-stacking), because every hub this diagram lays out now has a bounded set of its own direct neighbours and nothing else — decision 11's own neighbour-module restriction is superseded outright, not narrowed further, since there is no module nesting left to restrict. A container's own breadcrumb segment (`elementBreadcrumbSegments.ts`) now points at its own Context page rather than the old `/container/:parentId` structure list, and every "a container has no Context view of its own" assumption scattered across the landscape/element-page/breadcrumb code (`ElementPage.tsx`'s `contextHref`, `LandscapePage.tsx`'s `nodeHref`, `LandscapeMobileList.tsx`'s `hasNoContextView`) narrows to actor-only, the one element type that still has no Context page at all.

18. **F9 ("navigation and findability"), approved by the product owner on 2026-10-01: the nav is four groups — Model, Analyse, Work, Record — with Elements and a Reports hub added, the review queue moved into Changes as a tab with a count badge, a five-item mobile bottom bar with a grouped "More" sheet, and one search dialog on `Ctrl+K`/`⌘K`.** Raised by the 2026-10-01 product review (`docs/PLAN-2026-10-recommendations.md`): the nav had grown to eleven items, the bottom bar's icon-only targets were about 35px wide at 390px (under the 44px minimum), the Elements browse table and three report pages had no nav entry, and search existed only on Home. The review queue moves rather than disappears because its items are always about changes (a merge request is a change asking to merge; a capture draft is a change of a different kind), and the architect door's own queue column (§3.2) is unaffected. Projects (F10, `docs/ADR-024-projects.md`) joins Work when it ships, not before. **Amended (2026-11-17):** a fifth group, **Direction**, sits between Analyse and Work and holds Goals and Principles (ADR-035); Principles left Work. Work keeps Projects, Changes, Decisions and Import.
