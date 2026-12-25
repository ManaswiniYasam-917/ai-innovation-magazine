// Synthesizes a soft, natural ~190ms paper page-turn sound using Web Audio API.
// Off by default; call unlockPageTurnAudio() inside any user click/keydown gesture so
// subsequent flip callbacks always play cleanly without browser autoplay blocks.
let audioCtx = null;

export function unlockPageTurnAudio() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

export function playPageTurnSound() {
  try {
    const ctx = unlockPageTurnAudio();
    if (!ctx) return;

    const run = () => {
      const duration = 0.2;
      const sampleRate = ctx.sampleRate;
      const frameCount = Math.floor(sampleRate * duration);
      const buffer = ctx.createBuffer(1, frameCount, sampleRate);
      const data = buffer.getChannelData(0);

      for (let i = 0; i < frameCount; i++) {
        const t = i / frameCount;
        const env = Math.sin(Math.PI * Math.pow(t, 0.7)) * (1 - t * 0.4);
        data[i] = (Math.random() * 2 - 1) * env * 0.28;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1150, ctx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(480, ctx.currentTime + duration);
      filter.Q.value = 0.85;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.32, ctx.currentTime + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();
    };

    if (ctx.state === 'suspended') {
      ctx.resume().then(run).catch(() => {});
    } else {
      run();
    }
  } catch {
    // Audio playback silently ignored if blocked by browser policy
  }
}
