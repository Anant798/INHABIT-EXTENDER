// Generated from schema/catalogue/mockups.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * The ready-made designs: the GET /mockups reply, from control-server/src/catalogue/mockups.json (checked at start-up against the catalogue). The phone shows them as the Mockups card, buttons Mockup 1 to 4 in this order; a tap sends one set message per item, in the order of its choices. The renders of each design are in docs/mockups/.
 *
 * @minItems 1
 */
export type Mockups = [Mockup, ...Mockup[]];

export interface Mockup {
  /**
   * The design's name (Calacatta Ivory).
   */
  name: string;
  choices: Choices;
}
/**
 * The option value of each item the design sets, in the order they are sent. Items it leaves out stay as they are.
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
