# schema/: the message contract

JSON Schemas (draft 2020-12) for every message and reply the control server, the phone and TV pages and
Unreal exchange, plus the content files the server checks (`catalogue.json`, `mockups.json`). The prose description is
[`docs/architecture/command-protocol.md`](../docs/architecture/command-protocol.md); the two must agree.

- **One file per message, one folder per feature** of the control server (`catalogue/`, `health/`, `room/`, `view/`,
  `layout/`, `voice/`, `headtrack/`, `fixtures/`, `tile/`, `floorplan/`, `snapshot/`). Shared shapes go in `common/`.
- **`$id` is the file's path from this folder** (`catalogue/catalogue.schema.json`); a `$ref` to another file
  is relative to the referring file, as Ajv resolves it against `$id`: `snapshot/state.schema.json` uses
  `../room/choices.schema.json` and `../layout/moves.schema.json#/$defs/move`.
- **`title` names the generated type** (`Catalogue`, `ErrorBody`).
- The server loads every `*.schema.json` here at start-up with Ajv (`control-server/src/core/validate.ts`);
  the client package ships this folder next to the server.
- **TypeScript types are generated**, never hand-written: after changing a schema, run
  `npm run schema:types` in `control-server/` (writes `control-server/src/generated/`). `npm test` fails if
  they are out of date.
- Messages change only in backwards-compatible ways (rules §4.2): add optional fields or a version; don't
  change a shape the pages or Unreal read.
