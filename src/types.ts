export type NavSection =
  | 'calculator'
  | 'graphing'
  | 'statistics'
  | 'algebra'
  | 'calculus'
  | 'complex'
  | 'financial'
  | 'history'
  | 'settings';

export type CalcSubMode = 'scientific' | 'programmer' | 'converter';

export type AngleMode = 'DEG' | 'RAD' | 'GRAD';
export type NotationMode = 'NORM' | 'SCI' | 'ENG';
export type ThemeMode = 'light' | 'dark';

export interface UserPreferences {
  theme: ThemeMode;
  angleMode: AngleMode;
  decimalPrecision: number;
  scientificNotation: boolean;
  aiEnabled: boolean;
}

export interface HistoryEntry {
  id: string;
  expression: string;
  result: string;
  calculationType: string;
  precision: number;
  angleMode: AngleMode;
  createdAt: string;
}

export interface SavedExpression {
  id: string;
  title: string;
  expression: string;
  description: string;
  category: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceItem {
  id: string;
  workspaceId: string;
  itemType: string;
  contentJson: Record<string, unknown>;
  position: number;
  createdAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  items: WorkspaceItem[];
}

export interface VariableEntry {
  name: string;
  value: string;
}

export interface ConstantItem {
  id: string;
  symbol: string;
  token: string;
  name: string;
  value: string;
  unit: string;
  category: 'Math' | 'Physics' | 'Chemistry';
  exact?: boolean;
}

export interface GraphFunction {
  id: string;
  expression: string;
  colorIndex: number;
  visible: boolean;
}

export interface GraphBounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface ActiveContextSnapshot {
  module: NavSection;
  expression?: string;
  result?: string;
  details?: string;
  angleMode: AngleMode;
  precision: number;
}

export interface VerifiedToolStep {
  tool: string;
  input: string;
  output: string;
  isSymbolic?: boolean;
}

export interface AiSuggestedExpression {
  expression: string;
  label: string;
  valid: boolean;
  preview?: string;
  target: 'calculator' | 'graphing' | 'calculus' | 'algebra';
}

export interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolSteps?: VerifiedToolStep[];
  suggestions?: AiSuggestedExpression[];
  error?: boolean;
  createdAt: string;
}

export interface AuthUser {
  uid: string;
  email: string;
  name: string;
  photoURL?: string;
}
