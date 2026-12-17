import { LogIn, LogOut, Moon, Sun } from 'lucide-react';
import type { AngleMode, AuthUser, UserPreferences } from '../types.ts';

interface SettingsViewProps {
  preferences: UserPreferences;
  onUpdate: (patch: Partial<UserPreferences>) => void;
  user: AuthUser | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

const SHORTCUTS = [
  ['Enter', 'Evaluate current expression'],
  ['Shift + Enter', 'Insert a new line inside the expression editor'],
  ['Esc', 'Clear entry (CE)'],
  ['Shift + Esc', 'All clear (AC), resets Ans'],
  ['Ctrl / Cmd + Z', 'Undo expression edit'],
  ['Ctrl / Cmd + Shift + Z', 'Redo expression edit'],
  ['F9', 'Toggle sign (+/−)'],
  ['x = value', 'Assign a custom reusable variable'],
  ['*, /, ^, mod', 'Multiply, divide, exponent, modulus'],
  ['pi, e, phi, i', 'Mathematical constants and imaginary unit'],
];

export function SettingsView({ preferences, onUpdate, user, onSignIn, onSignOut }: SettingsViewProps) {
  return (
    <div className="space-y-6 max-w-3xl">
      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#38383A] divide-y divide-[#E5E5EA] dark:divide-[#38383A]">
        {/* Appearance */}
        <div className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold">Appearance</h2>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">Switch between light and graphite dark mode.</p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-[#E5E5EA]/70 dark:bg-[#2C2C2E] gap-0.5">
            <button
              type="button"
              onClick={() => onUpdate({ theme: 'light' })}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg ${
                preferences.theme === 'light' ? 'bg-white text-[#1D1D1F] shadow-xs' : 'text-[#A1A1A6]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" /> Light
            </button>
            <button
              type="button"
              onClick={() => onUpdate({ theme: 'dark' })}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg ${
                preferences.theme === 'dark' ? 'bg-[#1C1C1E] text-[#F5F5F7] shadow-xs' : 'text-[#6E6E73]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" /> Dark
            </button>
          </div>
        </div>

        {/* Angle unit */}
        <div className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold">Default angle unit</h2>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">Applies to trigonometric and complex argument readouts.</p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-[#E5E5EA]/70 dark:bg-[#2C2C2E] gap-0.5">
            {(['DEG', 'RAD', 'GRAD'] as AngleMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onUpdate({ angleMode: m })}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${
                  preferences.angleMode === m
                    ? 'bg-white dark:bg-[#1C1C1E] text-[#007AFF] dark:text-[#0A84FF]'
                    : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* Precision */}
        <div className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold">Display precision</h2>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">Significant digits displayed (internal math uses 50-digit decimals).</p>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={2}
              max={18}
              value={preferences.decimalPrecision}
              onChange={(e) => onUpdate({ decimalPrecision: Number(e.target.value) })}
              aria-label="Decimal precision"
              className="w-36 accent-[#007AFF]"
            />
            <span className="font-mono text-sm font-semibold w-8 text-right num-tabular">
              {preferences.decimalPrecision}
            </span>
          </div>
        </div>

        {/* Scientific notation */}
        <label className="p-5 flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <h2 className="text-sm font-semibold">Scientific notation by default</h2>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">Always format decimal results as m × 10ⁿ.</p>
          </div>
          <input
            type="checkbox"
            checked={preferences.scientificNotation}
            onChange={(e) => onUpdate({ scientificNotation: e.target.checked })}
            className="w-4 h-4 accent-[#007AFF]"
          />
        </label>

        {/* AI Assistant */}
        <label className="p-5 flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <h2 className="text-sm font-semibold">Enable AI Mathematics Assistant</h2>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
              When disabled, all deterministic math, graphing, algebra, calculus, statistics, and financial tools stay available.
            </p>
          </div>
          <input
            type="checkbox"
            checked={preferences.aiEnabled}
            onChange={(e) => onUpdate({ aiEnabled: e.target.checked })}
            className="w-4 h-4 accent-[#007AFF]"
          />
        </label>

        {/* Account */}
        <div className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold">Account &amp; cloud sync</h2>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
              {user ? `Signed in as ${user.name || user.email}` : 'Sign in with Google to save history, formulas, workspaces, and preferences.'}
            </p>
          </div>
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl border border-[#E5E5EA] dark:border-[#38383A] hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign out
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white"
            >
              <LogIn className="w-3.5 h-3.5" /> Sign in with Google
            </button>
          )}
        </div>
      </div>

      {/* Keyboard shortcuts */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#38383A] p-5 space-y-3">
        <h2 className="text-sm font-semibold">Keyboard shortcuts</h2>
        <div className="divide-y divide-[#E5E5EA]/70 dark:divide-[#38383A]/70 text-sm">
          {SHORTCUTS.map(([key, desc]) => (
            <div key={key} className="py-2 flex items-center justify-between gap-4">
              <span className="text-[#6E6E73] dark:text-[#A1A1A6]">{desc}</span>
              <kbd className="font-mono text-xs px-2 py-1 rounded-md bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] whitespace-nowrap">
                {key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
