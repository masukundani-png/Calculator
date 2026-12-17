import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowUp, CheckCircle2, Loader2, RotateCcw, Sparkles, X } from 'lucide-react';
import { SafeMarkdown } from './SafeMarkdown.tsx';
import type {
  ActiveContextSnapshot,
  AiMessage,
  AiSuggestedExpression,
} from '../types.ts';

interface AiAssistantPanelProps {
  enabled: boolean;
  context: ActiveContextSnapshot;
  queuedPrompt: { text: string; includeContext: boolean; seq: number } | null;
  onApplySuggestion: (suggestion: AiSuggestedExpression) => void;
  onClose: () => void;
  onOpenSettings: () => void;
}

const STARTER_PROMPTS = [
  'Differentiate 3x³ + 2x² - 5x + 7',
  'Solve x² - 5x + 6 = 0 step by step',
  'Convert: 15% interest compounded monthly on 5000 for 3 years',
  'Give me a calculus practice problem',
];

export function AiAssistantPanel({
  enabled,
  context,
  queuedPrompt,
  onApplySuggestion,
  onClose,
  onOpenSettings,
}: AiAssistantPanelProps) {
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [input, setInput] = useState('');
  const [includeContext, setIncludeContext] = useState(false);
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastSeqRef = useRef<number>(0);

  const sendPrompt = async (text: string, shareContext: boolean) => {
    const trimmed = text.trim();
    if (!trimmed || loading || !enabled) return;

    const userMsg: AiMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    const prior = messages.filter((m) => !m.error).slice(-8).map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const resp = await fetch('/api/ai/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          angleMode: context.angleMode,
          precision: context.precision,
          includeContext: shareContext,
          context: shareContext
            ? {
                module: context.module,
                expression: context.expression,
                result: context.result,
                details: context.details,
              }
            : undefined,
          conversation: prior,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'assistant',
            content: String(data?.error ?? 'Unable to reach the assistant right now.'),
            error: true,
            createdAt: new Date().toISOString(),
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: String(data.reply ?? ''),
          toolSteps: Array.isArray(data.toolSteps) ? data.toolSteps : [],
          suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          content: 'Network error while contacting the assistant. All calculator tools remain available.',
          error: true,
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!queuedPrompt || queuedPrompt.seq === lastSeqRef.current) return;
    lastSeqRef.current = queuedPrompt.seq;
    if (queuedPrompt.includeContext) setIncludeContext(true);
    void sendPrompt(queuedPrompt.text, queuedPrompt.includeContext);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queuedPrompt]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(input, includeContext);
  };

  return (
    <aside className="flex flex-col h-full bg-white dark:bg-[#1C1C1E] border-l border-[#E5E5EA] dark:border-[#38383A]">
      <div className="h-14 px-4 border-b border-[#E5E5EA] dark:border-[#38383A] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-[#007AFF] dark:text-[#0A84FF] shrink-0" />
          <h2 className="text-sm font-semibold truncate">Math Assistant</h2>
        </div>
        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              aria-label="Clear conversation"
              className="p-1.5 rounded-lg text-[#6E6E73] hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close assistant panel"
            className="p-1.5 rounded-lg text-[#6E6E73] hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {!enabled ? (
        <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-3">
          <p className="text-sm font-medium">AI Assistant is turned off</p>
          <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] max-w-[260px]">
            All deterministic calculation, graphing, algebra, calculus, statistics, and financial tools continue working normally.
          </p>
          <button
            type="button"
            onClick={onOpenSettings}
            className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#007AFF] text-white"
          >
            Open Settings
          </button>
        </div>
      ) : (
        <>
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.length === 0 ? (
              <div className="space-y-4 pt-2">
                <p className="text-xs leading-relaxed text-[#6E6E73] dark:text-[#A1A1A6]">
                  Ask for step-by-step explanations, concept checks, input mistake reviews, practice problems, or formula translations. All numerical results are computed by the deterministic engine.
                </p>
                <div className="space-y-2">
                  {context.expression && (
                    <button
                      type="button"
                      onClick={() => {
                        setIncludeContext(true);
                        void sendPrompt(`Explain the active ${context.module} calculation step by step.`, true);
                      }}
                      className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[#007AFF]/8 hover:bg-[#007AFF]/14 text-xs font-medium text-[#007AFF] dark:text-[#0A84FF] transition-colors"
                    >
                      Explain current: <span className="font-mono">{context.expression.slice(0, 42)}</span>
                    </button>
                  )}
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendPrompt(prompt, false)}
                      className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] dark:bg-[#2C2C2E] hover:bg-[#E5E5EA] dark:hover:bg-[#3A3A3C] text-xs text-[#1D1D1F] dark:text-[#F5F5F7] transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className={`space-y-2 ${m.role === 'user' ? 'flex justify-end' : ''}`}>
                  {m.role === 'user' ? (
                    <div className="max-w-[88%] px-3.5 py-2.5 rounded-2xl bg-[#007AFF] text-white text-[13.5px] leading-relaxed">
                      {m.content}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {m.error ? (
                        <div className="p-3 rounded-xl bg-[#FF3B30]/10 text-[#D70015] dark:text-[#FF453A] text-xs flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{m.content}</span>
                        </div>
                      ) : (
                        <div className="p-3.5 rounded-2xl bg-[#F5F5F7] dark:bg-[#242426]">
                          <SafeMarkdown content={m.content} />
                        </div>
                      )}

                      {m.toolSteps && m.toolSteps.length > 0 && (
                        <div className="px-3 py-2 rounded-xl border border-[#E5E5EA] dark:border-[#38383A] space-y-1 text-[11px]">
                          <div className="flex items-center gap-1.5 font-semibold text-[#248A3D] dark:text-[#30D158]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Verified by math engine
                          </div>
                          {m.toolSteps.map((ts, i) => (
                            <div key={i} className="font-mono text-[#6E6E73] dark:text-[#A1A1A6] break-all">
                              {ts.tool}: {ts.input} → <span className="text-[#1D1D1F] dark:text-[#F5F5F7]">{ts.output}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {m.suggestions && m.suggestions.length > 0 && (
                        <div className="space-y-1.5">
                          {m.suggestions.map((sg, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => onApplySuggestion(sg)}
                              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[#007AFF]/40 bg-[#007AFF]/5 hover:bg-[#007AFF]/12 text-left transition-colors"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF]">{sg.label}</div>
                                <div className="font-mono text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] truncate">
                                  {sg.expression}{sg.preview ? ` = ${sg.preview}` : ''}
                                </div>
                              </div>
                              <span className="text-[11px] font-semibold text-[#007AFF] whitespace-nowrap">Apply</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Checking with math engine…
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="p-3.5 border-t border-[#E5E5EA] dark:border-[#38383A] space-y-2 shrink-0">
            <label className="flex items-center gap-2 text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeContext}
                onChange={(e) => setIncludeContext(e.target.checked)}
                className="accent-[#007AFF]"
              />
              <span className="truncate">
                Share current workspace{context.expression ? `: ${context.expression.slice(0, 26)}` : ''}
              </span>
            </label>
            <div className="flex items-end gap-2 p-1.5 rounded-2xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]">
              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendPrompt(input, includeContext);
                  }
                }}
                placeholder="Ask a math question…"
                className="flex-1 resize-none bg-transparent px-2 py-1.5 text-sm focus:outline-none max-h-28"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading}
                aria-label="Send message"
                className="w-8 h-8 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white flex items-center justify-center disabled:opacity-40 shrink-0"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            </div>
          </form>
        </>
      )}
    </aside>
  );
}
