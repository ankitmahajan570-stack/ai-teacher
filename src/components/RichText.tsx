import React from 'react';
import katex from 'katex';

interface RichTextProps {
  text: string;
  className?: string;
}

function renderKatexSpan(expr: string, displayMode: boolean, key: string): React.ReactNode {
  try {
    const html = katex.renderToString(expr, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
    return (
      <span
        key={key}
        className={displayMode ? 'block my-2 overflow-x-auto py-1' : 'inline-block align-middle'}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  } catch {
    return (
      <code key={key} className="font-mono text-xs px-1 py-0.5 rounded bg-slate-800/40">
        {expr}
      </code>
    );
  }
}

function renderInlineTokens(line: string, lineKey: string): React.ReactNode[] {
  // Tokenize $$...$$, $...$, `...`, **...**
  const pattern = /(\$\$[^$]+\$\$|\$[^$\n]+\$|`[^`\n]+`|\*\*[^*\n]+\*\*)/g;
  const parts = line.split(pattern);

  return parts.map((part, idx) => {
    const key = `${lineKey}-${idx}`;
    if (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) {
      return renderKatexSpan(part.slice(2, -2).trim(), true, key);
    }
    if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      return renderKatexSpan(part.slice(1, -1).trim(), false, key);
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={key}
          className="font-mono text-[0.86em] px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800/90 text-violet-700 dark:text-violet-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

export const RichText: React.FC<RichTextProps> = ({ text, className = '' }) => {
  const lines = text.split('\n');

  return (
    <div className={`space-y-1.5 leading-relaxed ${className}`}>
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={`empty-${idx}`} className="h-1.5" />;
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
          return (
            <div key={`li-${idx}`} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500/80" />
              <div className="flex-1">{renderInlineTokens(trimmed.slice(2), `l-${idx}`)}</div>
            </div>
          );
        }
        const numberedMatch = /^(\d+)\.\s+(.+)$/.exec(trimmed);
        if (numberedMatch) {
          return (
            <div key={`ol-${idx}`} className="flex items-start gap-2 pl-1">
              <span className="font-mono text-xs mt-0.5 font-semibold text-violet-600 dark:text-violet-400 tabular-nums">
                {numberedMatch[1]}.
              </span>
              <div className="flex-1">{renderInlineTokens(numberedMatch[2], `l-${idx}`)}</div>
            </div>
          );
        }
        return <p key={`p-${idx}`}>{renderInlineTokens(line, `l-${idx}`)}</p>;
      })}
    </div>
  );
};
