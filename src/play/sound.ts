import type { Phase } from './phases.ts';
import { waltz, type MusicClock } from './waltz.ts';

export class TheatreSound {
  private audio?: AudioContext;
  private gain?: GainNode;
  private strings?: GainNode;
  private active = new Map<OscillatorNode, GainNode>();
  private enabled = true;
  private music = true;

  setEnabled(enabled: boolean, music = true) {
    this.enabled = enabled;
    this.music = music;
    if (!enabled) this.stop();
    if (this.strings) this.strings.gain.value = music ? .25 : 0;
  }

  async unlock(): Promise<boolean> {
    if (!this.enabled) return true;
    try {
      this.audio ??= new AudioContext();
      if (!this.gain) {
        this.gain = this.audio.createGain();
        this.gain.gain.value = .22;
        this.gain.connect(this.audio.destination);
        this.strings = this.audio.createGain();
        this.strings.gain.value = this.music ? .25 : 0;
        this.strings.connect(this.gain);
      }
      if (this.audio.state !== 'running') await this.audio.resume();
      return this.audio.state === 'running';
    } catch { return false; }
  }

  phase(phase: Phase, hits = 0, clock?: MusicClock) {
    if (phase === 'curtain') this.phrase([48, 55, 60], .28, .31);
    if (phase === 'cue') this.phrase([72, 79], .18, .45);
    if (phase === 'answer') this.phrase([83, 76], .16, .40);
    if (phase === 'reveal') this.phrase(hits ? [67, 74, 79] : [64, 60], .12, .32);
    if (phase === 'results') this.phrase([55, 62, 67, 71, 74, 79], .15, .66);
    if (clock) this.accompany(clock);
  }

  accompany(clock: MusicClock) {
    if (!this.enabled || !this.music || !this.strings || this.audio?.state !== 'running') return;
    const start = this.audio.currentTime + .014;
    for (const beat of waltz(clock)) {
      this.note(this.audio, this.strings, beat.note, start + beat.at, beat.length, .22 * beat.gain, .007);
    }
  }

  select(remove = false) { this.phrase([remove ? 58 : 70], .1, .13); }
  lock() {
    if (this.enabled && this.music && this.strings && this.audio?.state === 'running') {
      const t = this.audio.currentTime;
      const gain = this.strings.gain;
      gain.cancelScheduledValues(t);
      gain.setValueAtTime(.25, t);
      gain.linearRampToValueAtTime(.08, t + .018);
      gain.linearRampToValueAtTime(.25, t + .38);
    }
    this.phrase([64, 71], .08, .19);
  }

  stop() {
    if (this.audio && this.strings) {
      this.strings.gain.cancelScheduledValues(this.audio.currentTime);
      this.strings.gain.value = this.music ? .25 : 0;
    }
    for (const [voice, envelope] of this.active) {
      try { voice.stop(); } catch { /* already ended */ }
      voice.disconnect();
      envelope.disconnect();
      voice.onended = null;
    }
    this.active.clear();
  }

  private phrase(notes: number[], interval: number, length: number) {
    if (!this.enabled || !this.audio || this.audio.state !== 'running' || !this.gain) return;
    const audio = this.audio;
    const start = audio.currentTime + .014;
    const gain = this.gain;
    notes.forEach((note, index) => this.note(audio, gain, note, start + index * interval, length, .22, .018));
  }

  private note(audio: AudioContext, bus: GainNode, note: number, at: number, length: number, peak: number, attack: number) {
    const envelope = audio.createGain();
    const voice = audio.createOscillator();
    voice.type = 'triangle';
    voice.frequency.value = 440 * 2 ** ((note - 69) / 12);
    envelope.gain.setValueAtTime(.001, at);
    envelope.gain.exponentialRampToValueAtTime(peak, at + attack);
    envelope.gain.exponentialRampToValueAtTime(.001, at + length);
    voice.connect(envelope);
    envelope.connect(bus);
    this.active.set(voice, envelope);
    voice.onended = () => {
      voice.disconnect();
      envelope.disconnect();
      this.active.delete(voice);
    };
    voice.start(at);
    voice.stop(at + length + .012);
  }
}
