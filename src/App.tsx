import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Calculator,
  Clock,
  Compass,
  Landmark,
  LineChart,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sigma,
  Sparkles,
  Sun,
  Variable,
  X,
} from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import { ScientificCalculator } from './components/ScientificCalculator.tsx';
import { GraphingView } from './components/GraphingView.tsx';
import { StatisticsView } from './components/StatisticsView.tsx';
import { AlgebraView } from './components/AlgebraView.tsx';
import { CalculusView } from './components/CalculusView.tsx';
import { ComplexView } from './components/ComplexView.tsx';
import { FinancialView } from './components/FinancialView.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { AiAssistantPanel } from './components/AiAssistantPanel.tsx';
import type {
  ActiveContextSnapshot,
  AiSuggestedExpression,
  AuthUser,
  GraphFunction,
  HistoryEntry,
  NavSection,
  NotationMode,
  SavedExpression,
  UserPreferences,
  VariableEntry,
  Workspace,
} from './types.ts';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof Calculator }> = [
  { id: 'calculator', label: 'Calculator', icon: Calculator },
  { id: 'graphing', label: 'Graphing', icon: LineChart },
  { id: 'statistics', label: 'Statistics', icon: BarChart3 },
  { id: 'algebra', label: 'Algebra', icon: Variable },
  { id: 'calculus', label: 'Calculus', icon: Sigma },
  { id: 'complex', label: 'Complex Numbers', icon: Compass },
  { id: 'financial', label: 'Financial Math', icon: Landmark },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const DEFAULT_PREFS: UserPreferences = {
  theme: 'light',
  angleMode: 'DEG',
  decimalPrecision: 10,
  scientificNotation: false,
  aiEnabled: true,
};

const DEFAULT_GRAPH_FNS: GraphFunction[] = [
  { id: 'f1', expression: 'x^2 - 4x + 3', colorIndex: 0, visible: true },
  { id: 'f2', expression: 'sin(x)', colorIndex: 1, visible: false },
];

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [section, setSection] = useState<NavSection>('calculator');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [preferences, setPreferences] = useState<UserPreferences>(() =>
    readLocal<UserPreferences>('nexus_prefs', DEFAULT_PREFS),
  );
  const [notation, setNotation] = useState<NotationMode>(
    preferences.scientificNotation ? 'SCI' : 'NORM',
  );
  const [history, setHistory] = useState<HistoryEntry[]>(() =>
    readLocal<HistoryEntry[]>('nexus_history', []),
  );
  const [saved, setSaved] = useState<SavedExpression[]>(() =>
    readLocal<SavedExpression[]>('nexus_saved', []),
  );
  const [workspaces, setWorkspaces] = useState<Workspace[]>(() =>
    readLocal<Workspace[]>('nexus_workspaces', []),
  );
  const [variables, setVariables] = useState<VariableEntry[]>(() =>
    readLocal<VariableEntry[]>('nexus_vars', []),
  );
  const [graphFunctions, setGraphFunctions] = useState<GraphFunction[]>(DEFAULT_GRAPH_FNS);

  const [incomingCalc, setIncomingCalc] = useState<{ text: string; seq: number } | null>(null);
  const [incomingAlg, setIncomingAlg] = useState<{ text: string; seq: number } | null>(null);
  const [incomingCalculus, setIncomingCalculus] = useState<{ text: string; seq: number } | null>(null);
  const [incomingGraphOpts, setIncomingGraphOpts] = useState<{
    showDerivative?: boolean;
    integral?: [number, number];
    seq: number;
  } | null>(null);

  const [contextSnapshot, setContextSnapshot] = useState<ActiveContextSnapshot>({
    module: 'calculator',
    angleMode: preferences.angleMode,
    precision: preferences.decimalPrecision,
  });
  const [queuedPrompt, setQueuedPrompt] = useState<{
    text: string;
    includeContext: boolean;
    seq: number;
  } | null>(null);

  // Collapse AI panel by default on narrower viewports so calculator stays primary
  useEffect(() => {
    if (window.innerWidth < 1280) setAiOpen(false);
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [preferences.theme]);

  // Persist local copies when signed out
  useEffect(() => {
    if (!user) {
      try {
        localStorage.setItem('nexus_prefs', JSON.stringify(preferences));
      } catch {
        // Ignore quota errors
      }
    }
  }, [preferences, user]);

  useEffect(() => {
    try {
      localStorage.setItem('nexus_vars', JSON.stringify(variables));
    } catch {
      // Ignore
    }
  }, [variables]);

  useEffect(() => {
    if (!user) {
      try {
        localStorage.setItem('nexus_history', JSON.stringify(history.slice(0, 150)));
        localStorage.setItem('nexus_saved', JSON.stringify(saved));
        localStorage.setItem('nexus_workspaces', JSON.stringify(workspaces));
      } catch {
        // Ignore
      }
    }
  }, [history, saved, workspaces, user]);

  // Load cloud records on sign-in
  const loadCloudData = useCallback(async () => {
    try {
      const [hRes, sRes, wRes, pRes] = await Promise.all([
        authFetch('/api/history'),
        authFetch('/api/saved'),
        authFetch('/api/workspaces'),
        authFetch('/api/preferences'),
      ]);
      if (hRes.ok) {
        const d = await hRes.json();
        if (Array.isArray(d.items)) setHistory(d.items);
      }
      if (sRes.ok) {
        const d = await sRes.json();
        if (Array.isArray(d.items)) setSaved(d.items);
      }
      if (wRes.ok) {
        const d = await wRes.json();
        if (Array.isArray(d.items)) setWorkspaces(d.items);
      }
      if (pRes.ok) {
        const d = await pRes.json();
        if (d.preferences) {
          const next: UserPreferences = {
            theme: d.preferences.theme === 'dark' ? 'dark' : 'light',
            angleMode: ['DEG', 'RAD', 'GRAD'].includes(d.preferences.angleMode) ? d.preferences.angleMode : 'DEG',
            decimalPrecision: Number(d.preferences.decimalPrecision) || 10,
            scientificNotation: Boolean(d.preferences.scientificNotation),
            aiEnabled: d.preferences.aiEnabled !== false,
          };
          setPreferences(next);
          setNotation(next.scientificNotation ? 'SCI' : 'NORM');
        }
      }
    } catch (err) {
      console.error('Failed to synchronize account data:', err);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        setUser({
          uid: fbUser.uid,
          email: fbUser.email ?? '',
          name: fbUser.displayName ?? '',
          photoURL: fbUser.photoURL ?? undefined,
        });
        setAuthError(null);
        void loadCloudData();
      } else {
        setUser(null);
      }
    });
    return () => unsub();
  }, [loadCloudData]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Sign-in failed:', err);
      setAuthError('Sign-in popup was cancelled or blocked.');
    }
  };

  const handleSignOut = async () => {
    try {
      await logOut();
    } catch (err) {
      console.error('Sign-out failed:', err);
    }
  };

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      setPreferences((prev) => {
        const next = { ...prev, ...patch };
        if (patch.scientificNotation !== undefined) {
          setNotation(patch.scientificNotation ? 'SCI' : 'NORM');
        }
        if (user) {
          void authFetch('/api/preferences', {
            method: 'PUT',
            body: JSON.stringify(next),
          }).catch((e) => console.error('Failed to save preferences:', e));
        }
        return next;
      });
    },
    [user],
  );

  const recordHistory = useCallback(
    (entry: { expression: string; result: string; calculationType: string }) => {
      const localItem: HistoryEntry = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        expression: entry.expression,
        result: entry.result,
        calculationType: entry.calculationType,
        precision: preferences.decimalPrecision,
        angleMode: preferences.angleMode,
        createdAt: new Date().toISOString(),
      };
      setHistory((prev) => [localItem, ...prev.slice(0, 149)]);

      if (user) {
        void authFetch('/api/history', {
          method: 'POST',
          body: JSON.stringify({
            expression: entry.expression,
            result: entry.result,
            calculationType: entry.calculationType,
            precision: preferences.decimalPrecision,
            angleMode: preferences.angleMode,
          }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.item) {
              setHistory((prev) => prev.map((h) => (h.id === localItem.id ? d.item : h)));
            }
          })
          .catch((e) => console.error('Failed to persist history:', e));
      }
    },
    [preferences.angleMode, preferences.decimalPrecision, user],
  );

  const deleteHistory = useCallback(
    (id: string) => {
      setHistory((prev) => prev.filter((h) => h.id !== id));
      if (user && !id.startsWith('local-')) {
        void authFetch(`/api/history/${id}`, { method: 'DELETE' }).catch(() => undefined);
      }
    },
    [user],
  );

  const clearAllHistory = useCallback(() => {
    setHistory([]);
    if (user) {
      void authFetch('/api/history', { method: 'DELETE' }).catch(() => undefined);
    }
  }, [user]);

  const createSaved = useCallback(
    (title: string, expression: string, description: string, category: string) => {
      const now = new Date().toISOString();
      const localItem: SavedExpression = {
        id: `local-${Date.now()}`,
        title,
        expression,
        description,
        category,
        createdAt: now,
        updatedAt: now,
      };
      setSaved((prev) => [localItem, ...prev]);
      if (user) {
        void authFetch('/api/saved', {
          method: 'POST',
          body: JSON.stringify({ title, expression, description, category }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.item) setSaved((prev) => prev.map((s) => (s.id === localItem.id ? d.item : s)));
          })
          .catch(() => undefined);
      }
    },
    [user],
  );

  const deleteSaved = useCallback(
    (id: string) => {
      setSaved((prev) => prev.filter((s) => s.id !== id));
      if (user && !id.startsWith('local-')) {
        void authFetch(`/api/saved/${id}`, { method: 'DELETE' }).catch(() => undefined);
      }
    },
    [user],
  );

  const createWorkspace = useCallback(
    (name: string, description: string) => {
      const now = new Date().toISOString();
      const localWs: Workspace = {
        id: `local-${Date.now()}`,
        name,
        description,
        createdAt: now,
        updatedAt: now,
        items: [],
      };
      setWorkspaces((prev) => [localWs, ...prev]);
      if (user) {
        void authFetch('/api/workspaces', {
          method: 'POST',
          body: JSON.stringify({ name, description }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.item) setWorkspaces((prev) => prev.map((w) => (w.id === localWs.id ? d.item : w)));
          })
          .catch(() => undefined);
      }
    },
    [user],
  );

  const deleteWorkspace = useCallback(
    (id: string) => {
      setWorkspaces((prev) => prev.filter((w) => w.id !== id));
      if (user && !id.startsWith('local-')) {
        void authFetch(`/api/workspaces/${id}`, { method: 'DELETE' }).catch(() => undefined);
      }
    },
    [user],
  );

  const addWorkspaceItem = useCallback(
    (workspaceId: string, itemType: string, contentJson: Record<string, unknown>) => {
      const localItem = {
        id: `local-${Date.now()}`,
        workspaceId,
        itemType,
        contentJson,
        position: 0,
        createdAt: new Date().toISOString(),
      };
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === workspaceId ? { ...w, items: [...w.items, localItem] } : w)),
      );
      if (user && !workspaceId.startsWith('local-')) {
        void authFetch(`/api/workspaces/${workspaceId}/items`, {
          method: 'POST',
          body: JSON.stringify({ itemType, contentJson }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.item) {
              setWorkspaces((prev) =>
                prev.map((w) =>
                  w.id === workspaceId
                    ? { ...w, items: w.items.map((it) => (it.id === localItem.id ? d.item : it)) }
                    : w,
                ),
              );
            }
          })
          .catch(() => undefined);
      }
    },
    [user],
  );

  const deleteWorkspaceItem = useCallback(
    (workspaceId: string, itemId: string) => {
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === workspaceId ? { ...w, items: w.items.filter((i) => i.id !== itemId) } : w)),
      );
      if (user && !workspaceId.startsWith('local-') && !itemId.startsWith('local-')) {
        void authFetch(`/api/workspaces/${workspaceId}/items/${itemId}`, { method: 'DELETE' }).catch(() => undefined);
      }
    },
    [user],
  );

  const handleSetVariable = useCallback((name: string, value: string) => {
    setVariables((prev) => {
      const filtered = prev.filter((v) => v.name !== name);
      return [...filtered, { name, value }].sort((a, b) => a.name.localeCompare(b.name));
    });
  }, []);

  const handleDeleteVariable = useCallback((name: string) => {
    setVariables((prev) => prev.filter((v) => v.name !== name));
  }, []);

  const handlePlotExpression = useCallback(
    (expr: string, extra?: { showDerivative?: boolean; integral?: [number, number] }) => {
      setGraphFunctions((prev) => {
        const next = [...prev];
        if (next.length > 0) next[0] = { ...next[0], expression: expr, visible: true };
        else next.push({ id: 'f1', expression: expr, colorIndex: 0, visible: true });
        return next;
      });
      if (extra) setIncomingGraphOpts({ ...extra, seq: Date.now() });
      setSection('graphing');
    },
    [],
  );

  const handleOpenExpression = useCallback(
    (expr: string, target: 'calculator' | 'graphing' | 'calculus' | 'algebra' = 'calculator') => {
      if (target === 'graphing') {
        handlePlotExpression(expr);
      } else if (target === 'algebra') {
        setIncomingAlg({ text: expr, seq: Date.now() });
        setSection('algebra');
      } else if (target === 'calculus') {
        setIncomingCalculus({ text: expr, seq: Date.now() });
        setSection('calculus');
      } else {
        setIncomingCalc({ text: expr, seq: Date.now() });
        setSection('calculator');
      }
    },
    [handlePlotExpression],
  );

  const handleApplySuggestion = useCallback(
    (sg: AiSuggestedExpression) => {
      handleOpenExpression(sg.expression, sg.target);
    },
    [handleOpenExpression],
  );

  const handleAskAi = useCallback((prompt: string) => {
    setAiOpen(true);
    setQueuedPrompt({ text: prompt, includeContext: true, seq: Date.now() });
  }, []);

  const activeNav = NAV_ITEMS.find((n) => n.id === section) ?? NAV_ITEMS[0];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-14 px-5 flex items-center justify-between shrink-0">
        <span className="text-[15px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7] whitespace-nowrap">
          NEXUS Scientific Pro
        </span>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-lg text-[#6E6E73]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-2 space-y-0.5 overflow-y-auto" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSection(item.id);
                setMobileNavOpen(false);
              }}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]'
                  : 'text-[#1D1D1F] dark:text-[#E5E5EA] hover:bg-[#E5E5EA]/50 dark:hover:bg-[#2C2C2E]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#E5E5EA] dark:border-[#38383A] space-y-2 shrink-0">
        <button
          type="button"
          onClick={() => updatePreferences({ theme: preferences.theme === 'dark' ? 'light' : 'dark' })}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] hover:bg-[#E5E5EA]/50 dark:hover:bg-[#2C2C2E] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] transition-colors"
        >
          {preferences.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          {preferences.theme === 'dark' ? 'Light mode' : 'Dark mode'}
        </button>

        {user ? (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F5F5F7] dark:bg-[#2C2C2E]">
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">{user.name || 'Signed in'}</div>
              <div className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] truncate">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Sign out"
              className="p-1.5 text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleSignIn}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#242426] hover:bg-[#F5F5F7] dark:hover:bg-[#2C2C2E] transition-colors"
          >
            <LogIn className="w-3.5 h-3.5" /> Sign in with Google
          </button>
        )}
        {authError && <p className="text-[11px] text-[#D70015] px-2">{authError}</p>}
      </div>
    </div>
  );

  return (
    <div className="h-screen flex bg-[#F5F5F7] dark:bg-[#141416] text-[#1D1D1F] dark:text-[#F5F5F7] overflow-hidden">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 bg-white dark:bg-[#1C1C1E] border-r border-[#E5E5EA] dark:border-[#38383A]">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 max-w-[82vw] bg-white dark:bg-[#1C1C1E] h-full shadow-xl">
            {renderSidebarContent()}
          </div>
          <button
            type="button"
            aria-label="Dismiss navigation overlay"
            onClick={() => setMobileNavOpen(false)}
            className="flex-1 bg-black/30"
          />
        </div>
      )}

      {/* Center Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 px-4 sm:px-6 border-b border-[#E5E5EA] dark:border-[#38383A] bg-[#F5F5F7]/90 dark:bg-[#141416]/90 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#1D1D1F] dark:text-[#F5F5F7]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base font-semibold tracking-tight truncate">{activeNav.label}</h1>
          </div>

          <button
            type="button"
            onClick={() => setAiOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
              aiOpen
                ? 'bg-[#007AFF] dark:bg-[#0A84FF] text-white'
                : 'bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#38383A] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            AI Assistant
          </button>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 pb-20 lg:pb-6">
          <div className="max-w-5xl mx-auto">
            {section === 'calculator' && (
              <ScientificCalculator
                angleMode={preferences.angleMode}
                onAngleModeChange={(angleMode) => updatePreferences({ angleMode })}
                precision={preferences.decimalPrecision}
                notation={notation}
                onNotationChange={setNotation}
                incomingExpression={incomingCalc}
                variables={variables}
                onSetVariable={handleSetVariable}
                onDeleteVariable={handleDeleteVariable}
                onRecordHistory={recordHistory}
                onSaveExpression={(title, expression, category) => createSaved(title, expression, '', category)}
                onContextChange={setContextSnapshot}
                onAskAi={handleAskAi}
                onPlotExpression={(expr) => handlePlotExpression(expr)}
                aiEnabled={preferences.aiEnabled}
              />
            )}

            {section === 'graphing' && (
              <GraphingView
                functions={graphFunctions}
                onFunctionsChange={setGraphFunctions}
                angleMode={preferences.angleMode}
                onAngleModeChange={(angleMode) => updatePreferences({ angleMode })}
                isDark={preferences.theme === 'dark'}
                incomingOptions={incomingGraphOpts}
                onContextChange={setContextSnapshot}
                onAskAi={handleAskAi}
                aiEnabled={preferences.aiEnabled}
              />
            )}

            {section === 'statistics' && (
              <StatisticsView
                precision={preferences.decimalPrecision}
                angleMode={preferences.angleMode}
                onPlotExpression={(expr) => handlePlotExpression(expr)}
                onContextChange={setContextSnapshot}
                onAskAi={handleAskAi}
                aiEnabled={preferences.aiEnabled}
              />
            )}

            {section === 'algebra' && (
              <AlgebraView
                angleMode={preferences.angleMode}
                precision={preferences.decimalPrecision}
                incomingExpression={incomingAlg}
                onRecordHistory={recordHistory}
                onPlotExpression={(expr) => handlePlotExpression(expr)}
                onSendToCalculator={(expr) => handleOpenExpression(expr, 'calculator')}
                onContextChange={setContextSnapshot}
                onAskAi={handleAskAi}
                aiEnabled={preferences.aiEnabled}
              />
            )}

            {section === 'calculus' && (
              <CalculusView
                angleMode={preferences.angleMode}
                precision={preferences.decimalPrecision}
                incomingExpression={incomingCalculus}
                onRecordHistory={recordHistory}
                onPlotExpression={handlePlotExpression}
                onContextChange={setContextSnapshot}
                onAskAi={handleAskAi}
                aiEnabled={preferences.aiEnabled}
              />
            )}

            {section === 'complex' && (
              <ComplexView
                angleMode={preferences.angleMode}
                precision={preferences.decimalPrecision}
                onContextChange={setContextSnapshot}
              />
            )}

            {section === 'financial' && <FinancialView />}

            {section === 'history' && (
              <HistoryView
                user={user}
                history={history}
                saved={saved}
                workspaces={workspaces}
                onDeleteHistory={deleteHistory}
                onClearHistory={clearAllHistory}
                onCreateSaved={createSaved}
                onDeleteSaved={deleteSaved}
                onCreateWorkspace={createWorkspace}
                onDeleteWorkspace={deleteWorkspace}
                onAddWorkspaceItem={addWorkspaceItem}
                onDeleteWorkspaceItem={deleteWorkspaceItem}
                onOpenExpression={(expr, target) => handleOpenExpression(expr, target)}
                onSignIn={handleSignIn}
              />
            )}

            {section === 'settings' && (
              <SettingsView
                preferences={preferences}
                onUpdate={updatePreferences}
                user={user}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
              />
            )}
          </div>
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          className="lg:hidden fixed bottom-0 inset-x-0 h-14 bg-white/95 dark:bg-[#1C1C1E]/95 border-t border-[#E5E5EA] dark:border-[#38383A] grid grid-cols-5 z-30"
          aria-label="Mobile quick navigation"
        >
          {(
            [
              { id: 'calculator', label: 'Calc', icon: Calculator },
              { id: 'graphing', label: 'Graph', icon: LineChart },
              { id: 'algebra', label: 'Algebra', icon: Variable },
              { id: 'statistics', label: 'Stats', icon: BarChart3 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                  active ? 'text-[#007AFF] dark:text-[#0A84FF]' : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[#6E6E73] dark:text-[#A1A1A6]"
          >
            <Menu className="w-4 h-4" />
            More
          </button>
        </nav>
      </div>

      {/* Collapsible Right AI Panel (Docked on xl, Slide-over on < xl) */}
      {aiOpen && (
        <>
          <div className="hidden xl:block w-[370px] shrink-0 h-full">
            <AiAssistantPanel
              enabled={preferences.aiEnabled}
              context={contextSnapshot}
              queuedPrompt={queuedPrompt}
              onApplySuggestion={handleApplySuggestion}
              onClose={() => setAiOpen(false)}
              onOpenSettings={() => setSection('settings')}
            />
          </div>
          <div className="xl:hidden fixed inset-0 z-40 flex justify-end">
            <button
              type="button"
              aria-label="Dismiss assistant overlay"
              onClick={() => setAiOpen(false)}
              className="flex-1 bg-black/30"
            />
            <div className="w-[360px] max-w-[92vw] h-full shadow-2xl">
              <AiAssistantPanel
                enabled={preferences.aiEnabled}
                context={contextSnapshot}
                queuedPrompt={queuedPrompt}
                onApplySuggestion={handleApplySuggestion}
                onClose={() => setAiOpen(false)}
                onOpenSettings={() => {
                  setAiOpen(false);
                  setSection('settings');
                }}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
