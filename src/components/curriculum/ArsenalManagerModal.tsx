import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowsClockwise,
  BookOpenText,
  Cards,
  CaretDown,
  CaretUp,
  Check,
  CheckCircle,
  Copy,
  Dna,
  FileText,
  Flask,
  Lightning,
  MathOperations,
  Package,
  Scales,
  ShieldCheck,
  Sparkle,
  Translate,
  Warning,
  X,
} from '@phosphor-icons/react';
import {
  loadArsenalPack,
  type PoliticsAnalysisFramework,
} from '../../data/arsenal/index';
import { useStudyStore } from '../../store/useStudyStore';
import type { ArsenalPackId } from '../../types';

export interface ArsenalManagerModalProps {
  open: boolean;
  onClose: () => void;
  initialHighlightPack?: ArsenalPackId;
  onInstalled?: (result: {
    packId: ArsenalPackId;
    addedQuestions: number;
    addedFlashcards: number;
    message: string;
  }) => void;
}

interface ArsenalPackDisplayMeta {
  id: ArsenalPackId;
  title: string;
  subjectLabel: string;
  countBadge: string;
  sizeLabel: string;
  description: string;
  highlights: string[];
  icon: React.ComponentType<{
    size?: number;
    weight?: 'regular' | 'duotone' | 'bold' | 'fill';
    className?: string;
  }>;
}

const ALL_30_LISTS: readonly number[] = Array.from({ length: 30 }, (_, i) => i + 1);

const ARSENAL_PACK_ITEMS: ArsenalPackDisplayMeta[] = [
  {
    id: 'eng1_vocab_1200',
    title: '英语一 1,200 高频核心词库',
    subjectLabel: '考研英语一 · FSRS 闪卡',
    countBadge: '1,200 词 · 30 Lists',
    sizeLabel: '按 List 1–30 勾选懒加载',
    description:
      '按真题考频分为核心高频（List 1–10）、进阶高频（List 11–20）、冲刺拔高（List 21–30）共 30 组 × 40 词，含音标、熟词僻义、词根词缀联想与外刊例句。',
    highlights: ['熟词僻义标注', '词根词缀速记', '支持按 List 自由勾选装入'],
    icon: Translate,
  },
  {
    id: 'eng1_readings_20',
    title: '英语一 14 篇全新外刊精读（→ 20 篇）',
    subjectLabel: '考研英语一 · 阅读题库',
    countBadge: '+14 篇 · +60 题',
    sizeLabel: '独立懒加载 Chunk',
    description:
      'Economist / Nature / Science 学术外刊风格，覆盖 CRISPR 育种伦理、AlphaFold、土壤微生物组、学术复现危机等高频语境，60 题均配精确原文定位句。',
    highlights: ['6 基础 + 14 扩展 = 20 篇', '100% 原文定位句高亮', '长难句逐层拆解'],
    icon: BookOpenText,
  },
  {
    id: 'math2_mother_120',
    title: '数学二 45 道一题多解母题（→ 125 题）',
    subjectLabel: '考研数学二 · 母题精析',
    countBadge: '+45 母题 · → 125 题',
    sizeLabel: '独立懒加载 Chunk',
    description:
      '全覆盖高数 9 讲与线代 3 讲，每道母题均经数值脚本验算，内置「考场巧解 + 稳妥通法 + 命题陷阱」三维精析与解答题步骤分采分细则。',
    highlights: ['考场巧解', '稳妥通法', '命题陷阱'],
    icon: MathOperations,
  },
  {
    id: 'nju_bio_500_cards',
    title: '南大生物 500 张深度专业闪卡',
    subjectLabel: '南大生物学 · FSRS 闪卡',
    countBadge: '+500 张深度闪卡',
    sizeLabel: '独立懒加载 Chunk',
    description:
      '系统覆盖王镜岩生化、朱玉贤分子生物学、翟中和细胞生物学、遗传学与现代组学技术，内置 KaTeX 生化动力学公式与易混概念辨析。',
    highlights: ['生化 / 分子 / 细胞 / 组学', 'KaTeX 公式渲染', '零重复自动并入 FSRS'],
    icon: Dna,
  },
  {
    id: 'nju_bio_exp_20',
    title: '南大生物 14 套实验设计全案（→ 20 套）',
    subjectLabel: '南大生物学 · 实验设计舱',
    countBadge: '+14 套 · → 20 套全案',
    sizeLabel: '独立懒加载 Chunk',
    description:
      '新增 ATAC-seq、scRNA-seq、Cryo-EM、IP-MS、光遗传学、FRAP、双突变遗传上位性与农杆菌浸花转基因拟南芥等 14 套南大 5 步压轴实验范式。',
    highlights: ['6 基础 + 14 扩展 = 20 套', '完整 5 步标准评分细则', '实验舱即时解锁'],
    icon: Flask,
  },
  {
    id: 'politics_traps_150',
    title: '考研政治 150 易混多选陷阱 + 5 大分析框架（→ 186 题）',
    subjectLabel: '考研政治 · 多选陷阱 & 大题模板',
    countBadge: '+150 多选 · 5 框架',
    sizeLabel: '独立懒加载 Chunk',
    description:
      '系统覆盖马原 35 / 新思想 45 / 史纲 35 / 思修 20 / 时政 15 共 150 道高频易混多选陷阱题，逐题拆解「根本/直接/首要/主体/主导」等命题坑，并附 34–38 题 5 大分析题万能框架一键复制。',
    highlights: ['150 道全多选逐题排雷', '5 大分析题模板一键复制', '无缝并入政治刷题与模考'],
    icon: Scales,
  },
];

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

