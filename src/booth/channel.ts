type Signal = { type: 'sealed' } | { type: 'curtain'; until: number };

export class BoothChannel {
  private bus: BroadcastChannel | null = null;

  constructor(receive: (signal: Signal) => void) {
    try {
      this.bus = new BroadcastChannel('mask-parade-marquee');
      this.bus.onmessage = ({ data }) => {
        if (data?.type === 'sealed') receive({ type: 'sealed' });
        if (data?.type === 'curtain' && typeof data.until === 'number' && Number.isFinite(data.until) &&
            data.until > Date.now() && data.until < Date.now() + 4000) receive({ type: 'curtain', until: data.until });
      };
    } catch {
      // Both windows continue to read stored scores on a timer.
    }
  }

  send(signal: Signal) {
    try { this.bus?.postMessage(signal); } catch { /* polling recovers */ }
  }

  close() {
    this.bus?.close();
    this.bus = null;
  }
}
