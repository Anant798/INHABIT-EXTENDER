// Generated from schema/room/set.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * Both ways. From a client: choose an option for an item. From the server, to every client: the item now shows this option (after a set, a pairing change, an undo or end-session). The value must be one of the item's options in catalogue.json; that is content, so it is checked in code. Extra fields from a client are ignored.
 */
export interface SetMessage {
  type: "set";
  /**
   * The item: one of the catalogue's items (schema/catalogue/catalogue.schema.json).
   */
  category:
    | "tap"
    | "commode"
    | "washbasin"
    | "showerhead"
    | "walltile"
    | "lighting"
    | "tapfinish"
    | "showerheadfinish"
    | "commodefinish"
    | "commodelidfinish"
    | "washbasinfinish"
    | "screenfinish";
  /**
   * The option's value in catalogue.json: a model letter (A-E), a look or a finish name.
   */
  value: string;
}
