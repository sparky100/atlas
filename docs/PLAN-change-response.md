# Draft a response from a change brief

Status: draft, 2026-12-07. Not approved. P0 is a spike with no build; if its output fails an architect's review, update this plan with the reason and date rather than deleting it.

A forced change arrives (a regulator, a programme, a market reform). A person pastes the brief into a project and Atlas proposes a response: a scoped project, a set of proposed decisions, and candidate options whose delta is written down. Nothing reaches the live model.

This is the project-and-decisions counterpart to **Draft with AI** (`docs/PLAN-ai-change-drafting.md`), which drafts element edits into a change. The two share a brief, a model read and an AI switch; they differ in output. This plan does not replace that one, and the first version must not build a second brief-upload stack.

## What it is not

- No new element type, no requirements type, no separate capability map, no programme or wave object.
- No state-at-date, phasing, scheduling, effort or cost figures.
- No automatic merges of capabilities and no automatic retirement.
- No write tools on the MCP. It stays read-only (ADR-029).

## Classification rules

Four rules decide what an obligation becomes. They are the difference between reading a programme as a service catalogue and reading it as an impact.

1. **External roles and services are dependencies, not capabilities.** If someone else is the only party who could do it — a distribution business's registration service, a market-wide data service, the DIP — it is an external system or actor. Our side is the interface. It is never proposed as a new capability.
2. **A new name for an existing ability is a change, not a new capability.** Meter reading and data retrieval under new service names are the same abilities; the capability is reworded, the interface and system change. The system is a separate question: "adapted" describes the function, not the software, so extending the incumbent and buying a product are both legitimate, and that is where the decision sits.
3. **Absent from the model is a gap, not a new capability.** A capability the organisation never had is a model gap to surface, not something the change creates.
4. **A choice exists only where the estate leaves one.** Where there is a single viable path, it is delivery; where there is none, it is a gap; a decision is for a real trade-off.

Only a genuinely new ability — one the organisation must now do that it has never done — survives all four. That should be rare, and it needs the strongest evidence.

## The flow

1. **Start a project** (or open one) and paste a brief or drop a file.
2. **Questions.** Up to eight, each saying why it is asked, with a suggested answer; "don't know" records an assumption. Deterministic checks first, AI phrasing second.
3. **Capability reconciliation.** Each proposed capability is accepted as new, mapped to a change in an existing capability, or dismissed as already covered. No orphan proposals: every one ends with a disposition and a reason.
4. **Decision set.** Scope is capability-first, then regrouped system-first. Where the estate leaves a real choice, a decision with alternative delta bundles; where there is one path, a delivery change. Each names the obligation in the brief that drove it.
5. **Apply.** A proposed project, proposed decisions owned by the project's architect, and candidate options carrying a written delta. No change branches and no model edits.

## Existing parts it must reuse

- The Start a project / Propose a project form, including its "Suggested capabilities" word match, extended into the reconciliation review rather than duplicated.
- Decision and option records, their states, the estate panel, criteria, and "What each option changes".
- Project declared scope against what changes touch; the project's today-versus-proposed view.
- Capture's upload, progress, review and retry patterns, and the organisation AI switch and drafted-by mark.
- Permissions as they are: a contributor proposes a project and names its architect; an owner or architect accepts.

## Decisions already taken

- One project per force. Its decision log is the set; its declared scope is the coverage check.
- Dates live on the project, the decision and the change. A wave is a title and a date, not a record.
- External systems are context: recorded, never capability-linked, never counted as support. What we own, including interface modules, is linked.
- Goals stay strategic and belong to one model; the driver is `why_now`. Wording fixed separately (ADR-035 amendment, 2026-12-07).
- The decision owner defaults to the project's architect, visibly.
- Delivery changes are held as proposals: an option's delta is written into the option until someone works it.

## New artefacts

- **Brief contract** (internal JSON, versioned): title, sources, dates, obligations with their quoted sentence, constraints, assumptions, questions and answers, original text. Validated when loaded. It is how a decision can cite "obligation 7, which quotes the brief", and how a later re-run can tell what changed.
- **Response draft**: the review state between reading the brief and applying. See open call 1.

## Relationship to Draft with AI

