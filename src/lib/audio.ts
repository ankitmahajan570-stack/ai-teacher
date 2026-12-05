import { requestTTSAudio, transcribeAudioBlob } from './api';
import type { LanguageMode } from '../types';

export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused';

export interface SpeechController {
  status: PlaybackStatus;
  activeId: string | null;
  play: (id: string, text: string, language: LanguageMode) => Promise<void>;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  replay: () => Promise<void>;
}

export function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' code snippet. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\$\$?([^$]+)\$\$?/g, '$1')
    .replace(/[*#_~>-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function createSpeechController(
  onUpdate: (status: PlaybackStatus, activeId: string | null, errorMsg?: string) => void
): SpeechController {
  let currentAudio: HTMLAudioElement | null = null;
  let currentId: string | null = null;
  let lastText = '';
  let lastLang: LanguageMode = 'en';
  let usingBrowserFallback = false;
  let status: PlaybackStatus = 'idle';

  const setState = (next: PlaybackStatus, id: string | null, errorMsg?: string) => {
    status = next;
    currentId = id;
    onUpdate(next, id, errorMsg);
  };

  const stop = () => {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    usingBrowserFallback = false;
    setState('idle', null);
  };

  const playWithBrowserSpeech = (id: string, text: string, language: LanguageMode) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setState('idle', null, 'Audio playback is unavailable in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanTextForSpeech(text));
    utterance.lang = language === 'hinglish' ? 'en-IN' : 'en-US';
    utterance.rate = 0.98;
    utterance.onend = () => setState('idle', null);
    utterance.onerror = () => setState('idle', null, 'Browser speech synthesis failed.');
    usingBrowserFallback = true;
    setState('playing', id);
    window.speechSynthesis.speak(utterance);
  };

  const play = async (id: string, text: string, language: LanguageMode) => {
    stop();
    lastText = text;
    lastLang = language;
    const spoken = cleanTextForSpeech(text);
    if (!spoken) return;

    setState('loading', id);
    try {
      const { audioBase64, mimeType } = await requestTTSAudio(spoken, language);
      const audio = new Audio(`data:${mimeType};base64,${audioBase64}`);
      currentAudio = audio;
      usingBrowserFallback = false;
      audio.onended = () => {
        currentAudio = null;
        setState('idle', null);
      };
      audio.onerror = () => {
        currentAudio = null;
        playWithBrowserSpeech(id, text, language);
      };
      await audio.play();
      setState('playing', id);
    } catch {
      // Graceful fallback to browser speech synthesis if TTS quota/audio fails
      playWithBrowserSpeech(id, text, language);
    }
  };

  const pause = () => {
    if (status !== 'playing') return;
    if (usingBrowserFallback && 'speechSynthesis' in window) {
      window.speechSynthesis.pause();
      setState('paused', currentId);
    } else if (currentAudio) {
      currentAudio.pause();
      setState('paused', currentId);
    }
  };

  const resume = () => {
    if (status !== 'paused') return;
    if (usingBrowserFallback && 'speechSynthesis' in window) {
      window.speechSynthesis.resume();
      setState('playing', currentId);
    } else if (currentAudio) {
      currentAudio.play().catch(() => {});
      setState('playing', currentId);
    }
  };

  const replay = async () => {
    if (currentId && lastText) {
      await play(currentId, lastText, lastLang);
    }
  };

  return {
    get status() {
      return status;
    },
    get activeId() {
      return currentId;
    },
    play,
    pause,
    resume,
    stop,
    replay,
  };
}

export interface VoiceRecorderSession {
  stop: () => void;
}

export function startVoiceInput(params: {
  language: LanguageMode;
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (message: string) => void;
  onStateChange: (recording: boolean) => void;
}): VoiceRecorderSession {
  if (typeof window === 'undefined') {
    params.onError('Voice input requires a browser environment.');
    return { stop: () => {} };
  }

  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };

  const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

  if (SpeechRec) {
    try {
      const recognition = new SpeechRec();
      recognition.lang = params.language === 'hinglish' ? 'en-IN' : 'en-US';
      recognition.interimResults = true;
      recognition.continuous = false;

      let finalTranscript = '';
      recognition.onstart = () => params.onStateChange(true);
      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalTranscript += piece + ' ';
          else interim += piece;
        }
        params.onInterim((finalTranscript + interim).trim());
      };
      recognition.onerror = (ev: { error?: string }) => {
        params.onStateChange(false);
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          params.onError('Microphone permission denied. Allow microphone access in browser settings.');
        } else if (ev.error !== 'aborted') {
          params.onError('Could not capture voice cleanly. Please try again or type your response.');
        }
      };
      recognition.onend = () => {
        params.onStateChange(false);
        if (finalTranscript.trim()) {
          params.onFinal(finalTranscript.trim());
        }
      };
      recognition.start();
      return {
        stop: () => {
          try {
            recognition.stop();
          } catch {
            // ignore
          }
        },
      };
    } catch {
      // Fall through to MediaRecorder + Gemini transcription
    }
  }

  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    params.onError('Speech recognition is not supported in this browser.');
    return { stop: () => {} };
  }

  let recorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  const chunks: BlobPart[] = [];

  navigator.mediaDevices
    .getUserMedia({ audio: true })
    .then((mediaStream) => {
      stream = mediaStream;
      recorder = new MediaRecorder(mediaStream);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = async () => {
        params.onStateChange(false);
        stream?.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: recorder?.mimeType || 'audio/webm' });
        if (blob.size === 0) return;
        try {
          const text = await transcribeAudioBlob(blob);
          if (text) params.onFinal(text);
        } catch (err) {
          params.onError(err instanceof Error ? err.message : 'Transcription failed.');
        }
      };
      recorder.start();
      params.onStateChange(true);
    })
    .catch(() => {
      params.onStateChange(false);
      params.onError('Microphone permission denied or unavailable.');
    });

  return {
    stop: () => {
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      } else {
        stream?.getTracks().forEach((t) => t.stop());
        params.onStateChange(false);
      }
    },
  };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
