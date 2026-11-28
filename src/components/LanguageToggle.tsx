import React from 'react';
import { Languages } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext.tsx';

export function LanguageToggle({ variant = 'segmented' }: { variant?: 'segmented' | 'compact' }) {
  const { language, setLanguage } = useLanguage();

  if (variant === 'compact') {
    return (
      <div
        className="inline-flex items-center gap-0.5 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shrink-0"
        role="group"
        aria-label="App language selector"
      >
        <Languages className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400 mx-1.5 hidden sm:block shrink-0" />
        <button
          type="button"
          onClick={() => setLanguage('en')}
          className={`px-2 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            language === 'en'
              ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          EN
        </button>
        <button
          type="button"
          onClick={() => setLanguage('hi')}
          className={`px-2 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            language === 'hi'
              ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          हिन्दी
        </button>
      </div>
    );
  }

  return (
    <div
      className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0"
      role="group"
      aria-label="App language selector"
    >
      <Languages className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400 ml-1.5 mr-0.5 shrink-0" />
      <button
        type="button"
        onClick={() => setLanguage('en')}
        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
          language === 'en'
            ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
        }`}
      >
        English
      </button>
      <button
        type="button"
        onClick={() => setLanguage('hi')}
        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
          language === 'hi'
            ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
        }`}
      >
        हिन्दी
      </button>
    </div>
  );
}
