// Generated from schema/catalogue/lighting.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * The lighting schedule: tablet/assets/lighting.json, written by the level build (unreal/Scripts/inhabit_level/light_values.py, lighting_schedule) and served as a static asset. The phone shows it under the lighting chips. Per mood, the colour every light is set to and, for every kind of light, how many, lumens each and in all. Design values, not a real fixture schedule (note says how they are worked out).
 */
export interface LightingSchedule {
  /**
   * How the values are worked out, shown under the table.
   */
  note: string;
  /**
   * One entry per lighting option of the catalogue, by its value (Warm, Daylight, Evening, Night).
   */
  moods: {
    [k: string]: LightingMood;
  };
}
export interface LightingMood {
  /**
   * The lights' colour in this mood, sRGB hex.
   */
  hex: string;
  /**
   * Every light in all, lumens.
   */
  lumens: number;
  /**
   * About how bright the room is, lux (lumens x utilisation / floor area).
   */
  lux: number;
  /**
   * @minItems 1
   */
  lights: [LightingRow, ...LightingRow[]];
}
/**
 * One kind of light. A light dimmed to 0 lm in this mood is off but still listed.
 */
export interface LightingRow {
  /**
   * What it is, e.g. "Downlights".
   */
  light: string;
  qty: number;
  lumens_each: number;
  lumens_total: number;
}
