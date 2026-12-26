import React from 'react';
import {
  BatteryCharging,
  Books,
  Check,
  CloudRain,
  Crosshair,
  Cube,
  FileText,
  Headphones,
  Leaf,
  MoonStars,
  Palette,
  PauseCircle,
  Plant,
  Printer,
  SpeakerHigh,
  SpeakerLow,
  SpeakerSlash,
  SquaresFour,
  Sun,
  Timer,
  Tree,
  WarningCircle,
  Waveform,
} from '@phosphor-icons/react';
import { useStudyStore } from '../../../store/useStudyStore';
import type {
  AmbientSoundType,
  DashboardMode,
  GreenhouseViewMode,
} from '../../../types';

const AMBIENT_SOUND_CHOICES: Array<{
  mode: AmbientSoundType;
  label: string;
  hint: string;
  icon: React.ComponentType<{
    size?: number;
    weight?: 'regular' | 'duotone';
    className?: string;
  }>;
}> = [
  { mode: 'off', label: '静音', hint: '关闭背景音', icon: SpeakerSlash },
  { mode: 'rain', label: '深夜雨声', hint: '粉红雨幕', icon: CloudRain },
  { mode: 'library', label: '图书馆', hint: '温暖底噪', icon: Books },
  { mode: 'forest', label: '森林溪流', hint: '轻风松声', icon: Tree },
  { mode: 'alpha', label: 'Alpha 专注', hint: '10Hz 脑波', icon: Waveform },
];

export interface AppearanceFocusTabProps {
  pulsingSectionId: string | null;
}

