import React from 'react';
import { BookOpen } from 'lucide-react';
import { UiTheme } from '../types/eda';

interface ThemeSwitcherProps {
  uiTheme: UiTheme;
  onChangeTheme: (next: UiTheme) => void;
  onOpenNistHandbook?: () => void;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({
  uiTheme,
  onChangeTheme,
  onOpenNistHandbook,
}) => {
  const options: Array<{ id: UiTheme; label: string }> = [
    { id: 'light', label: 'Light' },
    { id: 'dark', label: 'Dark' },
    { id: 'nist', label: 'NIST' },
    { id: 'win95', label: 'Windows 95' },
  ];

  return (
    <div className="inline-flex items-center gap-2 shrink-0">
      {onOpenNistHandbook && (
        <button
          type="button"
          onClick={onOpenNistHandbook}
          title="Open NIST/SEMATECH Engineering Statistics Handbook Reference"
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 nist:rounded-none nist:border-[#003366] nist:text-[#003366] win95:rounded-none win95:border-[#808080] win95:bg-[#C0C0C0] win95:text-black"
        >
          <BookOpen className="h-3 w-3" />
          <span>NIST Handbook</span>
        </button>
      )}

      <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 nist:text-slate-800 win95:text-black">
        <span className="sr-only">Interface theme</span>
        <select
          aria-label="Interface theme"
          value={uiTheme}
          onChange={(event) => onChangeTheme(event.target.value as UiTheme)}
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 nist:rounded-none nist:border-slate-500 nist:bg-[#E5E2DA] nist:text-black win95:rounded-none win95:border-[#808080] win95:bg-[#DFDFDF] win95:text-black"
        >
          {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </label>
    </div>
  );
};

