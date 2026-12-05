import { LANGUAGE_TAG, type Language, type WordEntry } from '../types';
import type { SpeakingListener, SpeechProvider } from './SpeechProvider';
import { listUsVoices, listVoicesFor, pickVoice } from './voiceSelect';

export const WORD_RATE = 0.85;
export const SENTENCE_RATE = 0.9;
export const PITCH = 1;
const SAFETY_TIMEOUT_MS = 15000;

/**
 * Web Speech API provider (R-SPK-1). NOTE (R-SPK-6): iOS Safari only allows the first
 * utterance of a session from a user gesture, so the UI must call speakWord/speakTest
 * (or speak anything) from a tap handler first.
 */
export class WebSpeechProvider implements SpeechProvider {
  private voices: SpeechSynthesisVoice[] = [];
  private voiceURI: string | undefined;
  private listeners = new Set<SpeakingListener>();
  private current: { finish: () => void } | null = null;
  private voiceListeners = new Set<() => void>();

  constructor() {
    const synth = this.synth();
    if (!synth) return;
    this.refreshVoices();
    synth.addEventListener?.('voiceschanged', () => {
      this.refreshVoices();
      this.voiceListeners.forEach((l) => l());
    });
  }

  private synth(): SpeechSynthesis | undefined {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
      ? window.speechSynthesis
      : undefined;
  }

  /**
   * getVoices() can throw: Brave's fingerprinting protection replaces it with a script that
   * sometimes fails on iOS. This runs during the first render (constructor), so a throw here used
   * to crash the whole app to a blank screen. Keep the last good list and retry on the next
   * voiceschanged or speak.
   */
  private refreshVoices(): void {
    try {
      this.voices = this.synth()?.getVoices() ?? [];
    } catch (err) {
      console.warn('Could not read speech voices', err);
    }
  }

  isAvailable(): boolean {
    return this.synth() !== undefined;
  }

  setVoiceURI(uri?: string): void {
    this.voiceURI = uri;
  }

  getUsVoices(): SpeechSynthesisVoice[] {
    return listUsVoices(this.voices);
  }

  /** Called when the voice list changes (async loading). Returns unsubscribe. */
  onVoicesChanged(listener: () => void): () => void {
    this.voiceListeners.add(listener);
    return () => this.voiceListeners.delete(listener);
  }

  onSpeakingChange(listener: SpeakingListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(speaking: boolean): void {
    this.listeners.forEach((l) => l(speaking));
  }

  speakWord(word: WordEntry, opts?: { onStart?: () => void }): Promise<void> {
    return this.speak(word.spoken ?? word.word, WORD_RATE, word.lang, opts?.onStart);
  }

  speakSentence(word: WordEntry): Promise<void> {
    return this.speak(word.sentence, SENTENCE_RATE, word.lang);
  }

  speakMeaning(word: WordEntry): Promise<void> {
    if (!word.meaning) return Promise.resolve();
    return this.speak(word.meaning, SENTENCE_RATE, 'en');
  }

  /** Parent voice test (R-SPK-8); optional explicit voice URI to audition (English only). */
  speakTest(text: string, voiceURI?: string, lang: Language = 'en'): Promise<void> {
    return this.speak(text, WORD_RATE, lang, undefined, voiceURI);
  }

  cancel(): void {
    const synth = this.synth();
    if (!synth) return;
    const cur = this.current;
    synth.cancel();
    cur?.finish();
  }

  private speak(
    text: string,
    rate: number,
    lang: Language,
    onStart?: () => void,
    voiceURI?: string,
  ): Promise<void> {
    const synth = this.synth();
    if (!synth) return Promise.resolve();
    // R-SPK-5: cancel any in-progress utterance (also works around Chrome's stuck queue).
    this.cancel();
    if (this.voices.length === 0) this.refreshVoices();

    return new Promise<void>((resolve) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = LANGUAGE_TAG[lang];
      u.rate = rate;
      u.pitch = PITCH;
      // The parent's voice choice is an English voice; other languages pick the best match.
      const voice =
        lang === 'en'
          ? pickVoice(this.voices, voiceURI ?? this.voiceURI)
          : listVoicesFor(this.voices, LANGUAGE_TAG[lang])[0];
      if (voice) {
        u.voice = voice;
        u.lang = voice.lang;
      }
      let done = false;
      const entry = { finish: () => {} };
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (this.current === entry) {
          this.current = null;
          this.emit(false);
        }
        resolve();
      };
      entry.finish = finish;
      const timer = setTimeout(finish, SAFETY_TIMEOUT_MS);
      u.onstart = () => onStart?.();
      u.onend = finish;
      u.onerror = finish;
      this.current = entry;
      this.emit(true);
      synth.speak(u);
    });
  }
}
