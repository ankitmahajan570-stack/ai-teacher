import React, { useEffect, useRef, useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Mic,
  MicOff,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { createSession } from '../lib/api';
import { startVoiceInput, type VoiceRecorderSession } from '../lib/audio';
import { MAX_LEARNER_TURNS, type LanguageMode, type LearningSession } from '../types';
import { SocraticSessionView } from './SocraticSessionView';

interface NewSessionViewProps {
  activeSession: LearningSession | null;
  prefillPrompt?: { prompt: string; subject: string } | null;
  language: LanguageMode;
  onSessionCreated: (session: LearningSession) => void;
  onSessionChange: (session: LearningSession) => void;
  onClearSession: () => void;
  onStartNextPractice: (prompt: string, subject: string) => void;
  onNotify: (msg: string, type?: 'info' | 'error' | 'success') => void;
}

const SUBJECT_OPTIONS = [
  'Auto-detect',
  'Programming (Python / C++ / Java / JS / etc.)',
  'Computer Science (DSA / DBMS / OS / Networks)',
  'Mathematics (Algebra / Calculus / Linear Algebra)',
  'Binary & Number Systems',
  'Physics / Chemistry / Biology',
  'English / General Academics',
];

export const NewSessionView: React.FC<NewSessionViewProps> = ({
  activeSession,
  prefillPrompt,
  language,
  onSessionCreated,
  onSessionChange,
  onClearSession,
  onStartNextPractice,
  onNotify,
}) => {
  const [question, setQuestion] = useState('');
  const [subject, setSubject] = useState('Auto-detect');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [recording, setRecording] = useState(false);
  const [usedVoice, setUsedVoice] = useState(false);
  const voiceRef = useRef<VoiceRecorderSession | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (prefillPrompt) {
      setQuestion(prefillPrompt.prompt);
      if (prefillPrompt.subject) setSubject(prefillPrompt.subject);
    }
  }, [prefillPrompt]);

  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    return () => voiceRef.current?.stop();
  }, []);

  const handleFilePick = (picked: File | null) => {
    if (!picked) return;
    const valid = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'application/pdf',
    ];
    if (!valid.includes(picked.type)) {
      onNotify('Please upload a JPG, JPEG, PNG, WEBP, or PDF file.', 'error');
      return;
    }
    if (picked.size > 10 * 1024 * 1024) {
      onNotify('File size must be under 10 MB.', 'error');
      return;
    }
    setFile(picked);
  };

  const handleToggleVoice = () => {
    if (recording) {
      voiceRef.current?.stop();
      return;
    }
    voiceRef.current = startVoiceInput({
      language,
      onInterim: (txt) => {
        setQuestion(txt);
        setUsedVoice(true);
      },
      onFinal: (txt) => {
        setQuestion((prev) => (prev ? `${prev} ${txt}` : txt));
        setUsedVoice(true);
      },
      onError: (msg) => onNotify(msg, 'error'),
      onStateChange: (rec) => setRecording(rec),
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() && !file) {
      onNotify(
        language === 'hinglish'
          ? 'Kripya apna sawal likhein ya image/PDF upload karein.'
          : 'Please enter a question or upload an image/PDF.',
        'error'
      );
      return;
    }

    setSubmitting(true);
    try {
      const session = await createSession({
        question: question.trim(),
        mode: 'general',
        subject: subject === 'Auto-detect' ? '' : subject,
        sourceType: usedVoice ? 'voice' : 'text',
        file,
      });
      setQuestion('');
      setFile(null);
      setUsedVoice(false);
      onSessionCreated(session);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create session.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (activeSession) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={onClearSession}
            className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            + Start Another Question
          </button>
        </div>
        <SocraticSessionView
          session={activeSession}
          language={language}
          onSessionChange={onSessionChange}
          onStartFreshRun={onClearSession}
          onStartNextPractice={onStartNextPractice}
          onNotify={onNotify}
        />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="space-y-1">
        <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
          {language === 'hinglish' ? 'Naya Learning Session Shuru Karein' : 'Start a New Learning Session'}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {language === 'hinglish'
            ? 'Apna sawal type karein, mic se bolein, ya photo/PDF upload karein. ThinkCode AI aapko hints aur Socratic sawalon se khud answer dhoondhna sikhayega.'
            : 'Type a question, speak into your microphone, or upload a photo or PDF. ThinkCode AI guides you step by step without giving away the answer.'}
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 sm:p-6 space-y-5"
      >
        <div className="space-y-1.5">
          <label
            htmlFor="tc-subject"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            {language === 'hinglish' ? 'Subject' : 'Subject'}
          </label>
          <select
            id="tc-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
          >
            {SUBJECT_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="tc-question"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {language === 'hinglish' ? 'Your Question' : 'Your Question'}
            </label>
            <button
              type="button"
              onClick={handleToggleVoice}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                recording
                  ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {recording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{recording ? 'Stop Recording' : 'Speak Question'}</span>
            </button>
          </div>
          <textarea
            id="tc-question"
            rows={5}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              language === 'hinglish'
                ? 'Example: Convert decimal 45 to binary and explain two’s complement for -45, ya koi coding / math / science problem...'
                : 'Example: How do I find two numbers in an array that add up to a target? Or solve 2x² - 5x - 3 = 0, or convert -45 to 8-bit two’s complement...'
            }
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 p-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500"
          />
        </div>

        {/* Drag and Drop Upload */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleFilePick(e.dataTransfer.files?.[0] || null);
          }}
          className={`rounded-xl border border-dashed p-5 text-center transition-colors ${
            dragActive
              ? 'border-violet-500 bg-violet-500/10'
              : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,.pdf"
            onChange={(e) => handleFilePick(e.target.files?.[0] || null)}
            className="hidden"
          />

          {!file ? (
            <div className="space-y-2">
              <Upload className="w-6 h-6 text-violet-500 mx-auto" />
              <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {language === 'hinglish'
                  ? 'Photo ya PDF yahan drop karein'
                  : 'Drag & drop a question photo or PDF'}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Supports JPG, JPEG, PNG, WEBP, PDF (handwritten notes, equations, code screenshots, diagrams)
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Choose File</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3 text-left">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                  <FileText className="w-4 h-4 text-violet-500 shrink-0" />
                  <span className="truncate">{file.name}</span>
                  <span className="text-slate-400 font-mono">
                    ({Math.round(file.size / 1024)} KB)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setFile(null)}
                  className="inline-flex items-center gap-1 text-xs text-rose-500 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              </div>
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Uploaded preview"
                  referrerPolicy="no-referrer"
                  className="max-h-56 mx-auto rounded-lg border border-slate-200 dark:border-slate-800 object-contain"
                />
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Max {MAX_LEARNER_TURNS} learner turns · 2 progressive hints · 1 clarifying question
          </span>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {submitting
                ? language === 'hinglish'
                  ? 'Concept Card ban raha hai...'
                  : 'Analyzing & Creating Concept Card...'
                : language === 'hinglish'
                  ? 'Analyze Question'
                  : 'Analyze Question'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