export const AppearanceFocusTab: React.FC<AppearanceFocusTabProps> = ({
  pulsingSectionId,
}) => {
  const {
    state,
    theme,
    setTheme,
    dashboardMode,
    setDashboardMode,
    render3dEnabled,
    setRender3dEnabled,
    greenhouseViewMode,
    setGreenhouseViewMode,
    ambientSound,
    ambientVolume,
    setAmbientSound,
    setAmbientVolume,
    setFocusStudioOpen,
    exportMistakePaper,
    exportMarkdownNotes,
    updateSettings,
  } = useStudyStore();

  const { supervision } = state;
  const activeDashboardMode: DashboardMode =
    dashboardMode ?? state.dashboardMode ?? 'full';
  const activeGreenhouseViewMode: GreenhouseViewMode =
    greenhouseViewMode ?? state.greenhouseViewMode ?? '2d';
  const render3dSectionPulse = pulsingSectionId === 'render-3d-settings';

  return (
    <div className="space-y-6" role="tabpanel" aria-label="外观与专注设置">
      {/* Section 0: Theme Appearance, Default Ambient Sound & Quick Academic Exports */}
      <section id="appearance-settings" className="qh-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Palette size={20} weight="duotone" className="text-[#1B7F5C]" />
            <div>
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                外观主题、沉浸白噪音与学情快捷导出
              </h2>
              <p className="text-[12.5px] text-[#52665E]">
                支持浅色学术与护眼深林夜间双主题、离线 Web Audio 白噪音试听以及 A4 错题卷 / Markdown 笔记一键导出
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setFocusStudioOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#E7F4EE] hover:bg-[#D9EFE4] border border-[#B9DEC9] text-[12px] font-semibold text-[#15694B] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
          >
            <Headphones size={14} weight="duotone" />
            <span>打开沉浸自习室</span>
          </button>
        </div>

        {/* Theme Picker: Light Botanical vs Deep Forest Dark */}
        <div
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
          role="radiogroup"
          aria-label="外观主题切换"
        >
          <button
            type="button"
            role="radio"
            aria-checked={theme === 'light'}
            onClick={() => setTheme('light')}
            className={`text-left rounded-[13px] p-4 border transition flex items-start justify-between gap-3 qh-focus-ring ${
              theme === 'light'
                ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
            }`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div
                className="w-11 h-11 rounded-[10px] border p-1.5 flex flex-col justify-between shrink-0"
                style={{ backgroundColor: '#F7F9F7', borderColor: '#DCE5DF' }}
              >
                <div
                  className="h-2 w-full rounded"
                  style={{ backgroundColor: '#1B7F5C' }}
                />
                <div className="flex gap-1">
                  <div
                    className="h-3 flex-1 rounded border"
                    style={{ backgroundColor: '#FFFFFF', borderColor: '#DCE5DF' }}
                  />
                  <div
                    className="h-3 w-3 rounded"
                    style={{ backgroundColor: '#E7F4EE' }}
                  />
                </div>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Sun size={15} weight="duotone" className="text-[#1B7F5C]" />
                  <span className="text-[14px] font-semibold text-[#14241E]">
                    浅色学术（Botanical Light）
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-[#52665E] leading-relaxed">
                  柔和草本白底（#F7F9F7）与植物翠绿主色，适合白天图书馆与强光环境高效刷题。
                </p>
              </div>
            </div>
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 mt-0.5 ${
                theme === 'light'
                  ? 'bg-[#1B7F5C] border-[#1B7F5C] text-white'
                  : 'bg-white border-[#C6D4CB]'
              }`}
            >
              {theme === 'light' && <Check size={12} weight="bold" />}
            </span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={theme === 'dark'}
            onClick={() => setTheme('dark')}
            className={`text-left rounded-[13px] p-4 border transition flex items-start justify-between gap-3 qh-focus-ring ${
              theme === 'dark'
                ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
            }`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div
                className="w-11 h-11 rounded-[10px] border p-1.5 flex flex-col justify-between shrink-0"
                style={{ backgroundColor: '#0D1512', borderColor: '#273C33' }}
              >
                <div
                  className="h-2 w-full rounded"
                  style={{ backgroundColor: '#2EA87B' }}
                />
                <div className="flex gap-1">
                  <div
                    className="h-3 flex-1 rounded border"
                    style={{ backgroundColor: '#14201B', borderColor: '#273C33' }}
                  />
                  <div
                    className="h-3 w-3 rounded"
                    style={{ backgroundColor: '#1B2B24' }}
                  />
                </div>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <MoonStars size={15} weight="duotone" className="text-[#1B7F5C]" />
                  <span className="text-[14px] font-semibold text-[#14241E]">
                    护眼深林夜间（Deep Forest Dark）
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-[#52665E] leading-relaxed">
                  低蓝光深林墨绿夜读配色（#0D1512），KaTeX 公式与图表高对比清晰护眼，深夜刷题不刺眼。
                </p>
              </div>
            </div>
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 mt-0.5 ${
                theme === 'dark'
                  ? 'bg-[#1B7F5C] border-[#1B7F5C] text-white'
                  : 'bg-white border-[#C6D4CB]'
              }`}
            >
              {theme === 'dark' && <Check size={12} weight="bold" />}
            </span>
          </button>
        </div>

        {/* Default Procedural Ambient White Noise Selector + Volume */}
        <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Waveform size={16} weight="duotone" className="text-[#1B7F5C]" />
              <span className="text-[13.5px] font-semibold text-[#14241E]">
                默认沉浸白噪音（离线 Web Audio 合成）
              </span>
            </div>
            <span className="font-mono-num text-[11.5px] font-medium text-[#15694B]">
              当前：{AMBIENT_SOUND_CHOICES.find((c) => c.mode === ambientSound)?.label} · 音量{' '}
              {Math.round(ambientVolume * 100)}%
            </span>
          </div>

          <div
            className="grid grid-cols-2 sm:grid-cols-5 gap-2"
            role="radiogroup"
            aria-label="默认沉浸白噪音选择"
          >
            {AMBIENT_SOUND_CHOICES.map((opt) => {
              const Icon = opt.icon;
              const selected = ambientSound === opt.mode;
              return (
                <button
                  key={opt.mode}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setAmbientSound(opt.mode)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-[10px] border text-left transition active:scale-[0.98] qh-focus-ring ${
                    selected
                      ? 'bg-[#E7F4EE] border-[#1B7F5C] text-[#15694B]'
                      : 'bg-white border-[#DCE5DF] text-[#52665E] hover:bg-[#EFF4F0] hover:text-[#14241E]'
                  }`}
                >
                  <Icon size={16} weight={selected ? 'duotone' : 'regular'} className="shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-[#14241E] truncate">
                      {opt.label}
                    </div>
                    <div className="text-[10.5px] text-[#7C8F87] truncate">{opt.hint}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 pt-1">
            <span className="text-[12px] text-[#52665E] shrink-0 inline-flex items-center gap-1">
              {ambientSound === 'off' || ambientVolume === 0 ? (
                <SpeakerSlash size={15} />
              ) : ambientVolume < 0.5 ? (
                <SpeakerLow size={15} />
              ) : (
                <SpeakerHigh size={15} />
              )}
              <span>白噪音音量</span>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(ambientVolume * 100)}
              aria-label="默认白噪音音量"
              onChange={(e) => setAmbientVolume(Number(e.target.value) / 100)}
              className="flex-1 qh-slider"
            />
            <span className="font-mono-num text-[12px] font-semibold text-[#14241E] w-10 text-right">
              {Math.round(ambientVolume * 100)}%
            </span>
          </div>
        </div>

        {/* Quick Export Academic Deliverables */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#E4EDE7]">
          <div className="text-[12.5px] text-[#52665E]">
            一键导出离线复习材料（KaTeX 数学公式完整保真，支持直接 A4 打印或导入 Obsidian）：
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportMistakePaper(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[12.5px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
            >
              <Printer size={15} weight="duotone" />
              <span>导出 A4 错题卷</span>
            </button>
            <button
              type="button"
              onClick={() => exportMarkdownNotes()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[12.5px] font-semibold text-[#14241E] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
            >
              <FileText size={15} weight="duotone" className="text-[#1B7F5C]" />
              <span>导出 Markdown 笔记</span>
            </button>
          </div>
        </div>
      </section>

      {/* Section 0.5: Default Dashboard Mode & Pomodoro Focus Rhythm */}
      <section className="qh-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Timer size={20} weight="duotone" className="text-[#1B7F5C]" />
            <div>
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                默认工作台视角与番茄专注时长
              </h2>
              <p className="text-[12.5px] text-[#52665E]">
                自由选择打开今日督学时的默认视图（全局作战台 / 极简开工），以及单轮沉浸专注默认分钟数
              </p>
            </div>
          </div>
          <span className="font-mono-num text-[11.5px] font-semibold px-2.5 py-1 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]">
            单轮 {supervision.pomodoroMinutes || 45}m · 休息 {supervision.breakMinutes || 10}m
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-3">
            <div className="text-[13px] font-semibold text-[#14241E]">
              今日督学默认启动模式
            </div>
            <div
              role="radiogroup"
              aria-label="今日督学默认启动模式"
              className="grid grid-cols-2 gap-2"
            >
              <button
                type="button"
                role="radio"
                aria-checked={activeDashboardMode === 'full'}
                onClick={() => setDashboardMode('full')}
                className={`flex items-center gap-2 rounded-[10px] border px-3 py-2.5 text-left transition qh-focus-ring ${
                  activeDashboardMode === 'full'
                    ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#15694B]'
                    : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
                }`}
              >
                <SquaresFour size={16} weight="duotone" className="shrink-0" />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-[#14241E]">
                    全局作战台
                  </div>
                  <div className="text-[10.5px] text-[#7C8F87] truncate">
                    任务、热力条与监护全览
                  </div>
                </div>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={activeDashboardMode === 'focus_first'}
                onClick={() => setDashboardMode('focus_first')}
                className={`flex items-center gap-2 rounded-[10px] border px-3 py-2.5 text-left transition qh-focus-ring ${
                  activeDashboardMode === 'focus_first'
                    ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#15694B]'
                    : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
                }`}
              >
                <Crosshair size={16} weight="duotone" className="shrink-0" />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-[#14241E]">
                    极简开工
                  </div>
                  <div className="text-[10.5px] text-[#7C8F87] truncate">
                    仅展示唯一最高优先行动
                  </div>
                </div>
              </button>
            </div>
          </div>

          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-[#14241E]">
                默认单轮番茄专注时长
              </span>
              <span className="font-mono-num text-[12px] font-semibold text-[#15694B]">
                {supervision.pomodoroMinutes || 45} 分钟
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {[25, 35, 45, 50, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => updateSettings({ pomodoroMinutes: mins })}
                  className={`px-3 py-1.5 rounded-[8px] font-mono-num text-[12px] font-medium border transition qh-focus-ring ${
                    (supervision.pomodoroMinutes || 45) === mins
                      ? 'bg-[#1B7F5C] text-white border-[#1B7F5C]'
                      : 'bg-white text-[#52665E] border-[#DCE5DF] hover:bg-[#EFF4F0]'
                  }`}
                >
                  {mins} 分钟
                </button>
              ))}
            </div>
            <p className="text-[11.5px] text-[#52665E]">
              推荐 45 分钟贴合考研单题群深度推导节律，开启快速专注或极简开工时自动套用。
            </p>
          </div>
        </div>
      </section>

      {/* Section 0.8: 3D Hardware Rendering & 2D Power-Saving Master Switch */}
      <section
        id="render-3d-settings"
        data-testid="render-3d-settings"
        className={`qh-card p-6 space-y-5 transition ${
          render3dSectionPulse
            ? 'border-[#1B7F5C] ring-2 ring-[#1B7F5C]/25'
            : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cube size={20} weight="duotone" className="text-[#1B7F5C]" />
            <div>
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                3D 硬件渲染与省电降级
              </h2>
              <p className="text-[12.5px] text-[#52665E]">
                统一管理数学二 3D 积分实验室、南大生物 3D 分子解剖台、知识树机理微动画与 3D 青禾生态缸的 WebGL 硬件渲染策略
              </p>
            </div>
          </div>
          <span
            className={`font-mono-num inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap ${
              render3dEnabled
                ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                : 'bg-[#FEF6E7] text-[#9A5507] border-[#F2D6A2]'
            }`}
          >
            {render3dEnabled ? (
              <Cube size={13} weight="fill" />
            ) : (
              <BatteryCharging size={13} weight="fill" />
            )}
            <span>
              {render3dEnabled ? '3D 硬件渲染开启' : '2D 极速省电降级'}
            </span>
          </span>
        </div>

        {/* Master 3D / 2D Power-Saving Radio Cards */}
        <div
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
          role="radiogroup"
          aria-label="3D 硬件渲染总开关"
        >
          <button
            type="button"
            role="radio"
            aria-checked={render3dEnabled}
            data-testid="toggle-render-3d-on"
            onClick={() => setRender3dEnabled(true)}
            className={`text-left rounded-[13px] p-4 border transition flex items-start justify-between gap-3 qh-focus-ring ${
              render3dEnabled
                ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
            }`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C] flex items-center justify-center shrink-0">
                <Cube size={20} weight="duotone" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[14px] font-semibold text-[#14241E]">
                    3D 硬件渲染开启
                  </span>
                  <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]">
                    默认推荐
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-[#52665E] leading-relaxed">
                  按需懒加载 Three.js WebGL 引擎，完整体验数二 3D 积分旋转体、南大生物 3D 分子爆炸拆解、知识树微动画与 3D 青禾生态缸；切出标签页或滚出视口时自动暂停 rAF 渲染，不空转耗电。
                </p>
              </div>
            </div>
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 mt-0.5 ${
                render3dEnabled
                  ? 'bg-[#1B7F5C] border-[#1B7F5C] text-white'
                  : 'bg-white border-[#C6D4CB]'
              }`}
            >
              {render3dEnabled && <Check size={12} weight="bold" />}
            </span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={!render3dEnabled}
            data-testid="toggle-render-3d-off"
            onClick={() => setRender3dEnabled(false)}
            className={`text-left rounded-[13px] p-4 border transition flex items-start justify-between gap-3 qh-focus-ring ${
              !render3dEnabled
                ? 'border-2 border-[#1B7F5C] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9]'
            }`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[10px] border border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E] flex items-center justify-center shrink-0">
                <BatteryCharging size={20} weight="duotone" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[14px] font-semibold text-[#14241E]">
                    2D 极速省电降级
                  </span>
                  <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#FEF6E7] text-[#9A5507] border border-[#F2D6A2]">
                    Win11 集显续航优先
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-[#52665E] leading-relaxed">
                  全局停用 WebGL 3D 画布与自动循环微动画，自动切换为 2D KaTeX 精要解析与轻量植物标本卡片，适合图书馆插电池使用 Win11 集显轻薄本长时间刷题（单条机理微动画仍可按需点播）。
                </p>
              </div>
            </div>
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 mt-0.5 ${
                !render3dEnabled
                  ? 'bg-[#1B7F5C] border-[#1B7F5C] text-white'
                  : 'bg-white border-[#C6D4CB]'
              }`}
            >
              {!render3dEnabled && <Check size={12} weight="bold" />}
            </span>
          </button>
        </div>

        {/* Greenhouse Default View Mode & Win11 iGPU Protection Details */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-[#14241E]">
                青禾植物温室默认视图
              </span>
              <span className="font-mono-num text-[11px] font-medium text-[#15694B]">
                {activeGreenhouseViewMode === '3d' ? '3D 生态缸' : '2D 标本（默认）'}
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="青禾植物温室默认视图"
              className="grid grid-cols-2 gap-2"
            >
              <button
                type="button"
                role="radio"
                aria-checked={activeGreenhouseViewMode === '2d'}
                data-testid="greenhouse-mode-2d"
                onClick={() => setGreenhouseViewMode('2d')}
                className={`flex items-center gap-2 rounded-[10px] border px-3 py-2.5 text-left transition qh-focus-ring ${
                  activeGreenhouseViewMode === '2d'
                    ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#15694B]'
                    : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
                }`}
              >
                <Leaf size={16} weight="duotone" className="shrink-0" />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-[#14241E]">
                    2D 省电标本
                  </div>
                  <div className="text-[10.5px] text-[#7C8F87] truncate">
                    默认推荐 · 零 GPU 开销
                  </div>
                </div>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={activeGreenhouseViewMode === '3d'}
                data-testid="greenhouse-mode-3d"
                onClick={() => setGreenhouseViewMode('3d')}
                className={`flex items-center gap-2 rounded-[10px] border px-3 py-2.5 text-left transition qh-focus-ring ${
                  activeGreenhouseViewMode === '3d'
                    ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#15694B]'
                    : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
                }`}
              >
                <Plant size={16} weight="duotone" className="shrink-0" />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-[#14241E]">
                    3D 青禾生态缸
                  </div>
                  <div className="text-[10.5px] text-[#7C8F87] truncate">
                    互动旋转 · 6 阶发育
                  </div>
                </div>
              </button>
            </div>

            {!render3dEnabled && activeGreenhouseViewMode === '3d' ? (
              <div className="flex items-start gap-1.5 rounded-[9px] border border-[#F2D6A2] bg-[#FEF6E7] px-2.5 py-2 text-[11.5px] text-[#9A5507]">
                <WarningCircle size={14} weight="fill" className="shrink-0 mt-0.5" />
                <span>
                  当前总开关处于「2D 极速省电降级」，今日督学生态缸将保持轻量 2D 展示；切回「3D 硬件渲染开启」后即自动生效。
                </span>
              </div>
            ) : (
              <p className="text-[11.5px] text-[#52665E]">
                默认保持 2D 植物标本零显卡唤醒，也可在今日督学温室卡片右上角随时一键切换。
              </p>
            )}
          </div>

          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[#14241E]">
              <PauseCircle size={16} weight="duotone" className="text-[#1B7F5C]" />
              <span>Win11 集显续航保护与自动停帧机制</span>
            </div>
            <ul className="space-y-2 text-[11.5px] leading-relaxed text-[#52665E]">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#1B7F5C] shrink-0" />
                <span>
                  <strong className="text-[#14241E]">切页与离屏自动停帧：</strong>
                  窗口隐藏（<code className="font-mono-num text-[11px]">document.hidden</code>）或 3D 画布滚出视口时自动暂停{' '}
                  <code className="font-mono-num text-[11px]">requestAnimationFrame</code>，杜绝集显后台空转与风扇啸叫。
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#1B7F5C] shrink-0" />
                <span>
                  <strong className="text-[#14241E]">独立按需懒加载：</strong>
                  日常背闪卡、做题与排期绝不加载 Three.js，仅在打开 3D 实验室或切至 3D 生态缸时动态加载并完整释放显存。
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#1B7F5C] shrink-0" />
                <span>
                  <strong className="text-[#14241E]">无 WebGL 静默兜底：</strong>
                  老旧集显驱动或远程桌面无法创建 WebGL 上下文时，自动切换为 2D 学术视图且零报错弹窗。
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
};
