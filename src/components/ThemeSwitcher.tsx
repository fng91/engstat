import React from 'react';
import { BookOpen, Monitor, Moon, Sun } from 'lucide-react';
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
  const options: Array<{
    id: UiTheme;
    label: string;
    title: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'light', label: 'Light', title: 'Studio Light theme', icon: Sun },
    { id: 'dark', label: 'Dark', title: 'Dark Mode theme', icon: Moon },
    {
      id: 'nist',
      label: 'NIST',
      title: 'NIST Engineering Statistics Handbook style',
      icon: BookOpen,
    },
    {
      id: 'win95',
      label: 'Win95',
      title: 'Classic Windows 95 engineering desktop style',
      icon: Monitor,
    },
    {
      id: 'win98',
      label: 'Win98',
      title: 'Windows 98 workstation theme',
      icon: Monitor,
    },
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

      <div
        role="group"
        aria-label="Interface theme"
        className="inline-flex items-center gap-0.5 rounded-md border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800 nist:rounded-none nist:border-slate-500 nist:bg-[#E5E2DA] win95:rounded-none win95:border-[#808080] win95:bg-[#DFDFDF]"
      >
        {options.map((opt) => {
          const Icon = opt.icon;
          const active = uiTheme === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              title={opt.title}
              onClick={() => onChangeTheme(opt.id)}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 nist:rounded-none win95:rounded-none ${
                active
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100 nist:bg-[#003366] nist:text-white nist:shadow-none win95:bg-[#000080] win95:text-white win95:shadow-none'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 nist:text-slate-800 nist:hover:bg-white/60 win95:text-black win95:hover:bg-[#C0C0C0]'
              }`}
            >
              <Icon className="h-3 w-3" />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
