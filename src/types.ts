export type QuestionType = 'MCQ' | 'MSQ' | 'NAT';

export interface NatRange {
  min: number;
  max: number;
}

export interface QuestionSolution {
  concept_tested: string;
  prerequisite: string;
  conceptual_explanation: string;
  step_by_step: string[];
  formula_or_theorem: string;
  calculation_process: string;
  why_correct: string;
  options_analysis: Record<string, string>;
  common_mistakes: string;
  exam_shortcut: string;
  ideal_time_min?: number;
}

export interface Question {
  id: string;
  chapterId: string;
  chapterName: string;
  subChapter: string;
  subject?: string;
  section?: string;
  topic: string;
  sourceGroup: 'chapter' | 'mock';
  type: QuestionType;
  marks: number;
  difficulty: 'Easy' | 'Moderate' | 'Difficult' | string;
  predictionConfidence: string;
  pyqReferences: string[];
  selectionReason: string;
  patternSimilarity: string;
  priorityRankScore?: number | null;
  stemHtml: string;
  diagramSvg: string | null;
  options: Record<'A' | 'B' | 'C' | 'D', string> | null;
  correctAnswer: string | string[] | number;
  natRange: NatRange | null;
  solution: QuestionSolution;
  questionPage: number | null;
  solutionPage: number | null;
  pdfSource: string;
  needsReview: boolean;
  reviewNote: string | null;
}

export interface Chapter {
  id: string;
  name: string;
  shortCode: string;
  sectionNumber: string;
  kind: 'chapter' | 'mock';
  color: string;
  questionCount: number;
  totalMarks: number;
  durationMinutes?: number;
  description: string;
}

export type QuizMode = 'practice' | 'test' | 'revision';
export type RevisionFilter = 'both' | 'bookmarked' | 'incorrect';
export type UserAnswer = string | string[];
export type AppView = 'home' | 'quiz' | 'results' | 'attempts' | 'attempt_review';
export type AttemptStatus = 'in_progress' | 'submitted';

export interface QuizSession {
  id: string;
  mode: QuizMode;
  revisionFilter?: RevisionFilter;
  scopeId: string;
  scopeLabel: string;
  questionIds: string[];
  currentIndex: number;
  answers: Record<string, UserAnswer>;
  submitted: Record<string, boolean>;
  skipped: Record<string, boolean>;
  markedForReview?: Record<string, boolean>;
  responseTimestamps?: Record<string, number>;
  testFinished: boolean;
  elapsedSeconds: number;
  countdownSeconds?: number | null;
  durationSeconds?: number | null;
  view: AppView;
  startedAt?: number;
  submittedAt?: number | null;
  version?: number;
  updatedAt: number;
}

export interface AttemptSummary {
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  score: number | null;
  maxMarks: number;
  accuracy: number;
}

export interface AttemptRecord {
  id: string;
  userId: string;
  scopeId: string;
  scopeLabel: string;
  testCode?: string | null;
  kind?: 'chapter' | 'mock' | 'practice';
  mode: QuizMode;
  revisionFilter?: RevisionFilter;
  status: AttemptStatus;
  questionIds: string[];
  currentIndex: number;
  answers: Record<string, UserAnswer>;
  submitted: Record<string, boolean>;
  skipped: Record<string, boolean>;
  markedForReview: Record<string, boolean>;
  responseTimestamps: Record<string, number>;
  elapsedSeconds: number;
  countdownSeconds: number | null;
  durationSeconds: number | null;
  isLegacyRecovered?: boolean;
  timeRecorded?: boolean;
  version: number;
  startedAt: number;
  updatedAt: number;
  submittedAt: number | null;
  summary?: AttemptSummary;
}

export type SyncStatus = 'synced' | 'syncing' | 'pending_retry' | 'offline';

export interface SyncState {
  status: SyncStatus;
  pendingCount: number;
  lastSyncedAt: number | null;
  lastError: string | null;
}

export interface QuestionAttemptStat {
  lastCorrect: boolean;
  lastAnswer: UserAnswer;
  attempts: number;
  updatedAt: number;
}

export interface GlobalStats {
  attempts: Record<string, QuestionAttemptStat>;
  bookmarks: string[];
}

export interface UserPreferences {
  theme: 'light' | 'dark';
  soundEnabled: boolean;
  fontSize: 'normal' | 'large';
  snowEnabled: boolean;
  lightsEnabled: boolean;
}
