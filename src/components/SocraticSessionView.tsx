import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Eye,
  FileText,
  Lightbulb,
  Mic,
  MicOff,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import {
  fetchAuthenticatedBlobUrl,
  recordStudyTime,
  requestVisualExplanation,
  revealSessionSolution,
  startSessionLearning,
  submitSessionResponse,
} from '../lib/api';
import {
  createSpeechController,
  startVoiceInput,
  type PlaybackStatus,
  type VoiceRecorderSession,
} from '../lib/audio';
import { MAX_LEARNER_TURNS, type LanguageMode, type LearningSession } from '../types';
import { CodeEditor, HighlightedCodeBlock } from './CodeEditor';
import { ConceptCardPanel } from './ConceptCardPanel';
import { RichText } from './RichText';
import { VisualCanvas } from './VisualCanvas';

interface SocraticSessionViewProps {
  session: LearningSession;
  language: LanguageMode;
  onSessionChange: (next: LearningSession) => void;
  onStartFreshRun: () => void;
  onStartNextPractice: (prompt: string, subject: string) => void;
  onNotify: (msg: string, type?: 'info' | 'error' | 'success') => void;
}

export const SocraticSessionView: React.FC<SocraticSessionViewProps> = ({
  session,
  language,
  onSessionChange,
  onStartFreshRun,
  onStartNextPractice,
  onNotify,
}) => {
  const [replyText, setReplyText] = useState('');
  const [codeValue, setCodeValue] = useState('');
  const [codeLang, setCodeLang] = useState(session.programmingLanguage || 'Python');
  const [showCodeEditor, setShowCodeEditor] = useState(
    Boolean(session.programmingLanguage || session.mode === 'coding')
  );
  const [submitting, setSubmitting] = useState(false);
  const [visualLoading, setVisualLoading] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [attachmentBlobUrl, setAttachmentBlobUrl] = useState<string | null>(null);

  // Audio playback state
  const [audioStatus, setAudioStatus] = useState<PlaybackStatus>('idle');
  const [activeAudioId, setActiveAudioId] = useState<string | null>(null);
  const speechControllerRef = useRef(
    createSpeechController((status, id, errMsg) => {
      setAudioStatus(status);
      setActiveAudioId(id);
      if (errMsg) onNotify(errMsg, 'error');
    })
  );

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const voiceSessionRef = useRef<VoiceRecorderSession | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCodeLang(session.programmingLanguage || 'Python');
    setShowCodeEditor(Boolean(session.programmingLanguage || session.mode === 'coding'));
  }, [session.id, session.programmingLanguage, session.mode]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [session.messages.length]);

  useEffect(() => {
    let revokedUrl: string | null = null;
    if (!session.attachmentUrl) {
      setAttachmentBlobUrl(null);
      return;
    }
    fetchAuthenticatedBlobUrl(session.attachmentUrl)
      .then((url) => {
        revokedUrl = url;
        setAttachmentBlobUrl(url);
      })
      .catch(() => setAttachmentBlobUrl(null));
    return () => {
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [session.attachmentUrl]);

  // Study time heartbeat every 30s while active
  useEffect(() => {
    if (session.sessionStatus === 'completed') return;
    const interval = setInterval(() => {
      recordStudyTime(session.id, 30).catch(() => {});
    }, 30000);
    return () => clearInterval(interval);
  }, [session.id, session.sessionStatus]);

  useEffect(() => {
    const controller = speechControllerRef.current;
    return () => {
      controller.stop();
      voiceSessionRef.current?.stop();
    };
  }, []);

  const remainingTurns = Math.max(0, MAX_LEARNER_TURNS - session.currentTurn);

  const flowSteps = useMemo(() => {
    const steps = [
      { key: 'problem', label: language === 'hinglish' ? 'Problem' : 'Problem', done: true },
      {
        key: 'attempt1',
        label: language === 'hinglish' ? 'Attempt 1' : 'Your Attempt',
        done: session.currentTurn >= 1 || session.sessionStatus === 'completed',
      },
      {
        key: 'hint1',
        label: 'Hint 1',
        done: session.hintsUsed >= 1 || session.sessionStatus === 'completed',
      },
      {
        key: 'attempt2',
        label: language === 'hinglish' ? 'Attempt 2' : 'Attempt 2',
        done: session.currentTurn >= 2 || session.sessionStatus === 'completed',
      },
      {
        key: 'hint2',
        label: 'Hint 2',
        done: session.hintsUsed >= 2 || session.sessionStatus === 'completed',
      },
      {
        key: 'guided',
        label:
          language === 'hinglish'
            ? `Guided Practice (${session.currentTurn}/${MAX_LEARNER_TURNS})`
            : `Guided Practice (${session.currentTurn}/${MAX_LEARNER_TURNS})`,
        done: session.currentTurn >= MAX_LEARNER_TURNS || session.sessionStatus === 'completed',
      },
      {
        key: 'assessment',
        label: language === 'hinglish' ? 'Assessment' : 'Assessment',
        done: session.sessionStatus === 'completed',
      },
    ];
    return steps;
  }, [language, session.currentTurn, session.hintsUsed, session.sessionStatus]);

  const handleStartLearning = async () => {
    setSubmitting(true);
    try {
      const updated = await startSessionLearning(session.id);
      onSessionChange(updated);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to start session.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitAttempt = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (submitting || session.sessionStatus === 'completed' || remainingTurns <= 0) return;
    if (!replyText.trim() && (!showCodeEditor || !codeValue.trim())) {
      onNotify(
        language === 'hinglish'
          ? 'Pehle apna reasoning ya code attempt likhein.'
          : 'Please enter your reasoning or code attempt first.',
        'error'
      );
      return;
    }

    setSubmitting(true);
    try {
      const updated = await submitSessionResponse(session.id, {
        text: replyText.trim(),
        code: showCodeEditor && codeValue.trim() ? codeValue : null,
      });
      setReplyText('');
      onSessionChange(updated);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to evaluate attempt.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevealSolution = async () => {
    if (revealing || session.solutionRevealed) return;
    setRevealing(true);
    try {
      const updated = await revealSessionSolution(session.id);
      onSessionChange(updated);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not reveal solution.', 'error');
    } finally {
      setRevealing(false);
    }
  };

  const handleExplainVisually = async () => {
    if (visualLoading) return;
    setVisualLoading(true);
    try {
      const res = await requestVisualExplanation(session.id);
      onSessionChange(res.session);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not generate visualization.', 'error');
    } finally {
      setVisualLoading(false);
    }
  };

  const handleToggleVoice = () => {
    if (recording) {
      voiceSessionRef.current?.stop();
      return;
    }
    voiceSessionRef.current = startVoiceInput({
      language,
      onInterim: (txt) => setReplyText(txt),
      onFinal: (txt) => setReplyText((prev) => (prev ? `${prev} ${txt}` : txt)),
      onError: (msg) => onNotify(msg, 'error'),
      onStateChange: (rec) => setRecording(rec),
    });
  };

  const handleCopyMessage = (id: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleClearVisibleReset = () => {
    speechControllerRef.current.stop();
    onStartFreshRun();
  };

  return (
    <div className="space-y-5">
      {/* Progress & Limits Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {session.subject} · {session.topic}
              {session.programmingLanguage ? ` · ${session.programmingLanguage}` : ''}
            </div>
            <h2 className="font-display font-semibold text-base sm:text-lg text-slate-900 dark:text-white mt-0.5">
              {language === 'hinglish' ? 'Socratic Learning Session' : 'Socratic Learning Session'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <span>
              {language === 'hinglish' ? 'Turns bache:' : 'Turns left:'}{' '}
              <strong className="text-slate-900 dark:text-white font-semibold">
                {remainingTurns}/{MAX_LEARNER_TURNS}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-400">
              ·
            </span>
            <span>
              Hints:{' '}
              <strong className="text-slate-900 dark:text-white font-semibold">
                {session.hintsUsed}/2
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-400">
              ·
            </span>
            <span>
              Clarification:{' '}
              <strong className="text-slate-900 dark:text-white font-semibold">
                {session.clarificationUsed}/1
              </strong>
            </span>
          </div>
        </div>

        {/* Step Progression Track */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {flowSteps.map((step, idx) => (
            <React.Fragment key={step.key}>
              <div
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  step.done
                    ? 'bg-violet-600/15 text-violet-700 dark:text-violet-300 border border-violet-500/30'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-500 border border-slate-200 dark:border-slate-800'
                }`}
              >
                {step.label}
              </div>
              {idx < flowSteps.length - 1 && (
                <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
              )}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left / Primary Column: Problem, Chat Stream & Input */}
        <div className="xl:col-span-8 space-y-4">
          {/* Original Problem Card */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-violet-600 dark:text-violet-400">
                {language === 'hinglish' ? 'Original Problem' : 'Original Problem'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExplainVisually}
                  disabled={visualLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-violet-500" />
                  <span>
                    {visualLoading
                      ? language === 'hinglish'
                        ? 'Visual ban raha hai...'
                        : 'Generating Visual...'
                      : language === 'hinglish'
                        ? 'Explain Visually'
                        : 'Explain Visually'}
                  </span>
                </button>
                {!session.solutionRevealed && (
                  <button
                    type="button"
                    onClick={handleRevealSolution}
                    disabled={revealing}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{revealing ? 'Revealing...' : 'Show Solution'}</span>
                  </button>
                )}
              </div>
            </div>

            <RichText
              text={session.problem}
              className="text-sm sm:text-base font-medium text-slate-900 dark:text-white"
            />

            {/* Uploaded Attachment Preview */}
            {session.attachmentName && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  <span>Uploaded: {session.attachmentName}</span>
                </div>
                {attachmentBlobUrl && session.attachmentMime?.startsWith('image/') && (
                  <img
                    src={attachmentBlobUrl}
                    alt={session.attachmentName}
                    referrerPolicy="no-referrer"
                    className="max-h-60 rounded-lg border border-slate-200 dark:border-slate-800 object-contain bg-slate-950/30"
                  />
                )}
                {attachmentBlobUrl && session.attachmentMime === 'application/pdf' && (
                  <iframe
                    src={attachmentBlobUrl}
                    title={session.attachmentName}
                    className="w-full h-56 rounded-lg border border-slate-200 dark:border-slate-800"
                  />
                )}
              </div>
            )}

            {session.sessionStatus === 'ready' && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleStartLearning}
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Starting...'
                      : language === 'hinglish'
                        ? 'Start Learning'
                        : 'Start Learning'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Conversation Messages */}
          <div className="space-y-3">
            {session.messages.map((msg) => {
              const text = language === 'hinglish' ? msg.contentHinglish : msg.contentEn;
              const isStudent = msg.role === 'student';
              const isThisPlaying = activeAudioId === msg.id && audioStatus === 'playing';
              const isThisPaused = activeAudioId === msg.id && audioStatus === 'paused';
              const isThisLoading = activeAudioId === msg.id && audioStatus === 'loading';

              const kindLabel =
                msg.kind === 'overview'
                  ? language === 'hinglish'
                    ? 'Problem Overview'
                    : 'Problem Overview'
                  : msg.kind === 'hint1'
                    ? 'Hint 1'
                    : msg.kind === 'hint2'
                      ? 'Hint 2'
                      : msg.kind === 'clarification'
                        ? language === 'hinglish'
                          ? 'Clarifying Question'
                          : 'Clarification'
                        : msg.kind === 'solution'
                          ? language === 'hinglish'
                            ? 'Complete Solution'
                            : 'Complete Solution'
                          : msg.kind === 'assessment'
                            ? language === 'hinglish'
                              ? 'Understanding Assessment'
                              : 'Understanding Assessment'
                            : msg.kind === 'visual'
                              ? language === 'hinglish'
                                ? 'Visual Explanation'
                                : 'Visual Explanation'
                              : isStudent
                                ? language === 'hinglish'
                                  ? 'Aapka Attempt'
                                  : 'Your Attempt'
                                : 'ThinkCode AI';

              return (
                <div
                  key={msg.id}
                  className={`rounded-xl border p-4 space-y-3 ${
                    isStudent
                      ? 'bg-violet-600/10 dark:bg-violet-950/30 border-violet-500/30 ml-0 sm:ml-8'
                      : 'bg-white dark:bg-[#0F172A] border-slate-200 dark:border-slate-800 mr-0 sm:mr-4'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {(msg.kind === 'hint1' || msg.kind === 'hint2') && (
                        <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                      )}
                      <span>{kindLabel}</span>
                    </div>

                    {!isStudent && (
                      <div className="flex items-center gap-1">
                        {/* Audio Controls */}
                        {!isThisPlaying && !isThisPaused ? (
                          <button
                            type="button"
                            onClick={() => speechControllerRef.current.play(msg.id, text, language)}
                            disabled={isThisLoading}
                            title="Listen to explanation"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>{isThisLoading ? 'Loading...' : 'Listen'}</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                isThisPlaying
                                  ? speechControllerRef.current.pause()
                                  : speechControllerRef.current.resume()
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-violet-600 dark:text-violet-300 bg-violet-500/10 hover:bg-violet-500/20 cursor-pointer"
                            >
                              {isThisPlaying ? (
                                <Pause className="w-3.5 h-3.5" />
                              ) : (
                                <Play className="w-3.5 h-3.5" />
                              )}
                              <span>{isThisPlaying ? 'Pause' : 'Resume'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => speechControllerRef.current.replay()}
                              title="Replay"
                              className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => speechControllerRef.current.stop()}
                              title="Stop audio"
                              className="p-1 rounded-md text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Square className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg.id, text)}
                          title="Copy explanation"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <RichText
                    text={text}
                    className="text-sm text-slate-700 dark:text-slate-200"
                  />

                  {msg.codeSnippet && (
                    <HighlightedCodeBlock
                      code={msg.codeSnippet}
                      language={session.programmingLanguage || codeLang}
                      title={isStudent ? 'Submitted Code' : 'Solution Code'}
                    />
                  )}

                  {msg.visualData && (
                    <VisualCanvas visual={msg.visualData} language={language} />
                  )}
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>

          {/* Embedded Code Editor for Active Session */}
          {session.sessionStatus !== 'completed' && showCodeEditor && (
            <CodeEditor
              code={codeValue}
              onChange={setCodeValue}
              language={codeLang}
              onLanguageChange={setCodeLang}
              compact
            />
          )}

          {/* Learner Response Composer */}
          {session.sessionStatus !== 'completed' && remainingTurns > 0 && (
            <form
              onSubmit={handleSubmitAttempt}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-3.5 space-y-3"
            >
              <textarea
                rows={3}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={
                  language === 'hinglish'
                    ? 'Apna logic ya answer yahan samjhao (ya microphone use karo)...'
                    : 'Explain your reasoning or submit your answer here...'
                }
                className="w-full bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 resize-none focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleToggleVoice}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      recording
                        ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {recording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                    <span>{recording ? 'Stop Voice' : 'Voice Input'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowCodeEditor((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      showCodeEditor
                        ? 'border-violet-500/50 bg-violet-500/10 text-violet-700 dark:text-violet-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>{showCodeEditor ? 'Hide Code Editor' : 'Attach Code'}</span>
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {submitting
                      ? language === 'hinglish'
                        ? 'Evaluate ho raha hai...'
                        : 'Evaluating...'
                      : language === 'hinglish'
                        ? 'Submit Attempt'
                        : 'Submit Attempt'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* Final Assessment & Personalized Next-Step Recommendation */}
          {session.sessionStatus === 'completed' && session.understandingLabel && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {session.understandingLabel === 'UNDERSTOOD' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  ) : session.understandingLabel === 'PARTIALLY_UNDERSTOOD' ? (
                    <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0" />
                  )}
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {language === 'hinglish' ? 'Understanding Assessment' : 'Understanding Assessment'}
                    </div>
                    <div
                      className={`font-display font-bold text-base ${
                        session.understandingLabel === 'UNDERSTOOD'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : session.understandingLabel === 'PARTIALLY_UNDERSTOOD'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {session.understandingLabel.replace(/_/g, ' ')}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleClearVisibleReset}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{language === 'hinglish' ? 'Start Fresh Run' : 'Start Fresh Run'}</span>
                </button>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {language === 'hinglish'
                  ? session.assessmentExplanationHinglish
                  : session.assessmentExplanationEn}
              </p>

              {session.nextStepEn && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 max-w-xl">
                    <div className="text-xs font-medium text-violet-600 dark:text-violet-400">
                      {language === 'hinglish'
                        ? 'Recommended Next Step'
                        : 'Personalized Next-Step Recommendation'}
                    </div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      {language === 'hinglish' ? session.nextStepHinglish : session.nextStepEn}
                    </p>
                  </div>

                  {session.nextPracticePrompt && (
                    <button
                      type="button"
                      onClick={() =>
                        onStartNextPractice(session.nextPracticePrompt!, session.subject)
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Start Next Practice</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Concept Card */}
        <div className="xl:col-span-4 space-y-4">
          <ConceptCardPanel
            conceptCard={session.conceptCard}
            revealedCard={session.revealedConceptCard}
            language={language}
          />
        </div>
      </div>
    </div>
  );
};
