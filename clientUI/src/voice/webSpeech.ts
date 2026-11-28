// Web Speech API wrapper for speech recognition. Uses the browser's built-in speech recognition capabilities (Chrome/Edge). Needs internet and a page on localhost or HTTPS. 

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

export const speechSupported = Boolean(SR);

export interface ListenHandlers {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (error: string) => void;
  onEnd: () => void;
}

export function listen(h: ListenHandlers, lang = "hi-IN") {
  if (!SR) {
    h.onError("not-supported");
    return { stop() {} };
  }

  const rec = new SR();
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = false;
  
  let finalText = "";
  
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rec.onresult = (e: any) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) finalText += t;
      else interim += t;
    }
    h.onInterim((finalText + " " + interim).trim());
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rec.onerror = (e: any) => h.onError(e.error);
  rec.onend = () => {
    if (finalText.trim()) h.onFinal(finalText.trim());
    h.onEnd();
  };

  rec.start();
  return { stop: () => rec.stop() };
}
