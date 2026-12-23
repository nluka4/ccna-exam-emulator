import { CcnaDomain, ExamMode, ExamStatus } from '../types';

export type DeviceKind = 'router' | 'switch' | 'host' | 'server' | 'cloud';
export type DeviceAccess = 'full' | 'readonly' | 'none';

export interface LabCatalogItem {
  id: string;
  exam: string | null;
  number: number | null;
  title: string;
  domain: CcnaDomain | null;
  domainLabel: string | null;
  tags: string[];
  topic: { dayNumber: number; name: string } | null;
  estimatedMinutes: number | null;
  taskCount: number;
  deviceCount: number;
  ready: boolean;
  unavailableReason: string | null;
  attempts: number;
  bestFraction: number | null;
  latestFraction: number | null;
  latestSessionId: string | null;
  timeSeconds: number;
  activeSessionId: string | null;
  status: 'NEW' | 'IN_PROGRESS' | 'MISSED' | 'COMPLETED';
}

export interface TopologyNode { id: string; x: number; y: number; label: string; note: string | null; icon: DeviceKind; access: DeviceAccess }
export interface TopologyLink { a: string; b: string; aPort: string | null; bPort: string | null }
export interface LabTopology {
  width: number;
  height: number;
  nodes: TopologyNode[];
  links: TopologyLink[];
  areas: Array<{ label: string; x: number; y: number; rx: number; ry: number }>;
  decorations: Array<{ kind: 'cloud' | 'stub' | 'host'; x: number; y: number; label?: string; to?: string }>;
}
export interface LabTask { id: string; text: string; items?: string[] }
export interface LabContent {
  title: string;
  intro: string[];
  tasks: LabTask[];
  closing: string[];
  rules: string[];
  tables: Array<{ title: string; headers: string[]; rows: string[][] }>;
  estimatedMinutes: number;
  topology: LabTopology;
}

export interface LabConsole { id: string; label: string; kind: DeviceKind; access: DeviceAccess; prompt: string; secret: boolean }
export interface ConsoleEntry { sequence: number; device: string; prompt: string; input: string; output: string; clear: boolean }

export interface LabCheck { passed: boolean; label: string; required: string; actual: string }
export interface LabObjectiveResult { id: string; task: string; title: string; weight: number; earned: number; passed: boolean; checks: LabCheck[] }
export interface LabGrade { attempted: boolean; fraction: number; earnedPoints: number; totalPoints: number; complete: boolean; objectives: LabObjectiveResult[] }
export interface LabReviewData {
  sessionId: string;
  externalId: string;
  title: string;
  definitionVersion: number;
  fraction: number;
  grade: LabGrade;
  tasks: LabTask[];
  solution: Array<{ device: string; commands: string[] }>;
  verification: string[];
  hintsUsed: number;
  timeSeconds: number;
}

export interface LabSession {
  id: string;
  externalId: string | null;
  mode: ExamMode;
  status: ExamStatus;
  revision: number;
  changed: boolean;
  startedAt: string;
  completedAt: string | null;
  deadlineAt: string | null;
  serverNow: string;
  lab: LabContent;
  consoles: LabConsole[];
  history: ConsoleEntry[];
  hintTasks: string[];
  review: LabReviewData | null;
}

export interface CommandResult { revision: number; entries: ConsoleEntry[]; consoles: LabConsole[]; changed: boolean }
export interface LabHistoryItem { id: string; fraction: number; startedAt: string; completedAt: string; hintsUsed: number; definitionVersion: number; timeSeconds: number }
