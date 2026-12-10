// Generated from schema/room/choices.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * The visitor's choices: the GET /state reply, and the "state" field of the state message sent on connect. One option value per item chosen so far; an item never chosen (or undone back to never chosen) is absent and shows its first catalogue option.
 */
export interface Choices {
  tap?: string;
  commode?: string;
  washbasin?: string;
  showerhead?: string;
  walltile?: string;
  lighting?: string;
  tapfinish?: string;
  showerheadfinish?: string;
  commodefinish?: string;
  commodelidfinish?: string;
  washbasinfinish?: string;
  screenfinish?: string;
}
