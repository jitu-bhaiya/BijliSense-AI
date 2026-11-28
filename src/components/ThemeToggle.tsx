import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';

export function ThemeToggle({ variant = 'segmented' }: { variant?: 'segmented' | 'compact' }) {
  const { theme, setTheme, toggleTheme } = useTheme();
  const { t } = useLanguage();

  if (variant === 'compact') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={
          theme === 'light'
            ? t('Switch to Dark Mode', 'डार्क मोड चालू करें')
            : t('Switch to Bright Mode', 'लाइट मोड चालू करें')
        }
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
      >
        {theme === 'light' ? (
          <>
            <Moon className="h-3.5 w-3.5 text-slate-600" />
            <span>{t('Dark', 'डार्क')}</span>
          </>
        ) : (
          <>
            <Sun className="h-3.5 w-3.5 text-amber-400" />
            <span>{t('Bright', 'लाइट')}</span>
          </>
        )}
      </button>
    );
  }

  return (
    <div
      className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0"
      role="group"
      aria-label={t('Theme mode selector', 'थीम चयन')}
    >
      <button
        type="button"
        onClick={() => setTheme('light')}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
          theme === 'light'
            ? 'bg-white text-slate-900 shadow-sm'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
        }`}
      >
        <Sun className="h-3.5 w-3.5 text-amber-500" />
        <span>{t('Bright', 'लाइट')}</span>
      </button>
      <button
        type="button"
        onClick={() => setTheme('dark')}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
          theme === 'dark'
            ? 'bg-slate-900 text-white shadow-sm'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
        }`}
      >
        <Moon className="h-3.5 w-3.5 text-teal-400" />
        <span>{t('Dark', 'डार्क')}</span>
      </button>
    </div>
  );
}
