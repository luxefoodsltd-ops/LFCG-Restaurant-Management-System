"use client";

/**
 * Tiny notification chime synthesised with the Web Audio API — no asset needed
 * and it works offline. Browsers block audio until the user has interacted with
 * the page, so `primeNotificationSound()` is called on the first gesture.
 */

let audioContext: AudioContext | null = null;

type WindowWithWebkit = Window & { webkitAudioContext?: typeof AudioContext };

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!audioContext) {
      const Ctor =
        window.AudioContext ?? (window as WindowWithWebkit).webkitAudioContext;
      if (!Ctor) return null;
      audioContext = new Ctor();
    }
    return audioContext;
  } catch {
    return null;
  }
}

export function primeNotificationSound() {
  const context = getAudioContext();
  if (context && context.state === "suspended") {
    void context.resume();
  }
}

export function playNotificationSound() {
  const context = getAudioContext();
  if (!context) return;
  if (context.state === "suspended") {
    void context.resume();
  }
  const start = context.currentTime;
  const tones = [880, 1174.66];
  tones.forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    const toneStart = start + index * 0.16;
    const toneEnd = toneStart + 0.2;
    gain.gain.setValueAtTime(0.0001, toneStart);
    gain.gain.exponentialRampToValueAtTime(0.24, toneStart + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, toneEnd);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(toneStart);
    oscillator.stop(toneEnd + 0.02);
  });
}
