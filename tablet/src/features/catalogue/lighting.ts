// Pure rules for the lighting card: each mood's exact colour and brightness under its chip, and the table of every
// light in the mood that's in the room (tablet/assets/lighting.json, written by the level build from the room's own
// light values; design values, not a real fixture schedule).
import type { CatalogueOption, LightingSchedule } from "../../core/messages";

/** 4,535: lumens as the table shows them. */
export function lumens(n: number): string {
  return n.toLocaleString("en-US");
}

/** The line under a mood's chip: "#FFE5C5 · 305 lx" once the schedule is in, its colour alone before, or nothing. */
export function moodLine(o: CatalogueOption, schedule: LightingSchedule | null): string {
  const mood = schedule?.moods[o.value];
  return mood ? `${mood.hex} · ${mood.lux} lx` : (o.hex ?? "");
}

/** The table's heading: "Warm: 4,535 lm in all, about 305 lux across the room". */
export function moodSummary(mood: string, schedule: LightingSchedule): string | null {
  const d = schedule.moods[mood];
  return d ? `${mood}: ${lumens(d.lumens)} lm in all, about ${d.lux} lux across the room` : null;
}

/** The note under the table: how the values are worked out. */
export function scheduleNote(schedule: LightingSchedule): string {
  return `${schedule.note} A downlight dimmed to 0 lm is off.`;
}
