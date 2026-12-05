export const MAX_LEARNER_TURNS = 20;

export type LanguageMode = 'en' | 'hinglish';
export type ThemeMode = 'dark' | 'light';
export type SessionMode = 'general' | 'coding' | 'study';
export type SessionStatus = 'ready' | 'in_progress' | 'completed';
export type UnderstandingLabel = 'UNDERSTOOD' | 'PARTIALLY_UNDERSTOOD' | 'NEEDS_PRACTICE';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  preferredLanguage: LanguageMode;
  createdAt: string;
}

export interface ConceptCardPublic {
  problemStatement: string;
  subject: string;
  topic: string;
  programmingLanguage: string | null;
  requiredConcepts: string[];
  learningObjectiveEn: string;
  learningObjectiveHinglish: string;
  importantRulesOrFormulas: string[];
  relevantExamples: string[];
  sourceBoundaries: string;
}

export interface CodingSolutionDetails {
  language: string;
  algorithmStepsEn: string[];
  algorithmStepsHinglish: string[];
  completeCode: string;
  lineByLineEn: { lineRange: string; explanation: string }[];
  lineByLineHinglish: { lineRange: string; explanation: string }[];
  variablesAndFunctionsEn: string[];
  variablesAndFunctionsHinglish: string[];
  syntaxNotesEn: string[];
  syntaxNotesHinglish: string[];
  sampleInput: string;
  sampleOutput: string;
  timeComplexity: string;
  spaceComplexity: string;
}

export interface ConceptCardFull extends ConceptCardPublic {
  expectedReasoning: string;
  correctSolution: string;
  commonMistakesEn: string[];
  commonMistakesHinglish: string[];
  solutionExplanationEn: string;
  solutionExplanationHinglish: string;
  codingDetails: CodingSolutionDetails | null;
}

export interface VisualStep {
  titleEn: string;
  titleHinglish: string;
  captionEn: string;
  captionHinglish: string;
  arrayValues?: (string | number)[];
  highlightIndices?: number[];
  compareIndices?: number[];
  sortedIndices?: number[];
  pointers?: { label: string; index: number }[];
  stackOrQueueItems?: string[];
  linkedListNodes?: { value: string; nextLabel?: string; active?: boolean }[];
  memoryRows?: { scope: string; name: string; value: string; address: string; changed?: boolean }[];
  activeNodeIds?: string[];
  binaryBits?: { bit: number; power: string; value: number; active?: boolean }[];
}

export interface VisualPayload {
  visualType:
    | 'array'
    | 'sorting'
    | 'binary'
    | 'flowchart'
    | 'concept_map'
    | 'linked_list'
    | 'stack_queue'
    | 'memory'
    | 'chart';
  titleEn: string;
  titleHinglish: string;
  summaryEn: string;
  summaryHinglish: string;
  steps?: VisualStep[];
  nodes?: { id: string; label: string; sublabel?: string; x: number; y: number; kind?: 'start' | 'process' | 'decision' | 'end' }[];
  edges?: { from: string; to: string; label?: string }[];
  chartKind?: 'bar' | 'line' | 'pie' | 'math_graph';
  chartXLabel?: string;
  chartYLabel?: string;
  chartPoints?: { label: string; x?: number; y: number }[];
  binaryMeta?: {
    inputLabel: string;
    outputLabel: string;
    operationName: string;
    rows: { step: string; value: string; noteEn: string; noteHinglish: string }[];
  };
}

export interface SessionMessage {
  id: string;
  sessionId: string;
  role: 'system' | 'tutor' | 'student';
  kind:
    | 'overview'
    | 'prompt_attempt'
    | 'attempt'
    | 'hint1'
    | 'hint2'
    | 'clarification'
    | 'solution'
    | 'assessment'
    | 'visual'
    | 'notice';
  contentEn: string;
  contentHinglish: string;
  codeSnippet: string | null;
  visualData: VisualPayload | null;
  createdAt: string;
}

export interface LearningSession {
  id: string;
  userId: string;
  mode: SessionMode;
  subject: string;
  topic: string;
  programmingLanguage: string | null;
  problem: string;
  sourceType: 'text' | 'image' | 'pdf' | 'voice';
  attachmentName: string | null;
  attachmentMime: string | null;
  attachmentUrl: string | null;
  conceptCard: ConceptCardPublic;
  revealedConceptCard: ConceptCardFull | null;
  currentTurn: number;
  hintsUsed: number;
  clarificationUsed: number;
  sessionStatus: SessionStatus;
  understandingLabel: UnderstandingLabel | null;
  assessmentExplanationEn: string | null;
  assessmentExplanationHinglish: string | null;
  nextStepEn: string | null;
  nextStepHinglish: string | null;
  nextPracticePrompt: string | null;
  solutionRevealed: boolean;
  studySeconds: number;
  messages: SessionMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface DashboardStats {
  totalAttempted: number;
  completedSessions: number;
  topicsPracticed: number;
  streakDays: number;
  totalStudySeconds: number;
  understandingDistribution: {
    UNDERSTOOD: number;
    PARTIALLY_UNDERSTOOD: number;
    NEEDS_PRACTICE: number;
  };
  challengingTopics: {
    topic: string;
    subject: string;
    attempts: number;
    needsPracticeCount: number;
  }[];
  progressOverTime: {
    date: string;
    sessions: number;
    understood: number;
  }[];
  recentSessions: {
    id: string;
    subject: string;
    topic: string;
    problem: string;
    mode: SessionMode;
    sessionStatus: SessionStatus;
    currentTurn: number;
    understandingLabel: UnderstandingLabel | null;
    createdAt: string;
  }[];
  recommendedNextPractice: {
    titleEn: string;
    titleHinglish: string;
    prompt: string;
    subject: string;
    topic: string;
  } | null;
}
