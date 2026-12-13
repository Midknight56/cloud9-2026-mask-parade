import type { Phase } from './phases.ts';

export class TheatreSound {
  private audio?: AudioContext;
  private gain?: GainNode;
  private active = new Set<OscillatorNode>();
  private enabled = true;

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) this.stop();
  }

  async unlock(): Promise<boolean> {
    if (!this.enabled) return true;
    try {
      this.audio ??= new AudioContext();
      if (!this.gain) {
        this.gain = this.audio.createGain();
        this.gain.gain.value = .22;
        this.gain.connect(this.audio.destination);
      }
      if (this.audio.state !== 'running') await this.audio.resume();
      return this.audio.state === 'running';
    } catch { return false; }
  }

  phase(phase: Phase, hits = 0) {
    if (phase === 'curtain') this.phrase([48, 55, 60], .28, .31);
    if (phase === 'cue') this.phrase([72, 79], .18, .45);
    if (phase === 'track') this.phrase([57, 64, 60, 59, 64, 62, 57, 64, 60], .36, .28);
    if (phase === 'answer') this.phrase([83, 76], .16, .40);
    if (phase === 'reveal') this.phrase(hits ? [67, 74, 79] : [64, 60], .12, .32);
    if (phase === 'results') this.phrase([55, 62, 67, 71, 74, 79], .15, .66);
  }

  select(remove = false) { this.phrase([remove ? 58 : 70], .1, .13); }
  lock() { this.phrase([64, 71], .08, .19); }

  stop() {
    for (const voice of this.active) {
      try { voice.stop(); } catch { /* already ended */ }
      voice.disconnect();
    }
    this.active.clear();
  }

  private phrase(notes: number[], interval: number, length: number) {
    if (!this.enabled || !this.audio || this.audio.state !== 'running' || !this.gain) return;
    const audio = this.audio;
    const start = audio.currentTime + .014;
    notes.forEach((note, index) => {
      const at = start + index * interval;
      const envelope = audio.createGain();
      const voice = audio.createOscillator();
      voice.type = 'triangle';
      voice.frequency.value = 440 * 2 ** ((note - 69) / 12);
      envelope.gain.setValueAtTime(.001, at);
      envelope.gain.exponentialRampToValueAtTime(.22, at + .018);
      envelope.gain.exponentialRampToValueAtTime(.001, at + length);
      voice.connect(envelope);
      envelope.connect(this.gain!);
      voice.start(at);
      voice.stop(at + length + .028);
      this.active.add(voice);
      voice.onended = () => {
        voice.disconnect();
        envelope.disconnect();
        this.active.delete(voice);
      };
    });
  }
}
