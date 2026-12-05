import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import type { LanguageMode, VisualPayload } from '../types';

interface VisualCanvasProps {
  visual: VisualPayload;
  language: LanguageMode;
}

export const VisualCanvas: React.FC<VisualCanvasProps> = ({ visual, language }) => {
  const steps = visual.steps ?? [];
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setStepIdx(0);
    setPlaying(false);
  }, [visual]);

  useEffect(() => {
    if (!playing || steps.length <= 1) return;
    const timer = setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= steps.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1300);
    return () => clearInterval(timer);
  }, [playing, steps.length]);

  const currentStep = steps[stepIdx];
  const title = language === 'hinglish' ? visual.titleHinglish : visual.titleEn;
  const summary = language === 'hinglish' ? visual.summaryHinglish : visual.summaryEn;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
            {title}
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{summary}</p>
        </div>

        {steps.length > 1 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setStepIdx(0);
              }}
              aria-label="Reset visualization"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setStepIdx((p) => Math.max(0, p - 1));
              }}
              disabled={stepIdx === 0}
              aria-label="Previous step"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium cursor-pointer"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{playing ? 'Pause' : 'Play'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setStepIdx((p) => Math.min(steps.length - 1, p + 1));
              }}
              disabled={stepIdx >= steps.length - 1}
              aria-label="Next step"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 pl-1.5 tabular-nums">
              {stepIdx + 1}/{steps.length}
            </span>
          </div>
        )}
      </div>

      {/* Stage */}
      <div className="p-4 space-y-4">
        {/* Array & Sorting */}
        {(visual.visualType === 'array' || visual.visualType === 'sorting') && currentStep?.arrayValues && (
          <div className="space-y-4">
            {visual.visualType === 'sorting' && (
              <div className="flex items-end justify-center gap-2 h-32 pt-4">
                {currentStep.arrayValues.map((raw, i) => {
                  const num = Number(raw);
                  const maxVal = Math.max(
                    ...currentStep.arrayValues!.map((v) => (Number.isFinite(Number(v)) ? Math.abs(Number(v)) : 10)),
                    1
                  );
                  const pct = Number.isFinite(num) ? Math.max(18, Math.round((Math.abs(num) / maxVal) * 100)) : 50;
                  const isSorted = currentStep.sortedIndices?.includes(i);
                  const isCompare = currentStep.compareIndices?.includes(i);
                  const isHighlight = currentStep.highlightIndices?.includes(i);
                  return (
                    <div key={i} className="flex flex-col items-center gap-1 flex-1 max-w-12">
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full rounded-t-md transition-all duration-300 ${
                          isSorted
                            ? 'bg-emerald-500'
                            : isCompare
                              ? 'bg-amber-500'
                              : isHighlight
                                ? 'bg-violet-500'
                                : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2">
              {currentStep.arrayValues.map((val, i) => {
                const isSorted = currentStep.sortedIndices?.includes(i);
                const isCompare = currentStep.compareIndices?.includes(i);
                const isHighlight = currentStep.highlightIndices?.includes(i);
                const ptrs = (currentStep.pointers ?? []).filter((p) => p.index === i);
                return (
                  <div key={i} className="flex flex-col items-center gap-1">
                    <div
                      className={`min-w-12 h-12 px-2.5 rounded-lg border flex items-center justify-center font-mono text-sm font-semibold tabular-nums transition-colors ${
                        isSorted
                          ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                          : isCompare
                            ? 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300'
                            : isHighlight
                              ? 'bg-violet-500/20 border-violet-500 text-violet-700 dark:text-violet-300'
                              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {val}
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">[{i}]</span>
                    {ptrs.length > 0 && (
                      <span className="font-mono text-[11px] font-semibold text-violet-600 dark:text-violet-400">
                        ↑ {ptrs.map((p) => p.label).join(', ')}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Binary Visualization */}
        {visual.visualType === 'binary' && (
          <div className="space-y-4">
            {currentStep?.binaryBits && (
              <div className="overflow-x-auto">
                <div className="inline-flex gap-1.5 min-w-full justify-center">
                  {currentStep.binaryBits.map((b, idx) => (
                    <div
                      key={idx}
                      className={`w-14 rounded-lg border p-2 text-center transition-colors ${
                        b.active
                          ? 'bg-violet-500/15 border-violet-500'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {b.power}
                      </div>
                      <div className="font-mono text-lg font-bold text-slate-900 dark:text-white my-0.5 tabular-nums">
                        {b.value}
                      </div>
                      <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                        bit {b.bit}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {visual.binaryMeta && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="px-3 py-2 bg-slate-50 dark:bg-slate-900/70 text-xs font-medium text-slate-600 dark:text-slate-300 flex justify-between">
                  <span>{visual.binaryMeta.operationName}</span>
                  <span className="font-mono">
                    {visual.binaryMeta.inputLabel} → {visual.binaryMeta.outputLabel}
                  </span>
                </div>
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {visual.binaryMeta.rows.map((r, i) => (
                    <div key={i} className="px-3 py-2 flex items-center justify-between gap-4 text-xs">
                      <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                        {r.step}
                      </span>
                      <span className="font-mono text-violet-600 dark:text-violet-400 font-semibold tabular-nums">
                        {r.value}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 text-right">
                        {language === 'hinglish' ? r.noteHinglish : r.noteEn}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Linked List */}
        {visual.visualType === 'linked_list' && currentStep?.linkedListNodes && (
          <div className="flex flex-wrap items-center justify-center gap-2 py-2">
            {currentStep.linkedListNodes.map((node, i) => (
              <React.Fragment key={i}>
                <div
                  className={`flex items-center rounded-lg border overflow-hidden font-mono text-xs ${
                    node.active
                      ? 'border-violet-500 bg-violet-500/15 text-violet-700 dark:text-violet-200'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <span className="px-3 py-2 font-semibold">{node.value}</span>
                  <span className="px-2 py-2 border-l border-slate-300 dark:border-slate-700 text-slate-400">
                    {node.nextLabel || 'next'}
                  </span>
                </div>
                {i < currentStep.linkedListNodes!.length - 1 ? (
                  <span className="font-mono text-slate-400">→</span>
                ) : (
                  <span className="font-mono text-xs text-slate-400">→ NULL</span>
                )}
              </React.Fragment>
            ))}
          </div>
        )}

        {/* Stack / Queue */}
        {visual.visualType === 'stack_queue' && currentStep?.stackOrQueueItems && (
          <div className="flex flex-wrap items-center justify-center gap-2 py-2">
            {currentStep.stackOrQueueItems.map((item, i) => (
              <div
                key={i}
                className="px-4 py-2.5 rounded-lg border border-violet-500/40 bg-violet-500/10 font-mono text-xs font-semibold text-violet-700 dark:text-violet-200"
              >
                {item}
              </div>
            ))}
          </div>
        )}

        {/* Memory Diagram */}
        {visual.visualType === 'memory' && currentStep?.memoryRows && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-900/70 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2 font-medium">Scope</th>
                  <th className="px-3 py-2 font-medium">Variable</th>
                  <th className="px-3 py-2 font-medium">Value</th>
                  <th className="px-3 py-2 font-medium text-right">Address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
                {currentStep.memoryRows.map((row, idx) => (
                  <tr
                    key={idx}
                    className={row.changed ? 'bg-violet-500/10' : ''}
                  >
                    <td className="px-3 py-2 text-slate-500 dark:text-slate-400">{row.scope}</td>
                    <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-200">
                      {row.name}
                    </td>
                    <td className="px-3 py-2 text-violet-600 dark:text-violet-300">{row.value}</td>
                    <td className="px-3 py-2 text-right text-slate-400 tabular-nums">
                      {row.address}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Flowchart & Concept Map SVG */}
        {(visual.visualType === 'flowchart' || visual.visualType === 'concept_map') &&
          visual.nodes &&
          visual.nodes.length > 0 && (
            <div className="w-full overflow-x-auto">
              <svg
                viewBox="0 0 640 360"
                className="w-full min-w-[460px] h-64 rounded-lg bg-slate-50 dark:bg-[#0B1021] border border-slate-200 dark:border-slate-800"
              >
                <defs>
                  <marker
                    id="tc-arrow"
                    markerWidth="8"
                    markerHeight="8"
                    refX="7"
                    refY="3.5"
                    orient="auto"
                  >
                    <polygon points="0 0, 8 3.5, 0 7" fill="#8B5CF6" />
                  </marker>
                </defs>
                {(visual.edges ?? []).map((edge, idx) => {
                  const from = visual.nodes!.find((n) => n.id === edge.from);
                  const to = visual.nodes!.find((n) => n.id === edge.to);
                  if (!from || !to) return null;
                  const midX = (from.x + to.x) / 2;
                  const midY = (from.y + to.y) / 2;
                  return (
                    <g key={idx}>
                      <line
                        x1={from.x}
                        y1={from.y}
                        x2={to.x}
                        y2={to.y}
                        stroke="#64748B"
                        strokeWidth="1.5"
                        markerEnd="url(#tc-arrow)"
                      />
                      {edge.label && (
                        <text
                          x={midX}
                          y={midY - 6}
                          textAnchor="middle"
                          className="fill-slate-400 text-[10px] font-mono"
                        >
                          {edge.label}
                        </text>
                      )}
                    </g>
                  );
                })}
                {visual.nodes.map((node) => {
                  const active = currentStep?.activeNodeIds?.includes(node.id);
                  return (
                    <g key={node.id} transform={`translate(${node.x}, ${node.y})`}>
                      <rect
                        x={-68}
                        y={-22}
                        width={136}
                        height={44}
                        rx={node.kind === 'start' || node.kind === 'end' ? 22 : 8}
                        className={
                          active
                            ? 'fill-violet-600 stroke-violet-300'
                            : 'fill-slate-800 stroke-slate-600'
                        }
                        strokeWidth={active ? 2 : 1}
                      />
                      <text
                        x={0}
                        y={node.sublabel ? -2 : 4}
                        textAnchor="middle"
                        className="fill-white text-[11px] font-medium"
                      >
                        {node.label.slice(0, 20)}
                      </text>
                      {node.sublabel && (
                        <text
                          x={0}
                          y={13}
                          textAnchor="middle"
                          className="fill-slate-300 text-[9px]"
                        >
                          {node.sublabel.slice(0, 24)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

        {/* Charts & Math Graphs */}
        {visual.visualType === 'chart' && visual.chartPoints && visual.chartPoints.length > 0 && (
          <VisualChart visual={visual} />
        )}

        {/* Step Caption */}
        {currentStep && (
          <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-xs">
            <div className="font-semibold text-slate-900 dark:text-white">
              {language === 'hinglish' ? currentStep.titleHinglish : currentStep.titleEn}
            </div>
            <div className="text-slate-600 dark:text-slate-300 mt-0.5">
              {language === 'hinglish' ? currentStep.captionHinglish : currentStep.captionEn}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const VisualChart: React.FC<{ visual: VisualPayload }> = ({ visual }) => {
  const points = visual.chartPoints ?? [];
  const kind = visual.chartKind || 'bar';
  const maxY = Math.max(...points.map((p) => Math.abs(p.y)), 1);

  if (kind === 'pie') {
    const total = points.reduce((acc, p) => acc + Math.max(0, p.y), 0) || 1;
    const colors = ['#7C3AED', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#6366F1'];
    let accAngle = 0;

    return (
      <div className="flex flex-wrap items-center justify-center gap-6 py-2">
        <svg viewBox="0 0 120 120" className="w-36 h-36">
          {points.map((pt, idx) => {
            const val = Math.max(0, pt.y);
            const slice = (val / total) * Math.PI * 2;
            const x1 = 60 + 50 * Math.cos(accAngle);
            const y1 = 60 + 50 * Math.sin(accAngle);
            const endAngle = accAngle + slice;
            const x2 = 60 + 50 * Math.cos(endAngle);
            const y2 = 60 + 50 * Math.sin(endAngle);
            const largeArc = slice > Math.PI ? 1 : 0;
            const d = `M 60 60 L ${x1} ${y1} A 50 50 0 ${largeArc} 1 ${x2} ${y2} Z`;
            accAngle = endAngle;
            return <path key={idx} d={d} fill={colors[idx % colors.length]} />;
          })}
        </svg>
        <div className="space-y-1.5 text-xs">
          {points.map((pt, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: colors[idx % colors.length] }}
              />
              <span className="text-slate-700 dark:text-slate-300">{pt.label}</span>
              <span className="font-mono text-slate-500 tabular-nums">{pt.y}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox="0 0 560 220"
        className="w-full min-w-[400px] h-52 rounded-lg bg-slate-50 dark:bg-[#0B1021] border border-slate-200 dark:border-slate-800"
      >
        <line x1={48} y1={20} x2={48} y2={180} stroke="#475569" strokeWidth="1" />
        <line x1={48} y1={180} x2={530} y2={180} stroke="#475569" strokeWidth="1" />
        {kind === 'bar' ? (
          points.map((pt, idx) => {
            const bw = Math.min(44, (460 / points.length) * 0.65);
            const x = 64 + idx * (460 / points.length);
            const h = Math.max(4, (Math.max(0, pt.y) / maxY) * 145);
            const y = 180 - h;
            return (
              <g key={idx}>
                <rect x={x} y={y} width={bw} height={h} rx={4} fill="#8B5CF6" />
                <text
                  x={x + bw / 2}
                  y={196}
                  textAnchor="middle"
                  className="fill-slate-400 text-[10px]"
                >
                  {pt.label.slice(0, 8)}
                </text>
                <text
                  x={x + bw / 2}
                  y={y - 5}
                  textAnchor="middle"
                  className="fill-slate-300 text-[10px] font-mono"
                >
                  {pt.y}
                </text>
              </g>
            );
          })
        ) : (
          <>
            <polyline
              fill="none"
              stroke="#8B5CF6"
              strokeWidth="2.5"
              points={points
                .map((pt, idx) => {
                  const x = 64 + (idx / Math.max(1, points.length - 1)) * 440;
                  const y = 180 - (pt.y / maxY) * 140;
                  return `${x},${y}`;
                })
                .join(' ')}
            />
            {points.map((pt, idx) => {
              const x = 64 + (idx / Math.max(1, points.length - 1)) * 440;
              const y = 180 - (pt.y / maxY) * 140;
              return (
                <g key={idx}>
                  <circle cx={x} cy={y} r={4} fill="#A78BFA" />
                  <text
                    x={x}
                    y={196}
                    textAnchor="middle"
                    className="fill-slate-400 text-[10px]"
                  >
                    {pt.label.slice(0, 7)}
                  </text>
                </g>
              );
            })}
          </>
        )}
      </svg>
    </div>
  );
};