`PLAN-ai-change-drafting.md` already takes a brief, reads the model and produces Capture candidates applied to a Propose draft change (systems, integrations, capability support; no removals). This plan deliberately does not reuse its candidate schema, because a decision is intent, not a fact.

Two boundaries:

- The brief intake, provider, feature gating and review habits should be one implementation, not two.
- When an option is chosen, its delta should be handed to the existing Draft with AI / Capture path to become a change, rather than a second change generator being written.

## Open calls

1. **Where the response draft lives.** No schema means client state for one sitting, with download and upload of the draft JSON. A persisted draft table is the alternative and needs an ADR. Recommendation: in-session first; a real user leaving mid-review is the evidence for the table.
2. **New capability sequencing.** A decision can only scope a capability that exists, so accepting a new one means adding it in a change before or with the decisions. Recommendation: one confirmed add, visible, never silent.
3. **Grouping and caps.** Cluster by shared supporting systems, then by capability parent; cap the proposed decisions at about eight. Reviewers merge and split.
4. **Thin model.** Missing fit, owner or link is a finding, not an invented fact. Generate a decision only where there is no viable support at all.
5. **Existing open work.** Skip and list under "already open", or fold into an existing decision about the same capability; never propose a duplicate.
6. **Relationship to Draft with AI.** Decide whether Start a project and Changes show two brief entry points, or one that asks where the result should go. Recommendation: one intake, two outcomes, chosen before the brief is read.

## The P0 fixture

The Meridian demo already contains the reform: capability 14.4 is named after the programme, a reconciliation hub is planned, and descriptions anticipate it. A run against it can only recognise a label, so "no new capabilities" is guaranteed rather than discovered.

P0 therefore uses `docs/demo/pre-change-supplier.import.json`: smart metering plus the four legacy settlement agents (NHHDC, NHHDA, HHDC, HHDA), two capabilities that already exist in `retail_energy`, and no reform wording anywhere. The brief's obligations are paraphrased without the programme's name, so a correct match is reading meaning rather than the word.

Two runs, one brief:

- **Pre-change fixture** — does it find the settlement change without a label to lean on, and does it refuse to invent capabilities for migration and onboarding?
- **Meridian** — does it still find the three real choices, and treat 14.4 as a change rather than a discovery?

The difference between the runs is the signal. A name-based match is the known false positive this fixture exists to expose.

## Phases

| Phase | What | Proves |
|---|---|---|
| **P0 — spike, no code** | Run steps 1–4 by hand or through the MCP on the pre-change fixture and on Meridian, with three or four TOM sections. An architect reviews the result cold. | Whether the output is smart or merely tidy, and whether it reads meaning rather than labels |
| **P1 — analysis and review** | Brief intake, questions, deterministic impact pass, capability reconciliation, decision review. Nothing written. | The review is usable and the scope is trusted |
| **P2 — apply** | Create the project, decisions and options through existing calls, with AI marks, permissions and the cost exclusion. | The journey works from Home, with realistic data |
| **P3 — on evidence** | Persisted drafts, re-runs, decision dependencies, MCP brief shaping. | Only what P0–P2 showed was missing |

## Acceptance

- **P0:** an architect keeps most proposed decisions and edits wording rather than scope; otherwise the classification rules are wrong, not the model. The pass must reach the settlement change from a model with no reform wording in it.
- **P1:** every capability in the set is accounted for; every decision cites an obligation; a gap is shown as a gap.
- **P2:** a person can go from a brief to a proposed project and decisions without editing the live model.
- **Later:** once delivered, at least one decision records "did we get the outcome?".

## Risks

- Plausible, fluent output that is subtly wrong. The spike exists to catch this before code.
- Model gaps read as certainty; the pass must say "not rated" and "no owner" rather than fill them.
- Decision fatigue from over-generating; bias to under-generate and let an architect promote.
- AI cost and data leaving the model; deterministic scope first, wording second, cost never sent.
- Scope creep into target-state design, phasing and scheduling, which the model cannot support honestly.

## Whether to proceed

P0 decides. If the architect's review says the decisions are not ones they would have taken, stop here and record why in this file. If it says the set is right and only the wording is off, build P1.
