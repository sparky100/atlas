# AI change drafting

Start in Changes or from a system. An organisation that enables its AI assistant can give Atlas a short brief about a future change. Atlas uses the current main model as context and produces Capture candidates for the user to review. This is the separately approved follow-on in ADR-028.

1. Add a change brief as a distinct Capture input. Reuse the upload, progress, retry and review workflow. Require contributor access and the organisation AI setting before generation.
2. Pass bounded model context alongside the brief. Generate candidates for explicit system additions or updates and additions of integrations or capability support. Ground each proposal in a quoted passage. Keep uncertain matches visible in the existing review, and leave unspecified dates, owners, removals and wider transitions for the author to resolve. New systems default to Planned. Relationship endpoints must match a single model element or new system in the brief.
3. Apply selected edits only to a Propose draft. Show the normal Change page for impact, conflicts and submission. Enforce the target intent in the database so alternate clients cannot apply a brief to a Record or Correct branch, or change the target intent after promotion.
4. Verify a new integration, phased CRM replacement and an explicit capability support addition. Check provenance, unresolved endpoints, feature gating and the Propose-only boundary.

The first version uses the Capture provider and matching stack. Decision options and drafting from an Ask Atlas conversation can follow once this workflow has been exercised.

## Starting-point pills

The Changes page offers common changes as pills (`src/ui/changes/changeBriefTemplates.ts`). Each fills a short brief whose blanks are picked from the model, so the drafting step is not guessing names. Each pill is written to be a complete change, using only edits the drafting prompt can produce:

- **Standard changes are not AI pills.** Add a new system, retire a system (replaced by an existing system, a new one or nothing) and change details are guided forms that open the existing screens on a new change (`GuidedChange.tsx`). The drafting prompt still understands `replaces` for "Describe your own" briefs.
- **Add an integration:** a `flows_to` link between two named systems.
- **Add a system to a capability:** an "Also" supports link. There is deliberately no "move a capability" pill, because moving means the old support stops, and drafting does not make removals.

`replaces` is accepted only from a change brief (`CHANGE_BRIEF_SCHEMA`); document extraction is unchanged. `pnpm ai:eval` has not been run against these prompt changes.

## Atlas MCP

Atlas MCP currently exposes read-only model tools. An MCP client can use them to research a brief, then hand the brief to Atlas's Draft with AI form. The existing Changes tools can list a promoted draft Change and report its impact. Capture drafts themselves stay in Atlas's review UI.

If Atlas later adds an MCP tool for submitting a brief, it should call the same Capture workflow with the caller's access and the organisation's AI setting. Return a review link and status. The user accepts edits in Atlas and applies them to a Propose draft through the same review workflow.

## 2026-12-11: option briefs written as instructions

"Draft the edits with AI" on a decision option's change (#866) built its brief from the option's own text. The drafting prompt returns only explicitly requested edits, so live runs finished with 0 candidates and an empty change. The brief is now written as instructions in the model's names per approach (Configure: "X supports Y"; Use: "Product supports Y"; Buy and Build: "Add a new system called N", supports, replaces when exactly one system is concerned), with the option text as background. Buy, Use and Build ask for the name first; Keep and No change show no button; the review says plainly when nothing could be drafted. Not covered: a Build on an existing platform (a module) is added by hand. Real-AI check per approach still to do (mocked runs prove wiring only).
