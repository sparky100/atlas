# Demo organisations

Two fictional organisations for demonstrating dashboards, Ask Atlas and the MCP server. They are ordinary import files for Atlas's own capture importer — no seed code, no migration, nothing reachable from a production code path. Every entry carries `quote` and `confidence`, so every fact has provenance.

| File | Organisation | Capability map |
| --- | --- | --- |
| `northbridge-dno.import.json` | Northbridge Power Distribution (a UK electricity DNO) | `electricity_network` v4 |
| `meridian-retail.import.json` | Meridian Energy Supply (a UK retail energy supplier) | `retail_energy` v1 (new, draft) |

Both are fictional. Vendor names are real products used for realism; the architectures, owners and gaps are invented.

## What each model contains

- **Northbridge:** SAP S/4HANA (finance, procurement, plant maintenance, project system, HCM, IS-U billing), Salesforce (service, experience, field service, flow, PSR), Esri ArcGIS, Autodesk (BIM), the DUoS billing, MPRS, UoS charging and DTN regulatory systems, an MDM plus DCC integration, ADMS/SCADA/DERMS, MuleSoft Anypoint with eight interfaces, and external interfaces to MHHS, DCC, DTN, ECOES, Ofgem and NESO.
- **Meridian:** Salesforce, Kraken billing (replacing Junifer), Itron MDM, DCC adapter, ETRM, settlement (BSC today, MHHS planned), switching gateway, MuleSoft Anypoint with eight interfaces, and external interfaces to MHHS, DCC, DTN, ECOES, Elexon, Ofgem, Xoserve, DNO portals and comparison sites.
- **Deliberate gaps** so health findings and Ask Atlas have something to say: a system with no business or technical owner, a critical system that is retiring with no replacement, retiring systems whose replacements are not yet live, and planned systems with no flows yet.

## Loading

1. A platform admin loads the retail map (it is new and `draft`): `pnpm content:load-capability-maps` (needs the service role), then publishes it as for any map (`pnpm content:publish-capability-map`).
2. In the app, create an organisation and model per file, choosing the matching capability map.
3. Run a capture on the model with the file as input (Capture → JSON). Review the queue, then apply.

The importer is idempotent by name: re-importing updates rather than duplicates.

The tests in `src/capture/demoImports.test.ts` check each file parses cleanly and names only capabilities that exist in its map.

## Pre-change supplier fixture

`pre-change-supplier.import.json` is not a demo organisation. It is the baseline for the change-response P0 test: a supplier that has smart metering and the four legacy settlement agents, and nothing named after the reform. The point is that an analysis run against it cannot match on a label — it has to derive the change.

1. Create a model with **no starter map** (start empty).
2. Add the two capabilities, copying the exact names and definitions from `content/capability-maps/retail_energy/1.json`:
   - **Smart Meter Communications (DCC)** — "Using the national smart meter communications network to read and control meters."
   - **Wholesale Settlement (BSC)** — "Settling the energy used each day with industry under the balancing and settlement code."
3. Import this file (Capture → JSON), review, and apply.

The result is five systems (DCC Adapter, NHHDC, NHHDA, HHDC, HHDA), four flows, two capabilities, and no reference to the reform anywhere in the model. `src/capture/preChangeFixture.test.ts` keeps it that way, and keeps every capability name one that already exists in the retail map.

## Roadmap dates

Both files carry `introduced`, `planned_end` and `support_ends_at` (ISO `YYYY-MM-DD`) on top-level systems, so the Roadmap has bars to show: active systems have an introduced year, retiring systems end in 2027–2028 (some lose vendor support earlier), planned systems start in 2027–2028 and retired systems ended in 2025. Dates are illustrative. To add them to an org you already loaded, import the file again into the same model: matched systems are updated by name and the dates are the only changes. `support_ends_at` is for systems only; a module row that sets it is rejected.

## Network planning, connections and OT (Northbridge)

Northbridge also carries network planning and design tools (PowerFactory, scenario forecasting, investment planning), customer connections tools (quotation engine, public capacity map, generation connections register) and an OT layer (protection settings, substation automation, operational telecoms, historian, OT security monitoring). Re-import the file into the same model to add them; existing systems are matched by name and left as they are apart from their dates.

## AI agents and AI use

Both files show the AI features (importer fields `ai_autonomy` and `ai_use`, an owner-approved importer exception). Northbridge has three agents (Fault Triage Assistant: suggests only; Outage Comms Agent: acts with approval; Vegetation Cut Scheduler: acts alone), Meridian two (Customer Chat Agent: acts with approval; Collections Nudge Agent: acts alone), each linked to the systems it uses with ordinary relationships. Each demo also marks existing systems with Uses AI (forecasting and pricing engines, Salesforce, condition monitoring). The two agents that act alone have no technical owner on purpose, so Where to focus has something to flag. Re-import into the same model to add them.

Both files also carry a `fit` rating (excellent, good, adequate or poor) on each system or module that names a capability: how well it serves that capability, put on the capability link. This is an owner-approved importer exception (Simon, 2026-11-16), JSON format only; the spreadsheet import does not read it. It lets the Portfolio quadrant and cost grid show a spread in the demo. A couple of costly, poor-fit systems and a poor-fit one marked Invest are there on purpose. Re-import into the same model to add the ratings, after redeploying the capture-run function.
