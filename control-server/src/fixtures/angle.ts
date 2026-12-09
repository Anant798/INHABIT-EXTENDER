// The shower head's angle, the pure rule: tilt (pitch, up +) and swivel (yaw, about the vertical), in degrees from
// how the head was placed. Either may come alone (one slider moved).

// How far the head turns either way, as the build checked live had it. The baked floor splash turns with the spray, so
// near this limit it floats or sinks a little.
export const ANGLE_LIMIT = 30;

export type HeadAngle = { pitch: number; yaw: number };

export const STRAIGHT: HeadAngle = { pitch: 0, yaw: 0 };

const kept = (v: number) => Math.round(Math.max(-ANGLE_LIMIT, Math.min(ANGLE_LIMIT, v)) * 10) / 10;

/** The head's angle after an angle message: each angle kept to +-ANGLE_LIMIT and rounded to 0.1 degree; an angle not
 *  given stays as it was. */
export function aim(current: HeadAngle, to: { pitch?: number; yaw?: number }): HeadAngle {
  return {
    pitch: to.pitch === undefined ? current.pitch : kept(to.pitch),
    yaw: to.yaw === undefined ? current.yaw : kept(to.yaw),
  };
}
