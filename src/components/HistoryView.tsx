import React, { useMemo, useState } from 'react';
import { Bookmark, Check, Copy, FolderPlus, Plus, Search, Trash2 } from 'lucide-react';
import { copyToClipboard } from '../utils/clipboard.ts';
import type { AuthUser, HistoryEntry, SavedExpression, Workspace } from '../types.ts';

interface HistoryViewProps {
  user: AuthUser | null;
  history: HistoryEntry[];
  saved: SavedExpression[];
  workspaces: Workspace[];
  onDeleteHistory: (id: string) => void;
  onClearHistory: () => void;
  onCreateSaved: (title: string, expression: string, description: string, category: string) => void;
  onDeleteSaved: (id: string) => void;
  onCreateWorkspace: (name: string, description: string) => void;
  onDeleteWorkspace: (id: string) => void;
  onAddWorkspaceItem: (workspaceId: string, itemType: string, contentJson: Record<string, unknown>) => void;
  onDeleteWorkspaceItem: (workspaceId: string, itemId: string) => void;
  onOpenExpression: (expr: string, target?: 'calculator' | 'graphing') => void;
  onSignIn: () => void;
}

export function HistoryView({
  user,
  history,
  saved,
  workspaces,
  onDeleteHistory,
  onClearHistory,
  onCreateSaved,
  onDeleteSaved,
  onCreateWorkspace,
  onDeleteWorkspace,
  onAddWorkspaceItem,
  onDeleteWorkspaceItem,
  onOpenExpression,
  onSignIn,
}: HistoryViewProps) {
  const [tab, setTab] = useState<'history' | 'saved' | 'workspaces'>('history');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newExpr, setNewExpr] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCat, setNewCat] = useState('General');

  const [wsName, setWsName] = useState('');
  const [wsDesc, setWsDesc] = useState('');
  const [selectedWsId, setSelectedWsId] = useState<string>(workspaces[0]?.id ?? '');
  const [itemLabel, setItemLabel] = useState('');
  const [itemExpr, setItemExpr] = useState('');

  const filteredHistory = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (h) =>
        h.expression.toLowerCase().includes(q) ||
        h.result.toLowerCase().includes(q) ||
        h.calculationType.toLowerCase().includes(q),
    );
  }, [history, query]);

  const filteredSaved = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return saved;
    return saved.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.expression.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q),
    );
  }, [saved, query]);

  const activeWs = workspaces.find((w) => w.id === selectedWsId) ?? workspaces[0] ?? null;

  const handleCopy = async (id: string, text: string) => {
    if (await copyToClipboard(text)) {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1200);
    }
  };

  const handleAddSaved = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newExpr.trim()) return;
    onCreateSaved(newTitle.trim(), newExpr.trim(), newDesc.trim(), newCat);
    setNewTitle('');
    setNewExpr('');
    setNewDesc('');
  };

  const handleAddWorkspace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsName.trim()) return;
    onCreateWorkspace(wsName.trim(), wsDesc.trim());
    setWsName('');
    setWsDesc('');
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWs || !itemExpr.trim()) return;
    onAddWorkspaceItem(activeWs.id, 'expression', {
      label: itemLabel.trim() || 'Expression',
      expression: itemExpr.trim(),
    });
    setItemLabel('');
    setItemExpr('');
  };

  const formatTime = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-[#E5E5EA]/70 dark:bg-[#2C2C2E] gap-0.5">
          {(
            [
              { id: 'history', label: `History (${history.length})` },
              { id: 'saved', label: `Saved (${saved.length})` },
              { id: 'workspaces', label: `Workspaces (${workspaces.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap ${
                tab === t.id
                  ? 'bg-white dark:bg-[#1C1C1E] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-[#6E6E73] dark:text-[#A1A1A6]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {!user && (
          <div className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
            Stored locally in this browser.{' '}
            <button type="button" onClick={onSignIn} className="text-[#007AFF] dark:text-[#0A84FF] font-medium hover:underline">
              Sign in with Google
            </button>{' '}
            to sync across devices.
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#38383A] p-5 sm:p-6 space-y-5">
        {(tab === 'history' || tab === 'saved') && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-[#6E6E73] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${tab}...`}
                className="w-full h-9 pl-9 pr-3 text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
              />
            </div>
            {tab === 'history' && history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="text-xs font-medium text-[#D70015] dark:text-[#FF453A] hover:underline"
              >
                Clear all history
              </button>
            )}
          </div>
        )}

        {tab === 'history' &&
          (filteredHistory.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-[#6E6E73] dark:text-[#A1A1A6]">
                {history.length === 0 ? 'No calculations recorded yet.' : 'No matching history entries.'}
              </p>
              {history.length === 0 && (
                <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
                  {['(25 * sin(45)) + log(100)', '0.1 + 0.2', 'sin(60)'].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => onOpenExpression(sample, 'calculator')}
                      className="font-mono text-[#007AFF] hover:underline"
                    >
                      Try {sample}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#E5E5EA] dark:divide-[#38383A]">
              {filteredHistory.map((h) => (
                <div key={h.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2 text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                      <span className="capitalize">{h.calculationType}</span>
                      <span aria-hidden="true">·</span>
                      <span>{h.angleMode}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTime(h.createdAt)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenExpression(h.expression, 'calculator')}
                      className="block font-mono text-sm text-[#1D1D1F] dark:text-[#F5F5F7] hover:text-[#007AFF] dark:hover:text-[#0A84FF] text-left truncate max-w-full"
                    >
                      {h.expression}
                    </button>
                    <div className="font-mono text-base font-semibold num-tabular text-[#1D1D1F] dark:text-[#F5F5F7]">
                      = {h.result}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleCopy(h.id, h.result)}
                      aria-label="Copy result"
                      className="p-2 rounded-lg text-[#6E6E73] hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]"
                    >
                      {copiedId === h.id ? <Check className="w-4 h-4 text-[#248A3D]" /> : <Copy className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteHistory(h.id)}
                      aria-label="Delete history entry"
                      className="p-2 rounded-lg text-[#6E6E73] hover:text-[#D70015] hover:bg-[#FF3B30]/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ))}

        {tab === 'saved' && (
          <div className="space-y-5">
            <form onSubmit={handleAddSaved} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end pb-5 border-b border-[#E5E5EA] dark:border-[#38383A]">
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Formula title"
                className="h-9 px-3 text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
              />
              <input
                type="text"
                required
                value={newExpr}
                onChange={(e) => setNewExpr(e.target.value)}
                placeholder="Expression, e.g. 0.5*9.81*t^2"
                className="h-9 px-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
              />
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Notes (optional)"
                className="h-9 px-3 text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
              />
              <div className="flex gap-2">
                <select
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value)}
                  className="flex-1 h-9 px-2.5 text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E]"
                >
                  <option>General</option>
                  <option>Physics</option>
                  <option>Engineering</option>
                  <option>Calculus</option>
                  <option>Finance</option>
                  <option>Statistics</option>
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 h-9 px-3.5 text-xs font-semibold rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </form>

            {filteredSaved.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#6E6E73]">No saved expressions yet.</p>
            ) : (
              <div className="divide-y divide-[#E5E5EA] dark:divide-[#38383A]">
                {filteredSaved.map((s) => (
                  <div key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Bookmark className="w-3.5 h-3.5 text-[#007AFF] shrink-0" />
                        <span className="text-sm font-semibold">{s.title}</span>
                        <span className="text-xs text-[#6E6E73]">· {s.category}</span>
                      </div>
                      <div className="font-mono text-sm text-[#1D1D1F] dark:text-[#E5E5EA]">{s.expression}</div>
                      {s.description && <p className="text-xs text-[#6E6E73]">{s.description}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenExpression(s.expression, 'calculator')}
                        className="text-xs font-medium text-[#007AFF] hover:underline"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenExpression(s.expression, 'graphing')}
                        className="text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]"
                      >
                        Plot
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSaved(s.id)}
                        aria-label={`Delete ${s.title}`}
                        className="p-1.5 text-[#6E6E73] hover:text-[#D70015]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'workspaces' && (
          <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-6">
            <div className="space-y-4">
              <form onSubmit={handleAddWorkspace} className="space-y-2">
                <input
                  type="text"
                  required
                  value={wsName}
                  onChange={(e) => setWsName(e.target.value)}
                  placeholder="New workspace name"
                  className="w-full h-9 px-3 text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                />
                <input
                  type="text"
                  value={wsDesc}
                  onChange={(e) => setWsDesc(e.target.value)}
                  placeholder="Description (optional)"
                  className="w-full h-9 px-3 text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                />
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 h-9 text-xs font-semibold rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white"
                >
                  <FolderPlus className="w-3.5 h-3.5" /> Create workspace
                </button>
              </form>

              <div className="divide-y divide-[#E5E5EA]/70 dark:divide-[#38383A]/70">
                {workspaces.map((ws) => (
                  <div
                    key={ws.id}
                    className={`py-2.5 px-2.5 rounded-lg flex items-center justify-between gap-2 cursor-pointer ${
                      activeWs?.id === ws.id ? 'bg-[#007AFF]/10 text-[#007AFF]' : ''
                    }`}
                    onClick={() => setSelectedWsId(ws.id)}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{ws.name}</div>
                      <div className="text-xs text-[#6E6E73]">{ws.items.length} items</div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteWorkspace(ws.id);
                      }}
                      aria-label={`Delete workspace ${ws.name}`}
                      className="p-1 text-[#6E6E73] hover:text-[#D70015]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:border-l lg:border-[#E5E5EA] lg:dark:border-[#38383A] lg:pl-6 space-y-4">
              {!activeWs ? (
                <p className="py-10 text-center text-sm text-[#6E6E73]">Create a workspace to organize formulas and calculation sets.</p>
              ) : (
                <>
                  <div>
                    <h3 className="text-base font-semibold">{activeWs.name}</h3>
                    {activeWs.description && <p className="text-xs text-[#6E6E73]">{activeWs.description}</p>}
                  </div>
                  <form onSubmit={handleAddItem} className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={itemLabel}
                      onChange={(e) => setItemLabel(e.target.value)}
                      placeholder="Label"
                      className="w-40 h-9 px-3 text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                    />
                    <input
                      type="text"
                      required
                      value={itemExpr}
                      onChange={(e) => setItemExpr(e.target.value)}
                      placeholder="Expression or function"
                      className="flex-1 min-w-[180px] h-9 px-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                    />
                    <button
                      type="submit"
                      className="h-9 px-4 text-xs font-semibold rounded-xl bg-[#007AFF] text-white"
                    >
                      Add item
                    </button>
                  </form>
                  {activeWs.items.length === 0 ? (
                    <p className="text-sm text-[#6E6E73] py-6">No items in this workspace yet.</p>
                  ) : (
                    <div className="divide-y divide-[#E5E5EA]/70 dark:divide-[#38383A]/70">
                      {activeWs.items.map((it) => {
                        const label = String(it.contentJson['label'] ?? it.itemType);
                        const exprStr = String(it.contentJson['expression'] ?? '');
                        return (
                          <div key={it.id} className="py-2.5 flex items-center justify-between gap-3">
                            <div>
                              <div className="text-xs text-[#6E6E73]">{label}</div>
                              <div className="font-mono text-sm">{exprStr}</div>
                            </div>
                            <div className="flex items-center gap-2">
                              {exprStr && (
                                <button
                                  type="button"
                                  onClick={() => onOpenExpression(exprStr, 'calculator')}
                                  className="text-xs font-medium text-[#007AFF] hover:underline"
                                >
                                  Open
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onDeleteWorkspaceItem(activeWs.id, it.id)}
                                aria-label="Remove item"
                                className="p-1 text-[#6E6E73] hover:text-[#D70015]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
