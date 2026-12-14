import type { Layout, LayoutAxis } from 'plotly.js';
import { UiTheme } from '../types/eda';

export interface ThemePlotTokens {
  paperBg: string;
  plotBg: string;
  gridColor: string;
  lineColor: string;
  textColor: string;
  titleColor: string;
  tickColor: string;
  fontFamily: string;
  primaryColor: string;
  accentCrimson: string;
  accentAmber: string;
  accentEmerald: string;
  paletteOverride?: string[];
}

export function getThemePlotTokens(uiTheme: UiTheme): ThemePlotTokens {
  if (uiTheme === 'dark') {
    return {
      paperBg: '#0F172A',
      plotBg: '#0F172A',
      gridColor: '#1E293B',
      lineColor: '#334155',
      textColor: '#CBD5E1',
      titleColor: '#F1F5F9',
      tickColor: '#94A3B8',
      fontFamily: 'Plus Jakarta Sans, sans-serif',
      primaryColor: '#60A5FA',
      accentCrimson: '#F87171',
      accentAmber: '#FBBF24',
      accentEmerald: '#34D399',
      paletteOverride: [
        '#60A5FA',
        '#FBBF24',
        '#34D399',
        '#F87171',
        '#C084FC',
        '#38BDF8',
        '#FB923C',
      ],
    };
  }

  if (uiTheme === 'nist') {
    return {
      paperBg: '#FFFFFF',
      plotBg: '#FFFFFF',
      gridColor: '#CBD5E1',
      lineColor: '#1E293B',
      textColor: '#1E293B',
      titleColor: '#003366',
      tickColor: '#1E293B',
      fontFamily: 'JetBrains Mono, ui-monospace, monospace',
      primaryColor: '#003366',
      accentCrimson: '#990000',
      accentAmber: '#B45309',
      accentEmerald: '#006633',
      paletteOverride: [
        '#003366',
        '#990000',
        '#006633',
        '#CC6600',
        '#4B0082',
        '#336699',
      ],
    };
  }

  if (uiTheme === 'win95') {
    return {
      paperBg: '#FFFFFF',
      plotBg: '#FFFFFF',
      gridColor: '#C0C0C0',
      lineColor: '#000000',
      textColor: '#000000',
      titleColor: '#000080',
      tickColor: '#000000',
      fontFamily: 'Tahoma, MS Sans Serif, sans-serif',
      primaryColor: '#000080',
      accentCrimson: '#800000',
      accentAmber: '#808000',
      accentEmerald: '#008000',
      paletteOverride: [
        '#000080',
        '#800000',
        '#008000',
        '#008080',
        '#800080',
        '#808000',
      ],
    };
  }

  return {
    paperBg: '#FFFFFF',
    plotBg: '#FFFFFF',
    gridColor: '#F1F5F9',
    lineColor: '#CBD5E1',
    textColor: '#334155',
    titleColor: '#0F172A',
    tickColor: '#64748B',
    fontFamily: 'Plus Jakarta Sans, sans-serif',
    primaryColor: '#1D4ED8',
    accentCrimson: '#DC2626',
    accentAmber: '#D97706',
    accentEmerald: '#16A34A',
  };
}

export function getThemeAxisConfig(uiTheme: UiTheme): Partial<LayoutAxis> {
  const t = getThemePlotTokens(uiTheme);
  if (uiTheme === 'nist') {
    return {
      showgrid: true,
      gridcolor: t.gridColor,
      gridwidth: 1,
      zeroline: false,
      showline: true,
      mirror: 'allticks',
      linecolor: t.lineColor,
      linewidth: 1.2,
      ticks: 'inside',
      ticklen: 5,
      tickcolor: t.lineColor,
      tickfont: { size: 10, color: t.tickColor, family: t.fontFamily },
      title: { font: { size: 11, color: t.titleColor, family: t.fontFamily } },
    };
  }

  if (uiTheme === 'win95') {
    return {
      showgrid: true,
      gridcolor: '#DFDFDF',
      gridwidth: 1,
      zeroline: false,
      showline: true,
      mirror: true,
      linecolor: '#000000',
      linewidth: 1,
      ticks: 'outside',
      ticklen: 4,
      tickcolor: '#000000',
      tickfont: { size: 10, color: '#000000', family: t.fontFamily },
      title: { font: { size: 11, color: '#000080', family: t.fontFamily } },
    };
  }

  if (uiTheme === 'dark') {
    return {
      showgrid: true,
      gridcolor: t.gridColor,
      zeroline: false,
      showline: true,
      linecolor: t.lineColor,
      linewidth: 1,
      tickfont: { size: 11, color: t.tickColor, family: t.fontFamily },
      title: { font: { size: 12, color: t.titleColor, family: t.fontFamily } },
    };
  }

  return {
    showgrid: true,
    gridcolor: t.gridColor,
    zeroline: false,
    showline: false,
    tickfont: { size: 11, color: t.tickColor, family: t.fontFamily },
    title: { font: { size: 12, color: t.titleColor, family: t.fontFamily } },
  };
}

export function applyThemeToLayout(
  layout: Partial<Layout>,
  uiTheme: UiTheme
): Partial<Layout> {
  const t = getThemePlotTokens(uiTheme);
  const axisTheme = getThemeAxisConfig(uiTheme);

  const existingTitle =
    typeof layout.title === 'object' && layout.title !== null ? layout.title : {};

  return {
    ...layout,
    paper_bgcolor: t.paperBg,
    plot_bgcolor: t.plotBg,
    font: {
      family: t.fontFamily,
      size: uiTheme === 'nist' || uiTheme === 'win95' ? 11 : 12,
      color: t.textColor,
    },
    title: {
      ...existingTitle,
      x: uiTheme === 'nist' || uiTheme === 'win95' ? 0.5 : 0.02,
      xanchor: uiTheme === 'nist' || uiTheme === 'win95' ? 'center' : 'left',
      font: {
        family: t.fontFamily,
        size: uiTheme === 'nist' || uiTheme === 'win95' ? 12 : 14,
        color: t.titleColor,
      },
    },
    xaxis: {
      ...axisTheme,
      ...(layout.xaxis ?? {}),
    },
    yaxis: {
      ...axisTheme,
      ...(layout.yaxis ?? {}),
    },
    legend: {
      ...(layout.legend ?? {}),
      font: {
        size: uiTheme === 'nist' || uiTheme === 'win95' ? 10 : 11,
        color: t.textColor,
        family: t.fontFamily,
      },
    },
  };
}
