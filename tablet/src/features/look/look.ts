// Pure rules for looking around: turning wraps all the way round, tilting stops where the server stops it, and
// how far a drag or a key turns.

export interface Look {
  yaw: number;
  pitch: number;
}

/** As the server keeps it (schema/view/camera.schema.json): straight up is in reach. */
export const PITCH_MIN = -75;
export const PITCH_MAX = 100;

export function turned(view: Look, dYaw: number, dPitch: number): Look {
  return {
    yaw: ((((view.yaw + dYaw + 180) % 360) + 360) % 360) - 180,
    pitch: Math.max(PITCH_MIN, Math.min(PITCH_MAX, view.pitch + dPitch)),
  };
}

/** Drag right to look right, drag up to look up; a full screen width is about 180 degrees, its height 120. */
export function dragTurn(dx: number, dy: number, width: number, height: number): [number, number] {
  return [(dx / width) * 180, (-dy / height) * 120];
}

/** Arrow keys: 10 degrees a press sideways, 5 up or down. */
export const KEY_TURNS: Readonly<Record<string, [number, number]>> = {
  ArrowLeft: [-10, 0],
  ArrowRight: [10, 0],
  ArrowUp: [0, 5],
  ArrowDown: [0, -5],
};
