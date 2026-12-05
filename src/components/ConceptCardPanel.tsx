import React, { useState } from 'react';
import { ChevronDown, ChevronUp, BookOpen, ShieldCheck } from 'lucide-react';
import type { ConceptCardFull, ConceptCardPublic, LanguageMode } from '../types';
import { RichText } from './RichText';

interface ConceptCardPanelProps {
  conceptCard: ConceptCardPublic;
  revealedCard: ConceptCardFull | null;
  language: LanguageMode;
}

export const ConceptCardPanel: React.FC<ConceptCardPanelProps> = ({
  conceptCard,
  revealedCard,
  language,
}) => {
  const [expanded, setExpanded] = useState(true);
  const objective =
    language === 'hinglish'
      ? conceptCard.learningObjectiveHinglish
      : conceptCard.learningObjectiveEn;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left border-b border-slate-200 dark:border-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <BookOpen className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
          <div className="min-w-0">
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white truncate">
              {language === 'hinglish' ? 'Concept Card (Source of Truth)' : 'Concept Card'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {conceptCard.subject} · {conceptCard.topic}
              {conceptCard.programmingLanguage ? ` · ${conceptCard.programmingLanguage}` : ''}
            </p>
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="p-4 space-y-4 text-xs sm:text-sm">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              {language === 'hinglish' ? 'Learning Objective' : 'Learning Objective'}
            </div>
            <p className="text-slate-800 dark:text-slate-200 leading-relaxed">{objective}</p>
          </div>

          {conceptCard.requiredConcepts.length > 0 && (
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                {language === 'hinglish' ? 'Required Concepts' : 'Required Concepts'}
              </div>
              <p className="text-slate-700 dark:text-slate-300">
                {conceptCard.requiredConcepts.join(' · ')}
              </p>
            </div>
          )}

          {conceptCard.importantRulesOrFormulas.length > 0 && (
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                {language === 'hinglish' ? 'Key Rules & Formulas' : 'Important Rules & Formulas'}
              </div>
              <div className="space-y-1 text-slate-700 dark:text-slate-300">
                {conceptCard.importantRulesOrFormulas.map((rule, idx) => (
                  <RichText key={idx} text={`- ${rule}`} className="text-xs" />
                ))}
              </div>
            </div>
          )}

          {conceptCard.relevantExamples.length > 0 && (
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                {language === 'hinglish' ? 'Examples' : 'Relevant Examples'}
              </div>
              <div className="space-y-1 text-slate-700 dark:text-slate-300">
                {conceptCard.relevantExamples.map((ex, idx) => (
                  <RichText key={idx} text={`- ${ex}`} className="text-xs" />
                ))}
              </div>
            </div>
          )}

          {revealedCard && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div>
                <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400 mb-1">
                  {language === 'hinglish' ? 'Expected Reasoning' : 'Expected Reasoning'}
                </div>
                <RichText
                  text={revealedCard.expectedReasoning}
                  className="text-xs text-slate-700 dark:text-slate-300"
                />
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-violet-500 shrink-0 mt-0.5" />
            <span>{conceptCard.sourceBoundaries}</span>
          </div>
        </div>
      )}
    </div>
  );
};
