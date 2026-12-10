// The lighting card's table: every kind of light in the mood that's in the room, how many, lumens each and in all, and
// the light's colour. Nothing until the schedule has arrived.
import type { LightingSchedule } from "../../core/messages";
import { lumens, moodSummary, scheduleNote } from "./lighting";

export function LightingTable({ schedule, mood }: { schedule: LightingSchedule; mood: string }) {
  const d = schedule.moods[mood];
  const summary = moodSummary(mood, schedule);
  if (!d || summary === null) return null;
  return (
    <div className="sched">
      <div className="head">
        <span className="swatch" style={{ background: d.hex }} />
        <code>{d.hex}</code>
        <span>{summary}</span>
      </div>
      <table>
        <thead>
          <tr>
            <th>Light</th>
            <th className="n">Qty</th>
            <th className="n">lm each</th>
            <th className="n">lm total</th>
            <th>Colour</th>
          </tr>
        </thead>
        <tbody>
          {d.lights.map((r) => (
            <tr key={r.light}>
              <td>{r.light}</td>
              <td className="n">{r.qty}</td>
              <td className="n">{lumens(r.lumens_each)}</td>
              <td className="n">{lumens(r.lumens_total)}</td>
              <td>{d.hex}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="foot">{scheduleNote(schedule)}</p>
    </div>
  );
}
