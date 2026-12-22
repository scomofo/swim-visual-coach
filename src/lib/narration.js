export const VOICE_KEY = 'swim-visual-coach-voice-v1';

export const NARRATION_RATE = 0.88;
export const NARRATION_PITCH = 0.92;
const RATE_KEY = 'swim-visual-coach-rate-v1';
export const SPEECH_RATES = [
  { rate: 0.72, label: 'Slow' },
  { rate: NARRATION_RATE, label: 'Steady' },
  { rate: 1.06, label: 'Brisk' },
];

export function loadSpeechRate() {
  try {
    const stored = Number(localStorage.getItem(RATE_KEY));
    return SPEECH_RATES.find(({ rate }) => rate === stored)?.rate ?? NARRATION_RATE;
  } catch {
    return NARRATION_RATE;
  }
}

export function storeSpeechRate(rate) {
  try {
    localStorage.setItem(RATE_KEY, String(rate));
  } catch {
    // Keep this session's pace even when storage is disabled.
  }
}

/** Voice names that tend to sound most natural, in order of preference. */
const PREFERRED_NAMES = [
  /natural/i,
  /premium/i,
  /enhanced/i,
  /neural/i,
  /google (uk|us) english/i,
  /^samantha$/i,
  /^daniel$/i,
  /^karen$/i,
  /^moira$/i,
];

export function hasSpeech() {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.speechSynthesis?.speak === 'function' &&
      typeof window.SpeechSynthesisUtterance === 'function'
    );
  } catch {
    return false;
  }
}

/** Return every voice the browser currently exposes. May be empty until `voiceschanged` fires. */
export function listVoices() {
  if (!hasSpeech()) return [];
  try {
    return window.speechSynthesis.getVoices() ?? [];
  } catch {
    return [];
  }
}

/** English voices first (sorted by name); falls back to every voice when there are none in English. */
export function narrationVoices(voices = listVoices()) {
  const english = voices.filter((v) => /^en([-_]|$)/i.test(v.lang ?? ''));
  const pool = english.length ? english : voices;
  return [...pool].sort((a, b) => a.name.localeCompare(b.name));
}

/** Pick the nicest-sounding available voice when the user has not chosen one. */
export function pickDefaultVoice(voices = listVoices()) {
  const candidates = narrationVoices(voices);
  if (!candidates.length) return null;
  for (const pattern of PREFERRED_NAMES) {
    const match = candidates.find((v) => pattern.test(v.name));
    if (match) return match;
  }
  return candidates.find((v) => v.default) ?? candidates[0];
}

/** Resolve a stored voice URI to a voice object, or the automatic pick when unset or unavailable. */
export function resolveVoice(voiceURI, voices = listVoices()) {
  if (voiceURI) {
    const chosen = voices.find((v) => v.voiceURI === voiceURI);
    if (chosen) return chosen;
  }
  return pickDefaultVoice(voices);
}

/** Subscribe to voice availability; browsers often load voices asynchronously. */
export function onVoicesChanged(callback) {
  if (!hasSpeech()) return () => {};
  const synth = window.speechSynthesis;
  if (typeof synth.addEventListener === 'function') {
    synth.addEventListener('voiceschanged', callback);
    return () => synth.removeEventListener('voiceschanged', callback);
  }
  const previous = synth.onvoiceschanged;
  synth.onvoiceschanged = callback;
  return () => {
    if (synth.onvoiceschanged === callback) synth.onvoiceschanged = previous ?? null;
  };
}

export function cancelSpeech() {
  if (!hasSpeech()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Some browsers expose the interface without a working speech engine.
  }
}

/** Bind callbacks before handing a line to the browser, even for sync failures. */
export function speak(
  text,
  { voiceURI = null, rate = NARRATION_RATE, pitch = NARRATION_PITCH, onStart, onEnd, onError } = {},
) {
  if (!text || !hasSpeech()) return null;
  try {
    cancelSpeech();
    const utterance = new window.SpeechSynthesisUtterance(text);
    const voice = resolveVoice(voiceURI);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || 'en';
    utterance.rate = rate;
    utterance.pitch = pitch;
    utterance.onstart = onStart;
    utterance.onend = onEnd;
    utterance.onerror = onError;
    window.speechSynthesis.speak(utterance);
    return utterance;
  } catch {
    return null;
  }
}

/** One live coaching line. A cancelled utterance can still fire events later. */
export function createSpeaker(onStatus) {
  let current = null;
  let deadline;
  function stop() {
    if (!current) return;
    current = null;
    clearTimeout(deadline);
    cancelSpeech();
  }
  function play(text, { voice, speechRate }) {
    clearTimeout(deadline);
    const request = {};
    current = request;
    function finish(status) {
      if (current !== request) return;
      current = null;
      clearTimeout(deadline);
      onStatus(status);
    }
    function timeout(ms) {
      deadline = setTimeout(() => {
        if (current !== request) return;
        stop();
        onStatus('failed');
      }, ms);
    }
    onStatus('pending');
    timeout(8000);
    request.utterance = speak(text, {
      voiceURI: voice,
      rate: speechRate,
      onStart: () => {
        if (current !== request) return;
        clearTimeout(deadline);
        onStatus('speaking');
        // Recover if a platform never sends end or error.
        timeout(10000 + text.length * 180);
      },
      onEnd: () => finish('idle'),
      onError: () => finish('failed'),
    });
    if (!request.utterance) finish('failed');
  }
  return { play, stop };
}

export function loadStoredVoice() {
  try {
    return localStorage.getItem(VOICE_KEY) || null;
  } catch {
    return null;
  }
}

export function storeVoice(voiceURI) {
  try {
    if (voiceURI) localStorage.setItem(VOICE_KEY, voiceURI);
    else localStorage.removeItem(VOICE_KEY);
  } catch {
    /* ignore quota */
  }
}
