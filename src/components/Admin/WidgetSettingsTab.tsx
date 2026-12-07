import React, { useEffect, useMemo, useState } from 'react';
import type { TagConfig, Transaction, WidgetConfig, WidgetTheme } from '../../types';
import {
  SCRIPTABLE_DEVICE_PRESETS,
  simulateLedgerWidgets,
  type ScriptableDevicePreset,
} from '../../features/widget/scriptable-simulator';
import { ScriptableWidgetPreview } from '../../features/widget/ScriptableWidgetPreview';

interface WidgetSettingsTabProps {
  transactions: Transaction[];
  tagConfig: TagConfig;
  widgetConfig: WidgetConfig;
  saving: boolean;
  onSave: (nextConfig: WidgetConfig) => Promise<void>;
}

const THEME_OPTIONS: { value: WidgetTheme; label: string; desc: string }[] = [
  {
    value: 'bento',
    label: '轻灰便当卡片（方案 2 · Soft Bento）',
    desc: '浅灰外托盘包裹独立圆角白卡，搭配 DIN Alternate 金融数字 + 苹方，2×5 表格依然清爽隔离。',
  },
  {
    value: 'paper',
    label: '暖纸极简账本（方案 3 · Warm Paper）',
    desc: '暖米白纸感 + 暖灰细线分隔 + 左侧收支竖色标，搭配 DIN Alternate 金融数字，柔和耐看。',
  },
  {
    value: 'lcd',
    label: '复古 LCD 掌机（方案 C · Retro LCD）',
    desc: '哑光灰硬件外壳 + 同心圆角豆绿 LCD 屏与点阵底纹，复古工业质感。',
  },
  {
    value: 'platinum',
    label: '经典 Platinum 窗口（Classic Platinum）',
    desc: 'Mac OS 8/9 银灰窗体与网页端同源，同心圆角 + 居中条纹标题栏。',
  },
];

type PreviewWallpaper = 'purple' | 'light' | 'dark';

