import React, { useState } from 'react';
import { ArrowRight, Binary, BookOpen, Calculator, Code2, Cpu, GraduationCap } from 'lucide-react';
import { MAX_LEARNER_TURNS, type LanguageMode, type LearningSession } from '../types';

interface StudyViewProps {
  sessions: LearningSession[];
  language: LanguageMode;
  onStartPractice: (prompt: string, subject: string) => void;
  onOpenSession: (sessionId: string) => void;
}

const SUBJECT_TRACKS = [
  {
    id: 'programming',
    title: 'Programming Languages',
    icon: Code2,
    topics: [
      {
        name: 'Python Loops & Lists',
        prompt:
          'Write a Python function that removes duplicate elements from a list while preserving the original order.',
      },
      {
        name: 'JavaScript Closures & Async',
        prompt:
          'Explain why a var loop inside setTimeout prints the final index, and how let or closures change the behavior.',
      },
      {
        name: 'C++ Pointers & References',
        prompt:
          'Explain the difference between passing an integer by value, by reference, and by pointer in C++.',
      },
      {
        name: 'SQL Joins & Grouping',
        prompt:
          'Write a SQL query to count how many orders each customer placed, including customers with zero orders.',
      },
    ],
  },
  {
    id: 'cs',
    title: 'Computer Science',
    icon: Cpu,
    topics: [
      {
        name: 'Data Structures & Algorithms',
        prompt:
          'Given a sorted array [2, 5, 8, 12, 16, 23, 38], trace how Binary Search locates 23 and state its time complexity.',
      },
      {
        name: 'OOP Concepts',
        prompt:
          'How does runtime polymorphism (method overriding) differ from compile-time polymorphism (method overloading)?',
      },
      {
        name: 'DBMS Normalization',
        prompt:
          'A student_courses table stores (student_id, student_name, course_id, instructor_name). Why does this violate 2NF and how do we decompose it?',
      },
      {
        name: 'Operating Systems Deadlocks',
        prompt:
          'What are the four Coffman conditions required for a deadlock in an operating system?',
      },
    ],
  },
  {
    id: 'binary',
    title: 'Binary & Number Systems',
    icon: Binary,
    topics: [
      {
        name: 'Decimal to Binary & Hex',
        prompt: 'Convert the decimal number 173 into binary and hexadecimal step by step.',
      },
      {
        name: "Two's Complement",
        prompt: "Represent -29 in 8-bit two's complement binary notation.",
      },
      {
        name: 'Binary Addition & Subtraction',
        prompt: 'Perform binary addition: 101101 + 11011 and verify the result in decimal.',
      },
      {
        name: 'Bitwise Operations',
        prompt: 'What is the result of (12 & 10) | (5 ^ 3) in 4-bit binary?',
      },
    ],
  },
  {
    id: 'math',
    title: 'Mathematics',
    icon: Calculator,
    topics: [
      {
        name: 'Algebra & Quadratics',
        prompt: 'Solve the quadratic equation 3x² - 11x + 6 = 0 by factoring and verify the roots.',
      },
      {
        name: 'Calculus Derivatives',
        prompt: 'Find the derivative of f(x) = (2x + 1)³ · sin(x) using chain and product rules.',
      },
      {
        name: 'Probability & Bayes',
        prompt:
          'A bag has 4 red and 6 blue balls. Two balls are drawn without replacement. What is the probability both are red?',
      },
      {
        name: 'Linear Algebra Eigenvalues',
        prompt: 'Find the eigenvalues of the 2x2 matrix [[4, 1], [2, 3]].',
      },
    ],
  },
  {
    id: 'academics',
    title: 'Physics, Chemistry, Biology & English',
    icon: GraduationCap,
    topics: [
      {
        name: 'Physics Kinematics',
        prompt:
          'A ball is thrown vertically upward at 20 m/s (g = 10 m/s²). Calculate maximum height and total time in air.',
      },
      {
        name: 'Chemistry Stoichiometry',
        prompt:
          'Balance the equation Fe + O2 -> Fe2O3 and find moles of Fe2O3 formed from 4 moles of Fe.',
      },
      {
        name: 'Biology Cellular Respiration',
        prompt:
          'Compare aerobic respiration and anaerobic fermentation in terms of oxygen use and ATP yield.',
      },
      {
        name: 'English Active & Passive Voice',
        prompt:
          'Rewrite "The committee will announce the scholarship results tomorrow" into passive voice and explain the tense shift.',
      },
    ],
  },
];

export const StudyView: React.FC<StudyViewProps> = ({
  sessions,
  language,
  onStartPractice,
  onOpenSession,
}) => {
  const [selectedTrack, setSelectedTrack] = useState<string>('all');

  const visibleTracks =
    selectedTrack === 'all'
      ? SUBJECT_TRACKS
      : SUBJECT_TRACKS.filter((t) => t.id === selectedTrack);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
            {language === 'hinglish' ? 'Study Curriculum & Concept Library' : 'Study Curriculum & Concept Library'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {language === 'hinglish'
              ? 'Kisi bhi subject par click karke guided Socratic practice shuru karein ya apne purane Concept Cards revise karein.'
              : 'Launch guided Socratic practice across Programming, CS, Math, Binary, and Academics, or revisit your saved Concept Cards.'}
          </p>
        </div>

        {/* Interactive Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSelectedTrack('all')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedTrack === 'all'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            All Subjects
          </button>
          {SUBJECT_TRACKS.map((tr) => (
            <button
              key={tr.id}
              type="button"
              onClick={() => setSelectedTrack(tr.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedTrack === tr.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tr.title.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      {/* Subject Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {visibleTracks.map((track) => {
          const Icon = track.icon;
          return (
            <div
              key={track.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4"
            >
              <div className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 text-violet-500" />
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                  {track.title}
                </h3>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {track.topics.map((topic) => (
                  <button
                    key={topic.name}
                    type="button"
                    onClick={() => onStartPractice(topic.prompt, track.title)}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left group cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                        {topic.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {topic.prompt}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-violet-500 shrink-0 transition-transform group-hover:translate-x-0.5" />
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Saved Concept Cards / Past Sessions */}
      {sessions.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-violet-500" />
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              {language === 'hinglish' ? 'Your Concept Card Archive' : 'Your Concept Card Archive'}
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {sessions.slice(0, 9).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onOpenSession(s.id)}
                className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-violet-500/40 text-left space-y-1.5 transition-colors cursor-pointer"
              >
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {s.subject} · {s.topic}
                </div>
                <div className="text-sm font-medium text-slate-900 dark:text-white line-clamp-2">
                  {s.problem}
                </div>
                <div className="text-xs font-medium text-violet-600 dark:text-violet-400 pt-1">
                  {s.sessionStatus === 'completed'
                    ? s.understandingLabel?.replace(/_/g, ' ') || 'Review Card'
                    : `Continue (${s.currentTurn}/${MAX_LEARNER_TURNS} turns)`}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
