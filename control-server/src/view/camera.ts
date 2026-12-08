// Look-around, the pure rule: the camera turns all the way round and tilts within limits, in degrees from its
// placed view (Unreal starts 12 degrees down). Either angle may come alone (one slider moved).

// How far the view tilts (up +): 75 down .. 100 up, so straight up is in reach; Unreal stops it just short of
// straight up or down.
export const PITCH_MIN = -75;
export const PITCH_MAX = 100;

export type CameraAngles = { yaw: number; pitch: number };

const r1 = (v: number) => Math.round(v * 10) / 10;

/** Where the camera points after a look message: yaw wrapped into -180..180 (181 is -179), pitch kept to its
 *  limits, both rounded to 0.1 degree; an angle not given stays as it was. */
export function look(current: CameraAngles, to: { yaw?: number; pitch?: number }): CameraAngles {
  return {
    yaw: to.yaw === undefined ? current.yaw : r1(((((to.yaw + 180) % 360) + 360) % 360) - 180),
    pitch: to.pitch === undefined ? current.pitch : r1(Math.max(PITCH_MIN, Math.min(PITCH_MAX, to.pitch))),
  };
}
