// It provides text-to-speech functionality using the browser's built-in speech synthesis capabilities. It includes functions to read text aloud with the browser's Hindi voice, if the system has one and to stop any ongoing speech synthesis.

export function speak(text: string) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "hi-IN";
    u.rate = 0.95;
    const voice = speechSynthesis
      .getVoices()
      .find((v) => /hi[-_]IN/i.test(v.lang));
    if (voice) u.voice = voice;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } catch {
    /* Speech is not availabe, respective text is shown over the screen */
  }
}

export function stopSpeaking() {
  try {
    speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
}
