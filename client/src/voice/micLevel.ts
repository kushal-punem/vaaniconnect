// Mic loudness for the fast barge-in detector. Uses the browser's echo cancellation and noise
// suppression. Readings come every ~30 ms on a timer (not animation frames, which stop in a hidden tab).

/** Start reading the mic level (RMS, 0-1). Resolves to a function that stops it and releases the mic. */
export async function watchMic(onLevel: (level: number, now: number) => void, everyMs = 30): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
  });
  const ctx = new AudioContext();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const buf = new Float32Array(analyser.fftSize);
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const x of buf) sum += x * x;
    onLevel(Math.sqrt(sum / buf.length), performance.now());
  }, everyMs);
  return () => {
    clearInterval(timer);
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
  };
}
