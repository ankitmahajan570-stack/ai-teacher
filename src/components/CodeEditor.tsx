import React, { useMemo, useRef, useState } from 'react';
import Prism from 'prismjs';
import 'prismjs/components/prism-clike';
import 'prismjs/components/prism-c';
import 'prismjs/components/prism-cpp';
import 'prismjs/components/prism-java';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-javascript';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-jsx';
import 'prismjs/components/prism-tsx';
import 'prismjs/components/prism-css';
import 'prismjs/components/prism-markup-templating';
import 'prismjs/components/prism-php';
import 'prismjs/components/prism-sql';
import 'prismjs/components/prism-go';
import 'prismjs/components/prism-rust';
import 'prismjs/components/prism-kotlin';
import 'prismjs/components/prism-swift';
import 'prismjs/components/prism-csharp';
import 'prismjs/components/prism-ruby';
import { Check, Copy, Play, Sparkles, Terminal } from 'lucide-react';
import { runOrFormatCode } from '../lib/api';

export const PROGRAMMING_LANGUAGES = [
  'Python',
  'JavaScript',
  'TypeScript',
  'Java',
  'C++',
  'C',
  'HTML',
  'CSS',
  'React',
  'SQL',
  'PHP',
  'Go',
  'Rust',
  'Kotlin',
  'Swift',
  'C#',
  'Ruby',
] as const;

function mapLanguageToPrism(language: string): string {
  const lower = language.toLowerCase();
  if (lower.includes('python') || lower === 'py') return 'python';
  if (lower.includes('typescript') || lower === 'ts') return 'typescript';
  if (lower.includes('react') || lower === 'jsx' || lower === 'tsx') return 'tsx';
  if (lower.includes('javascript') || lower === 'js') return 'javascript';
  if (lower === 'c++' || lower === 'cpp') return 'cpp';
  if (lower === 'c') return 'c';
  if (lower === 'java') return 'java';
  if (lower === 'html') return 'markup';
  if (lower === 'css') return 'css';
  if (lower === 'php') return 'php';
  if (lower === 'sql') return 'sql';
  if (lower === 'go' || lower === 'golang') return 'go';
  if (lower === 'rust') return 'rust';
  if (lower === 'kotlin') return 'kotlin';
  if (lower === 'swift') return 'swift';
  if (lower === 'c#' || lower === 'csharp') return 'csharp';
  if (lower === 'ruby') return 'ruby';
  return 'javascript';
}

interface CodeBlockProps {
  code: string;
  language: string;
  title?: string;
}

export const HighlightedCodeBlock: React.FC<CodeBlockProps> = ({ code, language, title }) => {
  const [copied, setCopied] = useState(false);

  const highlightedHtml = useMemo(() => {
    const prismLang = mapLanguageToPrism(language);
    const grammar = Prism.languages[prismLang] || Prism.languages.javascript;
    return Prism.highlight(code, grammar, prismLang);
  }, [code, language]);

  const handleCopy = () => {
    navigator.clipboard.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#0B1021] text-slate-100 overflow-hidden">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-800 bg-slate-900/70">
        <span className="font-mono text-xs text-slate-400">
          {title ? `${title} · ${language}` : language}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white px-2 py-1 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-xs sm:text-[13px] leading-6 font-mono">
        <code dangerouslySetInnerHTML={{ __html: highlightedHtml }} />
      </pre>
    </div>
  );
};