function getListTierMeta(listNum: number): {
  label: string;
  dotClass: string;
} {
  if (listNum <= 10) {
    return { label: '核心高频', dotClass: 'bg-[#1B7F5C]' };
  }
  if (listNum <= 20) {
    return { label: '进阶高频', dotClass: 'bg-[#2EA87B]' };
  }
  return { label: '冲刺拔高', dotClass: 'bg-[#B4690E]' };
}

function renderPackHeading(title: string): React.ReactNode {
  const match = title.match(/^(.*?)(（→\s*[^）]+）)$/);
  if (!match) return title;
  return (
    <>
      {match[1]}
      <span className="whitespace-nowrap">{match[2]}</span>
    </>
  );
}

export const ArsenalManagerModal: React.FC<ArsenalManagerModalProps> = ({
  open,
  onClose,
  initialHighlightPack,
  onInstalled,
}) => {
  const { installedArsenalPacks, installArsenalPack } = useStudyStore();

  const [selectedVocabLists, setSelectedVocabLists] = useState<number[]>(() =>
    ALL_30_LISTS.slice(0, 10)
  );
  const [installingPackId, setInstallingPackId] =
    useState<ArsenalPackId | null>(null);
  const [lastInstallFeedback, setLastInstallFeedback] = useState<{
    packId: ArsenalPackId;
    ok: boolean;
    message: string;
  } | null>(null);
  const [frameworksOpen, setFrameworksOpen] = useState(false);
  const [frameworksLoading, setFrameworksLoading] = useState(false);
  const [politicsFrameworks, setPoliticsFrameworks] = useState<
    PoliticsAnalysisFramework[]
  >([]);
  const [activeFrameworkId, setActiveFrameworkId] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const ensurePoliticsFrameworksLoaded = async () => {
    if (politicsFrameworks.length > 0) return;
    setFrameworksLoading(true);
    try {
      const loaded = await loadArsenalPack('politics_traps_150');
      if (loaded.packId === 'politics_traps_150') {
        setPoliticsFrameworks(loaded.frameworks);
        if (loaded.frameworks[0]) {
          setActiveFrameworkId((prev) => prev || loaded.frameworks[0].id);
        }
      }
    } finally {
      setFrameworksLoading(false);
    }
  };

  const handleToggleFrameworks = async () => {
    if (frameworksOpen) {
      setFrameworksOpen(false);
      return;
    }
    setFrameworksOpen(true);
    await ensurePoliticsFrameworksLoaded();
  };

  const handleCopyTemplate = async (key: string, text: string) => {
    const ok = await copyTextSafe(text);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    }
  };

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !installingPackId) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, installingPackId, onClose]);

  const installedSet = useMemo(
    () => new Set(installedArsenalPacks),
    [installedArsenalPacks]
  );

  const installedCoreCount = useMemo(
    () => ARSENAL_PACK_ITEMS.filter((p) => installedSet.has(p.id)).length,
    [installedSet]
  );

  const selectedListSet = useMemo(
    () => new Set(selectedVocabLists),
    [selectedVocabLists]
  );

  if (!open) return null;

  const toggleVocabList = (listNum: number) => {
    setSelectedVocabLists((prev) =>
      prev.includes(listNum)
        ? prev.filter((n) => n !== listNum)
        : [...prev, listNum].sort((a, b) => a - b)
    );
  };

  const handleInstallPack = async (packId: ArsenalPackId) => {
    if (installingPackId) return;
    if (packId === 'eng1_vocab_1200' && selectedVocabLists.length === 0) {
      setLastInstallFeedback({
        packId,
        ok: false,
        message: '请至少勾选 1 个词汇 List（如 List 1–10 核心高频）后再装入。',
      });
      return;
    }

    setInstallingPackId(packId);
    setLastInstallFeedback(null);
    try {
      const result = await installArsenalPack(
        packId,
        packId === 'eng1_vocab_1200'
          ? { listNumbers: selectedVocabLists }
          : undefined
      );
      setLastInstallFeedback({
        packId,
        ok: true,
        message: result.message,
      });
      if (packId === 'politics_traps_150') {
        setFrameworksOpen(true);
        void ensurePoliticsFrameworksLoaded();
      }
      onInstalled?.({
        packId,
        addedQuestions: result.addedQuestions,
        addedFlashcards: result.addedFlashcards,
        message: result.message,
      });
    } catch (err) {
      setLastInstallFeedback({
        packId,
        ok: false,
        message:
          err instanceof Error
            ? `装入失败：${err.message}`
            : '装入官方内容包时出现异常，请稍后重试。',
      });
    } finally {
      setInstallingPackId(null);
    }
  };

  const vocabPack = ARSENAL_PACK_ITEMS[0];
  const otherPacks = ARSENAL_PACK_ITEMS.slice(1);
  const vocabInstalled = installedSet.has('eng1_vocab_1200');
  const vocabInstalling = installingPackId === 'eng1_vocab_1200';

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0D1512]/55 backdrop-blur-[3px] p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="arsenal-modal-title"
      data-testid="arsenal-manager-modal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !installingPackId) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[92vh] sm:max-h-[90vh] w-full max-w-[980px] flex-col overflow-hidden rounded-[16px] border border-[var(--qh-border)] bg-[var(--qh-surface)] qh-float-shadow">
        {/* Sticky Header */}
        <div className="shrink-0 flex items-start justify-between gap-3 sm:gap-4 border-b border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-4 sm:px-6 py-3.5 sm:py-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent)]">
              <Package size={21} weight="duotone" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="arsenal-modal-title"
                  className="text-[17px] font-semibold tracking-tight text-[var(--qh-ink)]"
                >
                  官方超级内容军火库
                </h2>
                <span className="font-mono-num inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)] whitespace-nowrap">
                  <Sparkle size={11} weight="fill" className="text-[var(--qh-accent)]" />
                  <span>
                    已装入 {installedCoreCount} / {ARSENAL_PACK_ITEMS.length} 套
                  </span>
                </span>
                <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--qh-ink-secondary)] whitespace-nowrap">
                  按需懒加载 · 零主包膨胀 · 自动去重
                </span>
              </div>
              <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                全量 28 考研高阶语料与母题按独立代码分片封装，仅在点击装入时动态加载并无损合并至当前档案，保留已有 FSRS 记忆曲线。
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={Boolean(installingPackId)}
            onClick={onClose}
            aria-label="关闭官方超级内容军火库"
            className="shrink-0 inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--qh-ink-secondary)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)] disabled:opacity-50"
          >
            <kbd className="font-mono-num text-[10.5px] font-semibold">ESC</kbd>
            <X size={14} weight="bold" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto bg-[var(--qh-canvas)] px-4 sm:px-6 py-4 sm:py-5 space-y-4">
          {/* Live Feedback Banner */}
          {lastInstallFeedback && (
            <div
              data-testid="arsenal-install-feedback"
              className={`flex items-start justify-between gap-3 rounded-[12px] border px-4 py-3 text-xs leading-relaxed ${
                lastInstallFeedback.ok
                  ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                  : 'border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E]'
              }`}
            >
              <div className="flex items-start gap-2 min-w-0">
                {lastInstallFeedback.ok ? (
                  <CheckCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
                ) : (
                  <Warning size={16} weight="fill" className="mt-0.5 shrink-0" />
                )}
                <span className="font-medium">{lastInstallFeedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setLastInstallFeedback(null)}
                aria-label="关闭装入反馈"
                className="shrink-0 opacity-75 hover:opacity-100"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Featured Pack #1: English I 1,200 Words with 30-List Selective Checkbox Grid */}
          <section
            data-arsenal-pack="eng1_vocab_1200"
            className={`rounded-[14px] border bg-[var(--qh-surface)] p-5 space-y-4 transition ${
              initialHighlightPack === 'eng1_vocab_1200'
                ? 'border-[#1B7F5C] ring-1 ring-[#1B7F5C]/25'
                : 'border-[var(--qh-border)]'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] border border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]">
                  <Translate size={20} weight="duotone" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[15px] font-semibold text-[#14241E]">
                      {vocabPack.title}
                    </h3>
                    <span className="font-mono-num rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#15694B]">
                      {vocabPack.countBadge}
                    </span>
                    {vocabInstalled && (
                      <span
                        data-testid="badge-installed-eng1_vocab_1200"
                        className="inline-flex items-center gap-1 rounded-full bg-[#1B7F5C] px-2.5 py-0.5 text-[10.5px] font-semibold text-white"
                      >
                        <Check size={11} weight="bold" />
                        <span>已装入词库</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-[#52665E]">
                    {vocabPack.description}
                  </p>
                </div>
              </div>

              <button
                type="button"
                data-testid="install-pack-eng1_vocab_1200"
                disabled={Boolean(installingPackId) || selectedVocabLists.length === 0}
                onClick={() => void handleInstallPack('eng1_vocab_1200')}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white shadow-xs transition active:scale-[0.98]"
              >
                {vocabInstalling ? (
                  <ArrowsClockwise size={14} className="animate-spin" />
                ) : (
                  <Cards size={14} weight="duotone" />
                )}
                <span>
                  {vocabInstalling
                    ? '正在装入词表...'
                    : `装入已选 ${selectedVocabLists.length} 个 List（约 ${selectedVocabLists.length * 40} 词）`}
                </span>
              </button>
            </div>

            {/* Tier Quick Select Bar */}
            <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11.5px] font-semibold text-[#14241E] mr-1">
                    按 List 1–30 分批勾选：
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedVocabLists([...ALL_30_LISTS])}
                    className="rounded-[7px] border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-1 text-[11px] font-semibold text-[#15694B] transition hover:bg-[#D9EFE4]"
                  >
                    全选 30 Lists (1,200 词)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedVocabLists(ALL_30_LISTS.slice(0, 10))}
                    className="rounded-[7px] border border-[#DCE5DF] bg-white px-2.5 py-1 text-[11px] font-medium text-[#14241E] transition hover:border-[#B9DEC9] hover:text-[#15694B]"
                  >
                    核心高频 L1–10
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedVocabLists(ALL_30_LISTS.slice(10, 20))}
                    className="rounded-[7px] border border-[#DCE5DF] bg-white px-2.5 py-1 text-[11px] font-medium text-[#14241E] transition hover:border-[#B9DEC9] hover:text-[#15694B]"
                  >
                    进阶高频 L11–20
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedVocabLists(ALL_30_LISTS.slice(20, 30))}
                    className="rounded-[7px] border border-[#F2D6A2] bg-[#FEF6E7] px-2.5 py-1 text-[11px] font-medium text-[#B4690E] transition hover:brightness-[0.98]"
                  >
                    冲刺拔高 L21–30
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedVocabLists([])}
                    className="rounded-[7px] border border-[#DCE5DF] bg-white px-2 py-1 text-[11px] font-medium text-[#7C8F87] transition hover:text-[#14241E]"
                  >
                    清空
                  </button>
                </div>

                <span
                  data-testid="vocab-list-selection-count"
                  className="font-mono-num text-[11.5px] font-semibold text-[#15694B]"
                >
                  已勾 {selectedVocabLists.length} / 30 Lists · {selectedVocabLists.length * 40} 词
                </span>
              </div>

              {/* 30-List Compact Checkbox Grid */}
              <div className="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-10 gap-1.5">
                {ALL_30_LISTS.map((listNum) => {
                  const checked = selectedListSet.has(listNum);
                  const tier = getListTierMeta(listNum);
                  return (
                    <label
                      key={listNum}
                      title={`List ${listNum}（${tier.label} · 40 词）`}
                      className={`flex cursor-pointer items-center justify-center gap-1 rounded-[8px] border px-2 py-1.5 text-[11.5px] font-medium transition select-none ${
                        checked
                          ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#15694B] font-semibold'
                          : 'border-[#DCE5DF] bg-white text-[#52665E] hover:border-[#B9DEC9]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleVocabList(listNum)}
                        className="sr-only"
                      />
                      <span
                        className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                          checked ? tier.dotClass : 'bg-[#DCE5DF]'
                        }`}
                      />
                      <span className="font-mono-num">
                        L{String(listNum).padStart(2, '0')}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Other 5 Lazy Official Arsenal Packs Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {otherPacks.map((pack) => {
              const Icon = pack.icon;
              const isInstalled = installedSet.has(pack.id);
              const isInstalling = installingPackId === pack.id;
              const isHighlighted = initialHighlightPack === pack.id;

              return (
                <article
                  key={pack.id}
                  data-arsenal-pack={pack.id}
                  className={`flex flex-col justify-between rounded-[14px] border bg-[var(--qh-surface)] p-4.5 space-y-3.5 transition ${
                    isHighlighted
                      ? 'border-[#1B7F5C] ring-1 ring-[#1B7F5C]/25'
                      : 'border-[var(--qh-border)] hover:border-[#B9DEC9]'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]">
                          <Icon size={18} weight="duotone" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-[#52665E]">
                            {pack.subjectLabel}
                          </div>
                          <h3 className="text-[14px] font-semibold leading-snug text-[#14241E]">
                            {renderPackHeading(pack.title)}
                          </h3>
                        </div>
                      </div>

                      {isInstalled ? (
                        <span
                          data-testid={`badge-installed-${pack.id}`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#1B7F5C] px-2.5 py-0.5 text-[10.5px] font-semibold text-white whitespace-nowrap"
                        >
                          <Check size={11} weight="bold" />
                          <span>已装入</span>
                        </span>
                      ) : (
                        <span className="font-mono-num shrink-0 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[10.5px] font-semibold text-[#15694B] whitespace-nowrap">
                          {pack.countBadge}
                        </span>
                      )}
                    </div>

                    <p className="text-xs leading-relaxed text-[#52665E]">
                      {pack.description}
                    </p>

                    {/* Special 3-column Multi-Solution highlight preview for Math II Mother Pack */}
                    {pack.id === 'math2_mother_120' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-0.5">
                        <div className="flex items-center justify-center gap-1 rounded-[8px] border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-1 text-[11px] font-semibold text-[#15694B]">
                          <Lightning size={12} weight="fill" />
                          <span>考场巧解</span>
                        </div>
                        <div className="flex items-center justify-center gap-1 rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] px-2 py-1 text-[11px] font-semibold text-[#14241E]">
                          <ShieldCheck size={12} weight="duotone" className="text-[#1B7F5C]" />
                          <span>稳妥通法</span>
                        </div>
                        <div className="flex items-center justify-center gap-1 rounded-[8px] border border-[#F2D6A2] bg-[#FEF6E7] px-2 py-1 text-[11px] font-semibold text-[#B4690E]">
                          <Warning size={12} weight="fill" />
                          <span>命题陷阱</span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {pack.highlights.map((chip) => (
                          <span
                            key={chip}
                            className="rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2 py-0.5 text-[10.5px] font-medium text-[#52665E]"
                          >
                            {chip}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFF4F0] pt-3">
                    <span className="font-mono-num text-[11px] text-[#7C8F87]">
                      {pack.countBadge} · {pack.sizeLabel}
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      {pack.id === 'politics_traps_150' && (
                        <button
                          type="button"
                          data-testid="toggle-politics-frameworks-btn"
                          onClick={() => void handleToggleFrameworks()}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-[9px] border border-[#DCE5DF] bg-[#FAFDFB] hover:border-[#B9DEC9] hover:bg-[#E7F4EE] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#15694B] transition"
                        >
                          <FileText size={13} weight="duotone" />
                          <span>{frameworksOpen ? '收起 5 大框架' : '浏览 5 大分析框架'}</span>
                          {frameworksOpen ? (
                            <CaretUp size={12} weight="bold" />
                          ) : (
                            <CaretDown size={12} weight="bold" />
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        data-testid={`install-pack-${pack.id}`}
                        disabled={Boolean(installingPackId)}
                        onClick={() => void handleInstallPack(pack.id)}
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] px-3.5 py-1.5 text-xs font-semibold transition active:scale-[0.98] disabled:opacity-55 ${
                          isInstalled
                            ? 'border border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B] hover:bg-[#D9EFE4]'
                            : 'bg-[#1B7F5C] text-white hover:bg-[#15694B]'
                        }`}
                      >
                        {isInstalling ? (
                          <ArrowsClockwise size={13} className="animate-spin" />
                        ) : isInstalled ? (
                          <CheckCircle size={13} weight="fill" />
                        ) : (
                          <Package size={13} weight="duotone" />
                        )}
                        <span>
                          {isInstalling
                            ? '懒加载装入中...'
                            : isInstalled
                              ? '重新校验并补齐'
                              : '一键懒加载装入'}
                        </span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Expandable Lazy-Loaded 5 Politics Analysis Frameworks Drawer */}
          {frameworksOpen && (
            <section
              data-testid="politics-frameworks-drawer"
              className="rounded-[14px] border border-[#B9DEC9] bg-[var(--qh-surface)] p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]">
                    <Scales size={18} weight="duotone" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] font-semibold text-[#14241E]">
                        考研政治 5 大分析题万能答题框架（第 34–38 题）
                      </h3>
                      <span className="font-mono-num rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[10.5px] font-semibold text-[#15694B] whitespace-nowrap">
                        5 套标准模板 · 一键复制
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#52665E]">
                      按需从独立政治军火库分片加载，含审题破题步骤、高频采分原理与可直接复用的考场答题骨架。
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {politicsFrameworks.length > 0 && (
                    <button
                      type="button"
                      data-testid="copy-all-politics-frameworks"
                      onClick={() =>
                        void handleCopyTemplate(
                          'all-frameworks',
                          politicsFrameworks
                            .map((fw) => fw.copyableTemplate)
                            .join('\n\n====================================\n\n')
                        )
                      }
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[#B9DEC9] bg-[#E7F4EE] hover:bg-[#D9EFE4] px-3 py-1.5 text-[11.5px] font-semibold text-[#15694B] transition"
                    >
                      {copiedKey === 'all-frameworks' ? (
                        <Check size={13} weight="bold" />
                      ) : (
                        <Copy size={13} weight="duotone" />
                      )}
                      <span>
                        {copiedKey === 'all-frameworks'
                          ? '已复制全部 5 套'
                          : '一键复制全部 5 套'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setFrameworksOpen(false)}
                    className="inline-flex items-center gap-1 rounded-[9px] border border-[#DCE5DF] bg-[#FAFDFB] px-2.5 py-1.5 text-[11.5px] font-medium text-[#52665E] hover:text-[#14241E] transition"
                  >
                    <span>收起</span>
                    <CaretUp size={12} weight="bold" />
                  </button>
                </div>
              </div>

              {frameworksLoading ? (
                <div className="flex items-center justify-center gap-2 rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] py-8 text-xs font-medium text-[#52665E]">
                  <ArrowsClockwise size={15} className="animate-spin text-[#1B7F5C]" />
                  <span>正在按需加载 5 大考研政治分析题万能框架...</span>
                </div>
              ) : politicsFrameworks.length > 0 ? (
                (() => {
                  const activeFw =
                    politicsFrameworks.find((fw) => fw.id === activeFrameworkId) ??
                    politicsFrameworks[0];
                  return (
                    <div className="space-y-3.5">
                      {/* 5 Framework Selector Tabs */}
                      <div className="flex flex-wrap gap-1.5">
                        {politicsFrameworks.map((fw, idx) => {
                          const isActive = fw.id === activeFw.id;
                          return (
                            <button
                              key={fw.id}
                              type="button"
                              data-testid={`politics-fw-tab-${idx + 1}`}
                              onClick={() => setActiveFrameworkId(fw.id)}
                              className={`inline-flex items-center gap-1.5 rounded-[9px] border px-3 py-1.5 text-xs font-semibold transition ${
                                isActive
                                  ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                                  : 'border-[#DCE5DF] bg-[#FAFDFB] text-[#52665E] hover:border-[#B9DEC9] hover:text-[#14241E]'
                              }`}
                            >
                              <span className="font-mono-num text-[11px] opacity-85">
                                {fw.questionNumber}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Active Framework Detail */}
                      <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-num rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#15694B]">
                                {activeFw.questionNumber}
                              </span>
                              <span className="text-[11.5px] font-medium text-[#52665E]">
                                {activeFw.moduleLabel}
                              </span>
                            </div>
                            <h4 className="text-[14.5px] font-semibold text-[#14241E]">
                              {activeFw.title}
                            </h4>
                            <div className="flex flex-wrap gap-1.5">
                              {activeFw.targetTopics.map((topic) => (
                                <span
                                  key={topic}
                                  className="rounded-full border border-[#DCE5DF] bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#52665E]"
                                >
                                  {topic}
                                </span>
                              ))}
                            </div>
                          </div>

                          <button
                            type="button"
                            data-testid={`copy-politics-fw-${activeFw.id}`}
                            onClick={() =>
                              void handleCopyTemplate(
                                activeFw.id,
                                activeFw.copyableTemplate
                              )
                            }
                            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[#1B7F5C] hover:bg-[#15694B] px-3.5 py-2 text-xs font-semibold text-white transition active:scale-[0.98]"
                          >
                            {copiedKey === activeFw.id ? (
                              <Check size={13} weight="bold" />
                            ) : (
                              <Copy size={13} weight="duotone" />
                            )}
                            <span>
                              {copiedKey === activeFw.id
                                ? '模板已复制到剪贴板'
                                : '一键复制万能模板'}
                            </span>
                          </button>
                        </div>

                        {/* Step 1: 审题破题步骤 */}
                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-[#14241E]">
                            一、考场审题破题三步法
                          </div>
                          <ol className="space-y-1.5">
                            {activeFw.reviewSteps.map((step, idx) => (
                              <li
                                key={step}
                                className="flex items-start gap-2 rounded-[9px] border border-[#DCE5DF] bg-white px-3 py-2 text-xs leading-relaxed text-[#14241E]"
                              >
                                <span className="font-mono-num inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E7F4EE] text-[11px] font-bold text-[#15694B]">
                                  {idx + 1}
                                </span>
                                <span className="min-w-0">{step}</span>
                              </li>
                            ))}
                          </ol>
                        </div>

                        {/* Step 2: 核心原理与采分句模板 */}
                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-[#14241E]">
                            二、高频核心原理与采分句模板
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            {activeFw.scoringTemplates.map((tpl) => (
                              <div
                                key={tpl.angle}
                                className="rounded-[10px] border border-[#DCE5DF] bg-white p-3 space-y-1.5"
                              >
                                <div className="text-xs font-semibold text-[#15694B]">
                                  {tpl.angle}
                                </div>
                                <p className="text-[11.5px] leading-relaxed text-[#14241E]">
                                  {tpl.principle}
                                </p>
                                <p className="border-t border-[#EFF4F0] pt-1.5 text-[11px] leading-relaxed text-[#52665E]">
                                  材料切入：{tpl.applicationCue}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Step 3: Copyable Template Preview */}
                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-[#14241E]">
                            三、考场直接套用骨架文案
                          </div>
                          <pre className="whitespace-pre-wrap break-words rounded-[10px] border border-[#B9DEC9] bg-white p-3.5 font-sans text-[12px] leading-relaxed text-[#14241E]">
                            {activeFw.copyableTemplate}
                          </pre>
                        </div>

                        {/* Step 4: Exam Redlines */}
                        <div className="rounded-[10px] border border-[#F2D6A2] bg-[#FEF6E7] p-3 space-y-1">
                          <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#B4690E]">
                            <Warning size={13} weight="fill" />
                            <span>阅卷防丢分红线</span>
                          </div>
                          <ul className="space-y-1 text-[11.5px] leading-relaxed text-[#7A4406]">
                            {activeFw.examRedlines.map((line) => (
                              <li key={line}>· {line}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : null}
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-4 sm:px-6 py-3 text-[11.5px] text-[var(--qh-ink-secondary)]">
          <span>
            全部 {ARSENAL_PACK_ITEMS.length} 套官方内容包均为纯本地离线静态分片，装入后自动按 ID / 词条去重，零网络依赖且绝不覆盖已有复习记录。
          </span>
          <button
            type="button"
            disabled={Boolean(installingPackId)}
            onClick={onClose}
            className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--qh-ink)] transition hover:bg-[var(--qh-surface-subtle)] disabled:opacity-50"
          >
            完成返回
          </button>
        </div>
      </div>
    </div>
  );
};