export const WidgetSettingsTab: React.FC<WidgetSettingsTabProps> = ({
  transactions,
  tagConfig,
  widgetConfig,
  saving,
  onSave,
}) => {
  const [draftTheme, setDraftTheme] = useState<WidgetTheme>(widgetConfig.theme || 'bento');
  const [wallpaper, setWallpaper] = useState<PreviewWallpaper>('purple');
  const [devicePresetId, setDevicePresetId] =
    useState<ScriptableDevicePreset['id']>('iphone-pro-max');
  const [selectedSmallKey, setSelectedSmallKey] = useState<string>('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setDraftTheme(widgetConfig.theme || 'bento');
    setLocalError(null);
  }, [widgetConfig]);

  const isDirty = draftTheme !== (widgetConfig.theme || 'bento');

  // 直接在浏览器沙箱中执行真实 scriptable-widget/ledger_widget.js，1:1 复刻 Scriptable 渲染结果
  const simulation = useMemo(
    () =>
      simulateLedgerWidgets({
        transactions,
        tagConfig,
        theme: draftTheme,
        smallCategory: selectedSmallKey,
        devicePresetId,
      }),
    [transactions, tagConfig, draftTheme, selectedSmallKey, devicePresetId]
  );

  const effectiveSmallKey = useMemo(() => {
    if (
      selectedSmallKey &&
      simulation.medium.items.some((it) => it.rawKey === selectedSmallKey)
    ) {
      return selectedSmallKey;
    }
    return simulation.medium.items[0]?.rawKey || '';
  }, [selectedSmallKey, simulation.medium.items]);

  const selectedThemeMeta =
    THEME_OPTIONS.find((opt) => opt.value === draftTheme) || THEME_OPTIONS[0];

  const handleSave = async () => {
    setLocalError(null);
    try {
      await onSave({ theme: draftTheme });
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : '保存失败');
    }
  };

  return (
    <>
      <div className="pt-strip" style={{ background: '#eee' }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <b>UI 主题:</b>
          <select
            className="pt-input"
            value={draftTheme}
            onChange={(e) => setDraftTheme(e.target.value as WidgetTheme)}
            style={{ minWidth: 230 }}
          >
            {THEME_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <span>Small 预览标签:</span>
          <select
            className="pt-input"
            value={effectiveSmallKey}
            onChange={(e) => setSelectedSmallKey(e.target.value)}
            style={{ minWidth: 110 }}
          >
            {simulation.medium.items.map((it) => (
              <option key={it.rawKey} value={it.rawKey}>
                {it.label}
              </option>
            ))}
          </select>
        </label>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <span>模拟机型:</span>
          <select
            className="pt-input"
            value={devicePresetId}
            onChange={(e) => setDevicePresetId(e.target.value as ScriptableDevicePreset['id'])}
            style={{ minWidth: 185 }}
          >
            {SCRIPTABLE_DEVICE_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
        </label>

        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className={`pt-btn tab${wallpaper === 'purple' ? ' on' : ''}`}
            onClick={() => setWallpaper('purple')}
          >
            紫色壁纸
          </button>
          <button
            type="button"
            className={`pt-btn tab${wallpaper === 'light' ? ' on' : ''}`}
            onClick={() => setWallpaper('light')}
          >
            浅色壁纸
          </button>
          <button
            type="button"
            className={`pt-btn tab${wallpaper === 'dark' ? ' on' : ''}`}
            onClick={() => setWallpaper('dark')}
          >
            深色壁纸
          </button>
        </span>

        <button
          type="button"
          className={`pt-btn tab${isDirty ? ' primary' : ''}`}
          style={{ marginLeft: 'auto' }}
          disabled={saving || !isDirty}
          onClick={() => void handleSave()}
        >
          {saving ? '保存中…' : isDirty ? '保存组件设置 *' : '保存组件设置'}
        </button>
      </div>

      {localError && (
        <div
          style={{
            padding: '6px 12px',
            borderBottom: '1px solid #262626',
            background: '#fee2e2',
            color: '#991b1b',
            fontWeight: 'bold',
            fontSize: 11,
          }}
        >
          {localError}
        </div>
      )}

      <div className="pt-admin-panel-body">
        <div className="pt-tag-mgr-stack">
          <section className="pt-tag-section">
            <div className="pt-tag-section-head">
              <h3>Scriptable 引擎实时仿真 · {selectedThemeMeta.label}</h3>
              <p>
                直接运行 <code>ledger_widget.js v{simulation.version}</code> 真实渲染树与{' '}
                <code>DrawContext</code> 画布（数据源：{simulation.month}
                {simulation.isFallbackDemo ? ' 演示数据' : ' 真实账本汇总'}，Medium 动态布局{' '}
                <b>2×{simulation.medium.rows}</b>）
              </p>
            </div>
            <div className={`pt-widget-preview-stage wp-${wallpaper}`}>
              <div className="pt-widget-preview-slot">
                <ScriptableWidgetPreview
                  widget={simulation.small.widget}
                  width={simulation.small.width}
                  height={simulation.small.height}
                  outerRadius={simulation.outerRadius}
                />
                <span className="pt-widget-preview-cap">
                  Small · {simulation.small.width}×{simulation.small.height}pt
                </span>
              </div>
              <div className="pt-widget-preview-slot">
                <ScriptableWidgetPreview
                  widget={simulation.medium.widget}
                  width={simulation.medium.width}
                  height={simulation.medium.height}
                  outerRadius={simulation.outerRadius}
                />
                <span className="pt-widget-preview-cap">
                  Medium · {simulation.medium.width}×{simulation.medium.height}pt（动态 2×
                  {simulation.medium.rows}）
                </span>
              </div>
            </div>
          </section>

          <section className="pt-tag-section">
            <div className="pt-tag-section-head">
              <h3>手机端 Scriptable Loader 同步说明</h3>
              <p>
                字体统一采用 <b>DIN Alternate 金融数字 + 苹方</b>（iOS 原生内置，无需额外安装字体）。
              </p>
            </div>
            <div style={{ padding: '10px 12px', fontSize: 12, lineHeight: 1.7, color: '#333' }}>
              <div>
                1. 将手机端 <code>ledger_widget_loader.js</code> 顶部的主题常量设为{' '}
                <code>const THEME = &apos;AUTO&apos;;</code>，即可自动同步本页面所选的 UI 主题。
              </div>
              <div>
                2. 如需某个桌面小组件单独使用其他主题，可在 iOS 桌面「编辑小组件 → Parameter」填写{' '}
                <code>theme=bento</code> / <code>theme=paper</code> / <code>theme=lcd</code> /{' '}
                <code>theme=platinum</code>。
              </div>
            </div>
          </section>
        </div>
      </div>

      <div className="pt-statusbar">
        <span>
          当前已选主题: <b>{draftTheme}</b> · 仿真引擎: Scriptable Runtime (v{simulation.version})
        </span>
        <span>{isDirty ? '有未保存修改' : '已同步'}</span>
      </div>
    </>
  );
};
