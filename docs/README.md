# Docs

Start here. Which document answers which question, and where new documents go.

## For the team: getting started

1. Read [`../README.md`](../README.md): what the prototype does, how to set up a PC and run the demo.
2. Read [`architecture/overview.md`](architecture/overview.md): how the pieces fit, the target
   architecture, what's planned.
3. Before changing code, read [`rules/engineering-rules.md`](rules/engineering-rules.md) and
   [`../CLAUDE.md`](../CLAUDE.md) (its hard rules apply to people too).
4. Check [`plans/`](plans/) for work in progress before starting something new.

The full team brief (scope, specs, timeline, owners, acceptance checklist) lives in the project's shared
doc: https://claude.ai/artifact/L2ERUewwvti8AzPpzXzVbL. A PDF/Word copy is in this folder
(`inhabit-team-brief.pdf`, `.docx`).

## Index

| Folder / file | What it is | Kind |
|---|---|---|
| `architecture/overview.md` | How Inhabit works today, the target, planned and future scope | Living: updated with every architecture change |
| `architecture/command-protocol.md` | Every message between the phone, TV, Unreal and the control server | Living: the contract |
| `../schema/` (repo root) | The same contract as JSON Schema, checked by the server; conventions in `schema/README.md` | Living: the contract |
| `architecture/deployment-proposal.md` | How Inhabit could run at many client sites (edge + control plane, security, roadmap) | Proposal: direction only, not being built |
| `architecture/BUILD_FOR_SCALE.md` | What Inhabit needs to run many rooms for many clients: whole-system tests, packaged rooms, access control, fleet management, content packs, CI (later); each with its status | Living: update when an item starts or is done |
| `../e2e/README.md` | How to run and write the whole-system tests (Playwright) | Living |
| `rules/engineering-rules.md` | How code is written and changed here, plus known gaps | Living |
| `plans/` | Dated work plans: progress, decisions, handoff | Status |
| `reference/teammate-2026-12/` | The teammate's December code (kitchen, floor tiles), to rebuild from; removed when that plan ends | Reference, temporary |
| `how-inhabit-works.html`, `.pdf` | A 3-page overview of the parts, the languages and each feature, for people outside the code | Reference: update when the structure or a feature changes |
| `mockups/` | Four design mockups (Calacatta Ivory, Noir & Gold, Emerald Retreat, Grey Spa): `presets.json` holds each design's choices (the phone's Mockups card serves them from `control-server/src/catalogue/mockups.json`), with a commode, shower and vanity render for each and an overview image | Reference material |
| `costing-brief.md`, `*.html`, `*.jpg`, `*.png`, `*.pdf`, `moods/`, `variants/`, `sample-plans/` | Client sheets, costing, mood and variant images, sample floor plans | Reference material |

## Where new documents go

- How something works or should work → `architecture/` (and link it from `overview.md`).
- A rule for writing code → a section in `rules/engineering-rules.md`, not a new file.
- A piece of work with steps and progress → `plans/YYYY-MM-<topic>.md`.
- Hard rules every chat must see → `../CLAUDE.md`, kept short.
