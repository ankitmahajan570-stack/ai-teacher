import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Clock,
  Flame,
  Layers,
  PlusCircle,
  TrendingUp,
} from 'lucide-react';
import { MAX_LEARNER_TURNS, type DashboardStats, type LanguageMode } from '../types';

interface DashboardViewProps {
  stats: DashboardStats | null;
  loading: boolean;
  language: LanguageMode;
  onOpenSession: (sessionId: string) => void;
  onStartNewSession: () => void;
  onStartNextPractice: (prompt: string, subject: string) => void;
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs}h ${remMins}m`;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  stats,
  loading,
  language,
  onOpenSession,
  onStartNewSession,
  onStartNextPractice,
}) => {
  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]"
            />
          ))}
        </div>
        <div className="h-64 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]" />
      </div>
    );
  }

  if (!stats || stats.totalAttempted === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center space-y-4">
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
              {language === 'hinglish'
                ? 'Apna pehla Socratic session shuru karein'
                : 'Start your first Socratic learning session'}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
              {language === 'hinglish'
                ? 'Aapka dashboard yahan aapki real progress, study time, challenging topics, aur understanding track karega. Koi bhi coding, math, binary ya academic question pooch kar shuru karein.'
                : 'Your dashboard tracks real sessions, study time, understanding labels, and challenging topics as you learn. Submit any coding, math, binary, or academic question to begin.'}
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={onStartNewSession}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>
                  {language === 'hinglish' ? 'New Learning Session' : 'New Learning Session'}
                </span>
              </button>
            </div>
          </div>
          <div className="lg:col-span-5 relative min-h-56 bg-slate-900">
            <img
              src="/src/assets/images/thinkcode_hero_study_1796455914611.jpg"
              alt="Focused evening study desk with technical notebook"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
          </div>
        </div>
      </div>
    );
  }

  const totalLabels =
    stats.understandingDistribution.UNDERSTOOD +
    stats.understandingDistribution.PARTIALLY_UNDERSTOOD +
    stats.understandingDistribution.NEEDS_PRACTICE;

  const maxChartVal = Math.max(...stats.progressOverTime.map((d) => d.sessions), 1);

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{language === 'hinglish' ? 'Questions Attempted' : 'Questions Attempted'}</span>
            <BookOpen className="w-4 h-4 text-violet-500" />
          </div>
          <div className="font-display font-bold text-2xl text-slate-900 dark:text-white tabular-nums">
            {stats.totalAttempted}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {stats.completedSessions} completed
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{language === 'hinglish' ? 'Topics Practiced' : 'Topics Practiced'}</span>
            <Layers className="w-4 h-4 text-sky-500" />
          </div>
          <div className="font-display font-bold text-2xl text-slate-900 dark:text-white tabular-nums">
            {stats.topicsPracticed}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Across active subjects
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{language === 'hinglish' ? 'Learning Streak' : 'Learning Streak'}</span>
            <Flame className="w-4 h-4 text-amber-500" />
          </div>
          <div className="font-display font-bold text-2xl text-slate-900 dark:text-white tabular-nums">
            {stats.streakDays} {stats.streakDays === 1 ? 'day' : 'days'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Consecutive active days
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{language === 'hinglish' ? 'Study Time' : 'Study Time'}</span>
            <Clock className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="font-display font-bold text-2xl text-slate-900 dark:text-white tabular-nums">
            {formatDuration(stats.totalStudySeconds)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Recorded active practice
          </div>
        </div>
      </div>

      {/* Recommended Next Practice Banner */}
      {stats.recommendedNextPractice && (
        <div className="rounded-xl border border-violet-500/30 bg-violet-600/10 dark:bg-violet-950/25 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="text-xs font-medium text-violet-600 dark:text-violet-400">
              {language === 'hinglish'
                ? 'Recommended Next Practice'
                : 'Recommended Next Practice'}
              {' · '}
              {stats.recommendedNextPractice.subject}
            </div>
            <p className="font-display font-semibold text-base text-slate-900 dark:text-white">
              {language === 'hinglish'
                ? stats.recommendedNextPractice.titleHinglish
                : stats.recommendedNextPractice.titleEn}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onStartNextPractice(
                stats.recommendedNextPractice!.prompt,
                stats.recommendedNextPractice!.subject
              )
            }
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Start Next Practice</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Middle Row: Understanding Distribution + Progress Over Time */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Understanding Distribution */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
            {language === 'hinglish' ? 'Understanding Distribution' : 'Understanding Distribution'}
          </h3>

          {totalLabels === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6">
              Complete a session to generate your first understanding assessment.
            </p>
          ) : (
            <div className="space-y-3">
              {[
                {
                  label: 'UNDERSTOOD',
                  display: 'Understood',
                  count: stats.understandingDistribution.UNDERSTOOD,
                  color: 'bg-emerald-500',
                  textColor: 'text-emerald-600 dark:text-emerald-400',
                },
                {
                  label: 'PARTIALLY_UNDERSTOOD',
                  display: 'Partially Understood',
                  count: stats.understandingDistribution.PARTIALLY_UNDERSTOOD,
                  color: 'bg-amber-500',
                  textColor: 'text-amber-600 dark:text-amber-400',
                },
                {
                  label: 'NEEDS_PRACTICE',
                  display: 'Needs Practice',
                  count: stats.understandingDistribution.NEEDS_PRACTICE,
                  color: 'bg-rose-500',
                  textColor: 'text-rose-600 dark:text-rose-400',
                },
              ].map((item) => {
                const pct = Math.round((item.count / totalLabels) * 100);
                return (
                  <div key={item.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className={`font-medium ${item.textColor}`}>{item.display}</span>
                      <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${item.color}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Progress Over Time */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              {language === 'hinglish' ? 'Progress Over Time' : 'Progress Over Time'}
            </h3>
            <TrendingUp className="w-4 h-4 text-violet-500" />
          </div>

          <div className="overflow-x-auto">
            <svg viewBox="0 0 540 165" className="w-full min-w-[380px] h-40">
              <line x1={32} y1={132} x2={520} y2={132} stroke="#475569" strokeOpacity={0.4} />
              {stats.progressOverTime.map((pt, idx) => {
                const slot = 470 / Math.max(stats.progressOverTime.length, 1);
                const bw = Math.min(28, slot * 0.55);
                const x = 44 + idx * slot;
                const h = Math.max(6, (pt.sessions / maxChartVal) * 105);
                const y = 132 - h;
                return (
                  <g key={pt.date}>
                    <rect x={x} y={y} width={bw} height={h} rx={4} fill="#7C3AED" />
                    <text
                      x={x + bw / 2}
                      y={y - 5}
                      textAnchor="middle"
                      className="fill-slate-400 text-[10px] font-mono"
                    >
                      {pt.sessions}
                    </text>
                    <text
                      x={x + bw / 2}
                      y={148}
                      textAnchor="middle"
                      className="fill-slate-500 text-[9px] font-mono"
                    >
                      {pt.date.slice(5)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Sessions + Challenging Topics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              {language === 'hinglish' ? 'Recent Learning Sessions' : 'Recent Learning Sessions'}
            </h3>
            <button
              type="button"
              onClick={onStartNewSession}
              className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
            >
              + New Session
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {stats.recentSessions.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onOpenSession(s.id)}
                className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors cursor-pointer"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {s.subject} · {s.topic} · Turn {s.currentTurn}/{MAX_LEARNER_TURNS}
                  </div>
                  <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {s.problem}
                  </div>
                </div>
                <div className="shrink-0 text-right space-y-0.5">
                  <div className="text-xs font-medium text-violet-600 dark:text-violet-400 whitespace-nowrap">
                    {s.sessionStatus === 'completed'
                      ? s.understandingLabel?.replace(/_/g, ' ') || 'Completed'
                      : 'Resume'}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {s.createdAt.slice(0, 10)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
            {language === 'hinglish' ? 'Challenging Topics' : 'Most Challenging Topics'}
          </h3>
          {stats.challengingTopics.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              No challenging topic flags recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {stats.challengingTopics.map((t) => (
                <div key={`${t.subject}-${t.topic}`} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {t.topic}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {t.subject}
                    </div>
                  </div>
                  <div className="text-xs font-mono text-amber-600 dark:text-amber-400 shrink-0 tabular-nums">
                    {t.needsPracticeCount}/{t.attempts} flagged
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
