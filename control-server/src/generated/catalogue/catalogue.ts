// Generated from schema/catalogue/catalogue.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * An item's options, in the order the phone shows them; the first is the scene's default.
 *
 * @minItems 1
 */
export type CatalogueOptions = [CatalogueOption, ...CatalogueOption[]];
/**
 * An item's options, in the order the phone shows them; the first is the scene's default.
 *
 * @minItems 1
 */
export type CatalogueOptions1 = [CatalogueOption, ...CatalogueOption[]];

/**
 * The product catalogue: control-server/src/catalogue/catalogue.json, served as is by GET /catalogue. Every item the visitor can change, with its options; the first option of each item is what the scene starts with. Option values must also be unique within an item (checked in code: JSON Schema can't say it).
 */
export interface Catalogue {
  tap: CatalogueOptions;
  commode: CatalogueOptions;
  washbasin: CatalogueOptions;
  showerhead: CatalogueOptions;
  walltile: CatalogueOptions;
  lighting: CatalogueOptions;
  tapfinish: CatalogueOptions;
  showerheadfinish: CatalogueOptions;
  commodefinish: CatalogueOptions;
  commodelidfinish: CatalogueOptions1;
  washbasinfinish: CatalogueOptions;
  screenfinish: CatalogueOptions;
}
/**
 * One option of an item: a product model (tap, commode, washbasin, showerhead), a look (walltile, lighting) or a finish (the *finish items). Extra fields are allowed, so content can grow ahead of the pages.
 */
export interface CatalogueOption {
  /**
   * What set commands carry, e.g. "B" or "Chrome".
   */
  value: string;
  /**
   * Full name, spoken by the voice and shown on the phone.
   */
  name: string;
  /**
   * Short label for the phone.
   */
  label?: string;
  brand?: string;
  collection?: string;
  /**
   * The maker's model number.
   */
  model?: string;
  /**
   * How it is mounted (e.g. deck or wall).
   */
  mount?: string;
  /**
   * Thumbnail file under /assets/.
   */
  image?: string;
  /**
   * The maker's finish code.
   */
  code?: string;
  /**
   * CSS colour or gradient shown on the phone.
   */
  swatch?: string;
  /**
   * Lighting moods: the exact colour the room's lights are set to, as sRGB hex (#FFE5C5). The same as that mood's hex in tablet/assets/lighting.json.
   */
  hex?: string;
  [k: string]: unknown;
}
