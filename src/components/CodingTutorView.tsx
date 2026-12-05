import React, { useState } from 'react';
import { Code2, Sparkles } from 'lucide-react';
import { createSession } from '../lib/api';
import type { LanguageMode, LearningSession } from '../types';
import { CodeEditor, PROGRAMMING_LANGUAGES } from './CodeEditor';
import { SocraticSessionView } from './SocraticSessionView';

interface CodingTutorViewProps {
  activeSession: LearningSession | null;
  language: LanguageMode;
  onSessionCreated: (session: LearningSession) => void;
  onSessionChange: (session: LearningSession) => void;
  onClearSession: () => void;
  onStartNextPractice: (prompt: string, subject: string) => void;
  onNotify: (msg: string, type?: 'info' | 'error' | 'success') => void;
}

const CODING_STARTERS = [
  {
    lang: 'Python',
    prompt:
      'Write a Python function to find the second largest distinct number in a list without sorting the entire list.',
    starter: 'def second_largest(nums):\n    # Write your initial idea here\n    pass\n',
  },
  {
    lang: 'JavaScript',
    prompt:
      'Write a JavaScript function that checks if a string is a valid palindrome ignoring spaces and punctuation.',
    starter: 'function isPalindrome(str) {\n  // Try your approach\n  console.log(str);\n}\n\nisPalindrome("A man, a plan, a canal: Panama");',
  },
  {
    lang: 'C++',
    prompt:
      'In C++, implement binary search on a sorted vector<int> to return the index of target or -1.',
    starter: '#include <vector>\nusing namespace std;\n\nint binarySearch(const vector<int>& arr, int target) {\n    // Your attempt\n    return -1;\n}',
  },
  {
    lang: 'SQL',
    prompt:
      'Write a SQL query to find the top 3 customers by total order amount from tables customers(id, name) and orders(id, customer_id, amount).',
    starter: 'SELECT c.name\nFROM customers c\n-- Complete your join and aggregation\n;',
  },
];

export const CodingTutorView: React.FC<CodingTutorViewProps> = ({
  activeSession,
  language,
  onSessionCreated,
  onSessionChange,
  onClearSession,
  onStartNextPractice,
  onNotify,
}) => {
  const [selectedLang, setSelectedLang] = useState<string>('Python');
  const [problemPrompt, setProblemPrompt] = useState('');
  const [scratchCode, setScratchCode] = useState(
    '# Test or draft your code here before or during your Socratic session\n'
  );
  const [submitting, setSubmitting] = useState(false);

  const handleLaunchCodingSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!problemPrompt.trim()) {
      onNotify(
        language === 'hinglish'
          ? 'Coding problem description likhein.'
          : 'Please describe the coding problem you want to solve.',
        'error'
      );
      return;
    }

    setSubmitting(true);
    try {
      const combined = scratchCode.trim()
        ? `[Language: ${selectedLang}]\n${problemPrompt.trim()}\n\nCurrent Draft Code:\n\`\`\`\n${scratchCode}\n\`\`\``
        : `[Language: ${selectedLang}]\n${problemPrompt.trim()}`;

      const session = await createSession({
        question: combined,
        mode: 'coding',
        subject: `Programming (${selectedLang})`,
      });
      onSessionCreated(session);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not start coding session.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (activeSession && activeSession.mode === 'coding') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Strict Coding Tutor Mode · No full code revealed until Show Solution or Turn 3
          </span>
          <button
            type="button"
            onClick={onClearSession}
            className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
          >
            + New Coding Problem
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
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
          {language === 'hinglish' ? 'Strict Coding Tutor Workspace' : 'Strict Coding Tutor Workspace'}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {language === 'hinglish'
            ? 'Yahan aapko seedha copy-paste code nahi milega. Pehle apna logic aur draft code try karein, sandbox mein run karein, aur progressive hints ke saath seekhein.'
            : 'Practice programming across 17+ languages with syntax highlighting, safe sandbox execution, and Socratic debugging that teaches reasoning before revealing solutions.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form
          onSubmit={handleLaunchCodingSession}
          className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Code2 className="w-4 h-4 text-violet-500" />
            <span>Define Coding Problem</span>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="coding-lang-select"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Programming Language
            </label>
            <select
              id="coding-lang-select"
              value={selectedLang}
              onChange={(e) => setSelectedLang(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
            >
              {PROGRAMMING_LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="coding-problem-text"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Problem Statement or Error to Debug
            </label>
            <textarea
              id="coding-problem-text"
              rows={5}
              value={problemPrompt}
              onChange={(e) => setProblemPrompt(e.target.value)}
              placeholder="Paste the programming prompt, algorithm question, or bug you are stuck on..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 p-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>{submitting ? 'Preparing Tutor...' : 'Start Socratic Coding Session'}</span>
          </button>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Quick Practice Prompts
            </div>
            <div className="space-y-1.5">
              {CODING_STARTERS.map((item) => (
                <button
                  key={item.lang}
                  type="button"
                  onClick={() => {
                    setSelectedLang(item.lang);
                    setProblemPrompt(item.prompt);
                    setScratchCode(item.starter);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/60 text-xs transition-colors cursor-pointer"
                >
                  <span className="font-mono font-semibold text-violet-600 dark:text-violet-400">
                    {item.lang}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400"> · </span>
                  <span className="text-slate-700 dark:text-slate-300">{item.prompt}</span>
                </button>
              ))}
            </div>
          </div>
        </form>

        <div className="lg:col-span-7 space-y-2">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Interactive Sandbox Editor
          </div>
          <CodeEditor
            code={scratchCode}
            onChange={setScratchCode}
            language={selectedLang}
            onLanguageChange={setSelectedLang}
          />
        </div>
      </div>
    </div>
  );
};
