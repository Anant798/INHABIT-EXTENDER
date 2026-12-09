// Mono 16 kHz 16-bit WAV: what Whisper reads, and ~32 KB a second over the tunnel. Pure.

export const WAV_RATE = 16000;
/** Far-away voices come out quiet: their peak is lifted to this share of full scale so Whisper hears them clearly. */
export const BOOST_PEAK = 0.7;
/** Never louder than this many times. */
export const MAX_BOOST = 12;

/** Lifts quiet samples (in place) so the peak reaches BOOST_PEAK, at most MAX_BOOST times; under 1.2x isn't worth it. */
export function boost(out: Int16Array): void {
  let peak = 1;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const gain = Math.min(MAX_BOOST, (BOOST_PEAK * 32767) / peak);
  if (gain > 1.2) for (let k = 0; k < out.length; k++) out[k] = Math.max(-32768, Math.min(32767, out[k] * gain));
}

/** The frames (at `rate` samples a second) averaged down to 16 kHz and boosted, as a WAV file's bytes. */
export function toWav(frames: Float32Array[], rate: number): ArrayBuffer {
  const total = frames.reduce((n, c) => n + c.length, 0);
  const ratio = rate / WAV_RATE;
  const out = new Int16Array(Math.floor(total / ratio));
  let o = 0;
  let acc = 0;
  let count = 0;
  let next = ratio;
  let i = 0;
  for (const c of frames) {
    for (let j = 0; j < c.length; j++, i++) {
      acc += c[j];
      count++;
      if (i + 1 >= next && o < out.length) {
        const v = Math.max(-1, Math.min(1, acc / count));
        out[o++] = v < 0 ? v * 0x8000 : v * 0x7fff;
        acc = 0;
        count = 0;
        next += ratio;
      }
    }
  }
  boost(out);
  const buf = new ArrayBuffer(44 + out.length * 2);
  const v = new DataView(buf);
  const str = (off: number, s: string) => {
    for (let k = 0; k < s.length; k++) v.setUint8(off + k, s.charCodeAt(k));
  };
  str(0, "RIFF");
  v.setUint32(4, 36 + out.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true); // the format block's size
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, WAV_RATE, true);
  v.setUint32(28, WAV_RATE * 2, true); // bytes a second
  v.setUint16(32, 2, true); // bytes a sample
  v.setUint16(34, 16, true); // bits a sample
  str(36, "data");
  v.setUint32(40, out.length * 2, true);
  new Int16Array(buf, 44).set(out);
  return buf;
}
