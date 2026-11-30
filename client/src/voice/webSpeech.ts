// Web Speech API wrapper for speech recognition. Uses the browser's built-in speech recognition capabilities (Chrome/Edge). Needs internet and a page on localhost or HTTPS.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

export const speechSupported = Boolean(SR);

type NavigatorWithExtras = Navigator & {
  brave?: { isBrave?: () => Promise<boolean> };
  userAgentData?: { brands?: Array<{ brand: string }> };
};

export function isBrowserSupported(): boolean {
  if (!speechSupported || typeof navigator === "undefined") {
    return false;
  }

  const nav = navigator as NavigatorWithExtras;
  if ("brave" in nav || nav.brave) {
    return false;
  }

  const brands = nav.userAgentData?.brands ?? [];
  if (
    brands.some((b) =>
      /brave|opera|vivaldi|yandex|duckduckgo|samsung/i.test(b.brand),
    )
  ) {
    return false;
  }

  const ua = navigator.userAgent;
  const isEdge = /\bEdg(?:e|A|iOS)?\//.test(ua);
  const isChrome =
    /\b(?:Chrome|HeadlessChrome|CriOS)\//.test(ua) &&
    !/\b(?:OPR|Opera|SamsungBrowser|UCBrowser|DuckDuckGo|Vivaldi|YaBrowser|Whale)\//.test(
      ua,
    );

  return isEdge || isChrome;
}

export const browserSupported = isBrowserSupported();

export interface ListenHandlers {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (error: string) => void;
  onEnd: () => void;
}

export function listen(h: ListenHandlers, lang = "en-IN") {
  if (!SR) {
    h.onError("not-supported");
    return { stop() {} };
  }

  const rec = new SR();
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = true;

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