interface CodeEditorProps {
  code: string;
  onChange: (next: string) => void;
  language: string;
  onLanguageChange?: (lang: string) => void;
  readOnly?: boolean;
  compact?: boolean;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({
  code,
  onChange,
  language,
  onLanguageChange,
  readOnly = false,
  compact = false,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const preRef = useRef<HTMLPreElement | null>(null);
  const [running, setRunning] = useState(false);
  const [formatting, setFormatting] = useState(false);
  const [sampleInput, setSampleInput] = useState('');
  const [runResult, setRunResult] = useState<{
    runtimeType: 'sandbox' | 'simulated-trace' | 'formatted';
    stdout: string[];
    returnValue: string | null;
    error: string | null;
    executionMs: number;
  } | null>(null);

  const highlightedHtml = useMemo(() => {
    const prismLang = mapLanguageToPrism(language);
    const grammar = Prism.languages[prismLang] || Prism.languages.javascript;
    return Prism.highlight(code || ' ', grammar, prismLang) + '\n';
  }, [code, language]);

  const lineCount = Math.max(1, code.split('\n').length);

  const syncScroll = () => {
    if (textareaRef.current && preRef.current) {
      preRef.current.scrollTop = textareaRef.current.scrollTop;
      preRef.current.scrollLeft = textareaRef.current.scrollLeft;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = code.substring(0, start) + '  ' + code.substring(end);
      onChange(next);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = textareaRef.current.selectionEnd = start + 2;
        }
      });
    }
  };

  const handleRun = async () => {
    if (!code.trim() || running) return;
    setRunning(true);
    try {
      const res = await runOrFormatCode({
        language,
        code,
        sampleInput,
        action: 'run',
      });
      setRunResult(res);
    } catch (err) {
      setRunResult({
        runtimeType: 'sandbox',
        stdout: [],
        returnValue: null,
        error: err instanceof Error ? err.message : 'Execution failed',
        executionMs: 0,
      });
    } finally {
      setRunning(false);
    }
  };

  const handleFormat = async () => {
    if (!code.trim() || formatting) return;
    setFormatting(true);
    try {
      const res = await runOrFormatCode({
        language,
        code,
        action: 'format',
      });
      if (res.formattedCode) {
        onChange(res.formattedCode);
      }
    } catch {
      // Keep original code if formatting fails
    } finally {
      setFormatting(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#0B1021] text-slate-100 overflow-hidden flex flex-col">
      {/* Editor Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-800 bg-slate-900/75">
        <div className="flex items-center gap-2">
          {onLanguageChange ? (
            <select
              aria-label="Programming language"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value)}
              className="bg-slate-800 text-slate-100 text-xs font-medium rounded-lg px-2.5 py-1.5 border border-slate-700 focus:outline-none focus:ring-2 focus:ring-violet-500"
            >
              {PROGRAMMING_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          ) : (
            <span className="font-mono text-xs text-slate-300 px-1">{language}</span>
          )}
          <span className="text-xs text-slate-400 tabular-nums hidden sm:inline">
            {lineCount} {lineCount === 1 ? 'line' : 'lines'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!readOnly && (
            <button
              type="button"
              onClick={handleFormat}
              disabled={formatting || !code.trim()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700/70 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-violet-400" />
              <span>{formatting ? 'Formatting...' : 'Format'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleRun}
            disabled={running || !code.trim()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-violet-600 hover:bg-violet-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{running ? 'Running...' : language === 'JavaScript' ? 'Run Sandbox' : 'Trace Output'}</span>
          </button>
        </div>
      </div>

      {/* Code Surface */}
      <div className={`relative flex ${compact ? 'h-56' : 'h-80'} font-mono text-[13px] leading-6 overflow-hidden`}>
        <div
          aria-hidden="true"
          className="select-none py-3 px-2.5 text-right text-slate-600 bg-slate-950/40 border-r border-slate-800/70 w-10 shrink-0 tabular-nums overflow-hidden"
        >
          {Array.from({ length: lineCount }).map((_, idx) => (
            <div key={idx}>{idx + 1}</div>
          ))}
        </div>

        <div className="relative flex-1 overflow-hidden">
          <pre
            ref={preRef}
            aria-hidden="true"
            className="absolute inset-0 m-0 p-3 overflow-auto pointer-events-none whitespace-pre"
            dangerouslySetInnerHTML={{ __html: highlightedHtml }}
          />
          <textarea
            ref={textareaRef}
            value={code}
            readOnly={readOnly}
            onChange={(e) => onChange(e.target.value)}
            onScroll={syncScroll}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            placeholder={`Write your ${language} attempt here...`}
            className="relative z-10 w-full h-full p-3 bg-transparent text-transparent caret-violet-300 resize-none focus:outline-none whitespace-pre overflow-auto placeholder:text-slate-600"
          />
        </div>
      </div>

      {/* Sample input row for non-JS tracing */}
      {language !== 'JavaScript' && (
        <div className="px-3.5 py-2 border-t border-slate-800 bg-slate-900/50 flex items-center gap-2">
          <span className="text-xs text-slate-400 whitespace-nowrap">Sample input:</span>
          <input
            type="text"
            value={sampleInput}
            onChange={(e) => setSampleInput(e.target.value)}
            placeholder="Optional stdin values (e.g. 5, [2, 7, 11])"
            className="flex-1 bg-slate-950/60 border border-slate-800 rounded-md px-2.5 py-1 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
          />
        </div>
      )}

      {/* Output Console */}
      {runResult && (
        <div className="border-t border-slate-800 bg-slate-950/80 p-3 text-xs font-mono space-y-1.5 max-h-40 overflow-y-auto">
          <div className="flex items-center justify-between text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-violet-400" />
              <span>
                {runResult.runtimeType === 'sandbox'
                  ? `Sandboxed JS Runtime · ${runResult.executionMs}ms`
                  : 'Static Execution Trace'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setRunResult(null)}
              className="text-slate-500 hover:text-slate-300 cursor-pointer"
            >
              Clear
            </button>
          </div>
          {runResult.stdout.length > 0 && (
            <div className="text-emerald-300 whitespace-pre-wrap">
              {runResult.stdout.join('\n')}
            </div>
          )}
          {runResult.returnValue !== null && (
            <div className="text-sky-300">Return: {runResult.returnValue}</div>
          )}
          {runResult.error && <div className="text-rose-400">{runResult.error}</div>}
          {runResult.stdout.length === 0 && !runResult.error && runResult.returnValue === null && (
            <div className="text-slate-500">Program completed with no stdout output.</div>
          )}
        </div>
      )}
    </div>
  );
};
