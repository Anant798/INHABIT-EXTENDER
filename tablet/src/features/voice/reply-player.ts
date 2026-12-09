// Plays the spoken reply (a base64 WAV from POST /voice). While it plays the microphone ignores what it hears.

export class ReplyPlayer {
  private player: HTMLAudioElement | null = null;

  constructor(
    private readonly mic: { mute(): void; unmute(): void },
    private readonly createAudio: (src: string) => HTMLAudioElement = (src) => new Audio(src),
  ) {}

  play(audio: string | undefined): void {
    if (!audio) return;
    this.player?.pause();
    const player = this.createAudio("data:audio/wav;base64," + audio);
    this.player = player;
    this.mic.mute();
    const unmute = () => this.mic.unmute();
    player.onended = unmute;
    player.onerror = unmute;
    player.play().catch(unmute); // autoplay can be blocked; the caption still shows
  }

  pause(): void {
    this.player?.pause();
  }
}
