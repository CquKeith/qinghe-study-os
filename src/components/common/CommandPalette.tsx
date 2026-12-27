import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowElbowDownLeft,
  BookBookmark,
  BookOpenText,
  Books,
  Cards,
  Command,
  DownloadSimple,
  FileMagnifyingGlass,
  FileText,
  Function as FunctionIcon,
  Headphones,
  LockKey,
  MagnifyingGlass,
  MoonStars,
  Package,
  Printer,
  Quotes,
  Sun,
  X,
} from '@phosphor-icons/react';
import { ARSENAL_PACK_CATALOG } from '../../data/arsenal';
import { useStudyStore } from '../../store/useStudyStore';
import { MathText } from './MathText';

type SearchScope = 'all' | 'rag' | 'command' | 'node' | 'formula' | 'vocab' | 'sentence';

interface PaletteItem {
  id: string;
  scope: Exclude<SearchScope, 'all'>;
  categoryLabel: string;
  title: string;
  subtitle?: string;
  badge?: string;
  secondaryTag?: string;
  mathPreview?: string;
  isMathTitle?: boolean;
  icon: React.ComponentType<{ size?: number; weight?: 'regular' | 'duotone' }>;
  onSelect: () => void;
}

export const CommandPalette: React.FC = () => {
  const {
    state,
    commandPaletteOpen,
    setCommandPaletteOpen,
    theme,
    toggleTheme,
    setActiveRoute,
    setSelectedCourseId,
    setFocusStudioOpen,
    setDownloadModalOpen,
    triggerExamLock,
    exportMistakePaper,
    exportMarkdownNotes,
    dueFlashcardsByDeck,
    ragStats,
    searchLocalRag,
    installedArsenalPacks,
    pushToast,
  } = useStudyStore();

  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const [activeIndex, setActiveIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const courseNameMap = useMemo(
    () => new Map(state.courses.map((c) => [c.id, c.shortName])),
    [state.courses]
  );

  const totalDueCards = useMemo(
    () =>
      (dueFlashcardsByDeck.english_vocab?.length ?? 0) +
      (dueFlashcardsByDeck.math_formula?.length ?? 0) +
      (dueFlashcardsByDeck.bio_term?.length ?? 0) +
      (dueFlashcardsByDeck.custom?.length ?? 0),
    [dueFlashcardsByDeck]
  );

  // Reset state & auto-focus whenever palette opens
  useEffect(() => {
    if (!commandPaletteOpen) return;
    setQuery('');
    setScope('all');
    setActiveIndex(0);
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [commandPaletteOpen]);

  const closePalette = () => setCommandPaletteOpen(false);

  const quickCommands = useMemo<PaletteItem[]>(() => {
    return [
      {
        id: 'cmd-quickstart-guide',
        scope: 'command',
        categoryLabel: '快捷指令',
        title: '打开 3 分钟上手手册（快捷键 ?）',
        subtitle:
          '6 步通关打卡条 + 考研人真实一天功能地图（AI 自动探通、闪卡、防摸鱼逃生热键、扫码传题、备份与云同步）',
        badge: '快捷键 ?',
        icon: BookOpenText,
        onSelect: () => {
          closePalette();
          window.dispatchEvent(new CustomEvent('qh:open-quickstart-guide'));
        },
      },
      {
        id: 'cmd-focus-studio',
        scope: 'command',
        categoryLabel: '快捷指令',
        title: '进入沉浸自习室',
        subtitle: '全屏番茄圆环倒计时 + 离线 Web Audio 合成白噪音控制',
        badge: '沉浸专注',
        icon: Headphones,
        onSelect: () => {
          closePalette();
          setFocusStudioOpen(true);
        },
      },
      {
        id: 'cmd-open-arsenal',
        scope: 'command',
        categoryLabel: '快捷指令',
        title: `打开官方超级内容军火库（${ARSENAL_PACK_CATALOG.length} 套扩展包）`,
        subtitle: `英语一 1,200 词（30 Lists）、20 篇外刊、数二 125 母题、南大生物 500 卡、20 实验与政治 150 易混多选（已装 ${installedArsenalPacks.length}/${ARSENAL_PACK_CATALOG.length}）`,
        badge: `${installedArsenalPacks.length}/${ARSENAL_PACK_CATALOG.length} 已装`,
        icon: Package,
        onSelect: () => {
          closePalette();
          try {
            sessionStorage.setItem('qh_open_arsenal_modal', '1');
          } catch {
            // Ignore restricted storage
          }
          setActiveRoute('curriculum');
          window.dispatchEvent(new CustomEvent('qh:open-arsenal-modal'));
        },
      },
      {
        id: 'cmd-flashcards',
        scope: 'command',
        categoryLabel: '快捷指令',
        title: '开始今日闪卡背词',
        subtitle: `英语一高频词 · 数二公式 · 南大生物术语（待复习 ${totalDueCards} 张）`,
        badge: totalDueCards > 0 ? `${totalDueCards} 待复习` : 'FSRS',
        icon: Cards,
        onSelect: () => {
          closePalette();
          setActiveRoute('flashcards');
        },
      },
      {
        id: 'cmd-toggle-theme',
        scope: 'command',
        categoryLabel: '快捷指令',
        title:
          theme === 'dark'
            ? '切换浅色学术主题（Botanical Light）'
            : '开启护眼深色主题（Deep Forest Night）',
        subtitle: '全局高对比度深林夜读 / 浅色纸感学术双主题一键切换',
        badge: theme === 'dark' ? '当前深色' : '当前浅色',
        icon: theme === 'dark' ? Sun : MoonStars,
        onSelect: () => {
          toggleTheme();
          closePalette();
        },
      },
      {
        id: 'cmd-exam-lock',
        scope: 'command',
        categoryLabel: '快捷指令',
        title: '立即体验随堂考锁屏',
        subtitle: '演练 Lv.3 强自律全屏考评锁，现场答对达标分数后解锁',
        badge: 'Lv.3 锁屏',
        icon: LockKey,
        onSelect: () => {
          closePalette();
          triggerExamLock(
            '通过 ⌘K 全局命令面板启动 Lv.3 随堂考锁屏演练',
            '快捷指令演练',
            '青禾学律 · 28 考研随堂考锁屏'
          );
        },
      },
      {
        id: 'cmd-export-mistake-paper',
        scope: 'command',
        categoryLabel: '快捷指令',
        title: '导出 A4 错题卷',
        subtitle: '生成离线 KaTeX 排版可打印 A4 HTML 错题重测卷（含参考解析）',
        badge: 'A4 打印',
        icon: Printer,
        onSelect: () => {
          closePalette();
          exportMistakePaper(true);
        },
      },
      {
        id: 'cmd-export-markdown',
        scope: 'command',
        categoryLabel: '快捷指令',
        title: '导出 Markdown 笔记',
        subtitle: '导出 Obsidian 兼容的 28 考研知识树、FSRS 掌握度与公式归档',
        badge: '.md 归档',
        icon: FileText,
        onSelect: () => {
          closePalette();
          exportMarkdownNotes();
        },
      },
      {
        id: 'cmd-download-desktop',
        scope: 'command',
        categoryLabel: '快捷指令',
        title: '获取 Mac / Win11 桌面防摸鱼版',
        subtitle: '查看 Apple Silicon 与 Win11 安装包对比及跨设备 JSON 同步指南',
        badge: '桌面客户端',
        icon: DownloadSimple,
        onSelect: () => {
          closePalette();
          setDownloadModalOpen(true);
        },
      },
    ];
  }, [
    theme,
    totalDueCards,
    installedArsenalPacks.length,
    toggleTheme,
    setActiveRoute,
    setFocusStudioOpen,
    setDownloadModalOpen,
    triggerExamLock,
    exportMistakePaper,
    exportMarkdownNotes,
  ]);

  const englishVocabCards = useMemo(
    () => state.flashcards.filter((c) => c.deck === 'english_vocab'),
    [state.flashcards]
  );

  const scopeTabs = useMemo<Array<{ key: SearchScope; label: string }>>(
    () => [
      { key: 'all', label: '全部' },
      { key: 'rag', label: `本地讲义 RAG (${ragStats.totalChunks})` },
      { key: 'command', label: '快捷指令' },
      { key: 'node', label: `知识点 (${state.nodes.length})` },
      { key: 'formula', label: `数二公式 (${state.formulas.length})` },
      { key: 'vocab', label: `英一词汇 (${englishVocabCards.length})` },
      { key: 'sentence', label: `长难句 (${state.longSentences.length})` },
    ],
    [
      ragStats.totalChunks,
      state.nodes.length,
      state.formulas.length,
      englishVocabCards.length,
      state.longSentences.length,
    ]
  );

  const results = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const out: PaletteItem[] = [];

    const matchText = (...fields: Array<string | undefined>): number => {
      if (!q) return 1;
      let best = 0;
      for (let i = 0; i < fields.length; i += 1) {
        const val = fields[i]?.toLowerCase();
        if (!val) continue;
        if (val === q) {
          best = Math.max(best, 100 - i * 5);
        } else if (val.startsWith(q)) {
          best = Math.max(best, 75 - i * 5);
        } else if (val.includes(q)) {
          best = Math.max(best, 40 - i * 4);
        }
      }
      return best;
    };

    // 0. Pure Offline Local Study RAG (BM25 ranked hits when query length >= 2)
    if ((scope === 'all' || scope === 'rag') && query.trim().length >= 2) {
      const ragHits = searchLocalRag(query.trim(), scope === 'rag' ? 12 : 4);
      for (const hit of ragHits) {
        out.push({
          id: `rag-${hit.chunk.id}`,
          scope: 'rag',
          categoryLabel: '本地讲义离线检索（Local RAG）',
          title: hit.citation,
          subtitle: hit.snippet,
          badge: `BM25 ${hit.score.toFixed(2)}`,
          secondaryTag: `${hit.chunk.relativePath || hit.chunk.fileName} · 点击跳转课程资料库`,
          icon: FileMagnifyingGlass,
          onSelect: () => {
            const qText = query.trim();
            try {
              sessionStorage.setItem('qh_curriculum_rag_query', qText);
            } catch {
              // Ignore restricted storage
            }
            setActiveRoute('curriculum');
            window.dispatchEvent(
              new CustomEvent('qh:open-curriculum-rag', {
                detail: {
                  query: qText,
                  fileName: hit.chunk.fileName,
                  relativePath: hit.chunk.relativePath,
                },
              })
            );
            pushToast({
              kind: 'info',
              title: `已定位本地讲义引用 ${hit.citation}`,
              detail: '已跳转至「课程与资料库 → 本地文件夹」并展开离线 RAG 检索。',
            });
            closePalette();
          },
        });
      }
    }

    // 1. Quick Commands
    if (scope === 'all' || scope === 'command') {
      const matchedCmds = quickCommands.filter(
        (cmd) =>
          !q ||
          matchText(cmd.title, cmd.subtitle, cmd.badge) > 0 ||
          (q.includes('暗') && cmd.id === 'cmd-toggle-theme') ||
          (q.includes('夜') && cmd.id === 'cmd-toggle-theme') ||
          (q.includes('dark') && cmd.id === 'cmd-toggle-theme') ||
          (q.includes('theme') && cmd.id === 'cmd-toggle-theme') ||
          (q.includes('白噪音') && cmd.id === 'cmd-focus-studio') ||
          (q.includes('番茄') && cmd.id === 'cmd-focus-studio') ||
          ((q.includes('手册') ||
            q.includes('帮助') ||
            q.includes('指南') ||
            q.includes('教程') ||
            q.includes('新手') ||
            q.includes('怎么用') ||
            q.includes('上手') ||
            q.includes('逃生') ||
            q.includes('guide') ||
            q.includes('help') ||
            q === '?') &&
            cmd.id === 'cmd-quickstart-guide')
      );
      out.push(...matchedCmds);
    }

    // 2. Knowledge Nodes (38)
    if (scope === 'all' || scope === 'node') {
      const limit = scope === 'node' ? 38 : q ? 8 : 4;
      const scored = state.nodes
        .map((node) => ({
          node,
          score: matchText(
            node.title,
            node.chapter,
            node.tags.join(' '),
            node.summary,
            node.keyPoints.join(' ')
          ),
        }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);

      for (const { node } of scored) {
        const courseShort = courseNameMap.get(node.courseId) || '28 考研';
        out.push({
          id: `node-${node.id}`,
          scope: 'node',
          categoryLabel: '知识节点',
          title: node.title,
          isMathTitle: true,
          subtitle: `${node.chapter} · ${node.summary}`,
          badge: `${courseShort} · ${node.mastery}%`,
          icon: Books,
          onSelect: () => {
            setSelectedCourseId(node.courseId);
            setActiveRoute('curriculum');
            closePalette();
          },
        });
      }
    }

    // 3. Math II Formulas (56)
    if (scope === 'all' || scope === 'formula') {
      const limit = scope === 'formula' ? 56 : q ? 8 : 4;
      const scored = state.formulas
        .map((f) => ({
          f,
          score: matchText(f.name, f.chapter, f.latex, f.usageTip, f.pitfall),
        }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);

      for (const { f } of scored) {
        out.push({
          id: `formula-${f.id}`,
          scope: 'formula',
          categoryLabel: '数学二公式',
          title: f.name,
          subtitle: f.usageTip,
          mathPreview: `$${f.latex}$`,
          badge: f.chapter,
          secondaryTag: f.pitfall ? `易错：${f.pitfall}` : undefined,
          icon: FunctionIcon,
          onSelect: () => {
            setSelectedCourseId(f.courseId || 'course-math2');
            setActiveRoute('curriculum');
            if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
              void navigator.clipboard.writeText(f.latex).catch(() => undefined);
            }
            pushToast({
              kind: 'info',
              title: `已定位公式：${f.name}`,
              detail: '可在「课程与资料库 → 数学二公式宝典」查看详解（LaTeX 已复制）',
            });
            closePalette();
          },
        });
      }
    }

    // 4. English I Words (168)
    if (scope === 'all' || scope === 'vocab') {
      const limit = scope === 'vocab' ? 50 : q ? 10 : 4;
      const scored = englishVocabCards
        .map((card) => ({
          card,
          score: matchText(
            card.front,
            card.back,
            card.secondaryMeaning,
            card.mnemonic,
            card.tags.join(' ')
          ),
        }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);

      for (const { card } of scored) {
        const headerMeta = [card.phonetic, card.pos].filter(Boolean).join(' · ');
        out.push({
          id: `vocab-${card.id}`,
          scope: 'vocab',
          categoryLabel: '英语一词汇',
          title: headerMeta ? `${card.front}  ${headerMeta}` : card.front,
          subtitle: card.back,
          badge: card.frequency ? `考频 ${card.frequency}/5` : '高频词',
          secondaryTag: card.secondaryMeaning
            ? `熟词僻义：${card.secondaryMeaning}`
            : undefined,
          icon: BookBookmark,
          onSelect: () => {
            setActiveRoute('flashcards');
            pushToast({
              kind: 'info',
              title: `已跳转闪卡背词：${card.front}`,
              detail: card.secondaryMeaning
                ? `熟词僻义：${card.secondaryMeaning}`
                : card.back,
            });
            closePalette();
          },
        });
      }
    }

    // 5. English I Long Sentences (32)
    if (scope === 'all' || scope === 'sentence') {
      const limit = scope === 'sentence' ? 32 : q ? 6 : 3;
      const scored = state.longSentences
        .map((ls) => ({
          ls,
          score: matchText(
            ls.source,
            ls.sentence,
            ls.mainClause,
            ls.translation,
            ls.scoringPoints.join(' ')
          ),
        }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);

      for (const { ls } of scored) {
        out.push({
          id: `sentence-${ls.id}`,
          scope: 'sentence',
          categoryLabel: '英语一长难句',
          title: ls.sentence,
          subtitle: ls.translation,
          badge: ls.source,
          secondaryTag: `主干：${ls.mainClause}`,
          icon: Quotes,
          onSelect: () => {
            setSelectedCourseId('course-eng1');
            setActiveRoute('curriculum');
            pushToast({
              kind: 'info',
              title: `已定位长难句（${ls.source}）`,
              detail: '可在「课程与资料库 → 英语一长难句精析」展开完整从句拆解',
            });
            closePalette();
          },
        });
      }
    }

    return out;
  }, [
    query,
    scope,
    quickCommands,
    state.nodes,
    state.formulas,
    state.longSentences,
    englishVocabCards,
    courseNameMap,
    searchLocalRag,
    setSelectedCourseId,
    setActiveRoute,
    pushToast,
  ]);

  // Clamp activeIndex whenever results change
  useEffect(() => {
    setActiveIndex(0);
  }, [query, scope]);

  useEffect(() => {
    if (activeIndex >= results.length && results.length > 0) {
      setActiveIndex(results.length - 1);
    }
  }, [activeIndex, results.length]);

  // Scroll active item smoothly into view
  useEffect(() => {
    if (!commandPaletteOpen || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-palette-idx="${activeIndex}"]`
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, commandPaletteOpen]);

  // Keyboard navigation (↑ / ↓ / Enter / Esc)
  useEffect(() => {
    if (!commandPaletteOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePalette();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) =>
          results.length === 0 ? 0 : (prev + 1) % results.length
        );
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          results.length === 0 ? 0 : (prev - 1 + results.length) % results.length
        );
        return;
      }
      if (e.key === 'Enter' && results[activeIndex]) {
        e.preventDefault();
        results[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [commandPaletteOpen, results, activeIndex]);

  if (!commandPaletteOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[85] flex items-start justify-center bg-black/50 backdrop-blur-[3px] px-3 sm:px-4 pt-[4vh] sm:pt-[7vh] pb-4"
      role="dialog"
      aria-modal="true"
      aria-label="青禾全局速查与命令面板"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closePalette();
      }}
    >
      <div className="w-full max-w-[700px] rounded-[16px] bg-[var(--qh-surface)] border border-[var(--qh-border)] qh-float-shadow overflow-hidden flex flex-col max-h-[88vh] sm:max-h-[84vh]">
        {/* Top Search Input */}
        <div className="shrink-0 flex items-center gap-3 px-4 py-3 sm:py-3.5 border-b border-[var(--qh-border)]">
          <MagnifyingGlass
            size={19}
            weight="bold"
            className="text-[var(--qh-accent)] shrink-0"
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索本地讲义 RAG 切片、知识点、数二公式、英一词汇/熟词僻义、长难句或快捷指令..."
            className="flex-1 min-w-0 bg-transparent text-[14.5px] text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="清空搜索词"
              className="p-1 rounded-[7px] text-[var(--qh-ink-muted)] hover:text-[var(--qh-ink)] hover:bg-[var(--qh-surface-subtle)] transition"
            >
              <X size={15} />
            </button>
          )}
          <button
            type="button"
            onClick={closePalette}
            className="font-mono-num text-[11px] font-semibold px-2 py-1 rounded-[7px] bg-[var(--qh-surface-subtle)] border border-[var(--qh-border)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)] transition"
          >
            ESC
          </button>
        </div>

        {/* Scope Filter Pills */}
        <div className="shrink-0 px-3.5 sm:px-4 py-2 border-b border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] flex flex-wrap items-center gap-1.5">
          {scopeTabs.map((tab) => {
            const active = scope === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setScope(tab.key)}
                className={`px-2.5 py-1 rounded-[8px] text-[11.5px] font-medium whitespace-nowrap transition ${
                  active
                    ? 'bg-[#1B7F5C] text-white'
                    : 'bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] border border-[var(--qh-border)] hover:border-[var(--qh-border-strong)] hover:text-[var(--qh-ink)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Live Search Results */}
        <div
          ref={listRef}
          className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2 space-y-1"
          role="listbox"
        >
          {results.length === 0 ? (
            <div className="py-12 px-4 text-center">
              <Command
                size={28}
                weight="duotone"
                className="mx-auto text-[var(--qh-ink-muted)]"
              />
              <div className="mt-2.5 text-[14px] font-semibold text-[var(--qh-ink)]">
                {scope === 'rag' && query.trim().length < 2
                  ? '输入至少 2 个字符启动离线 Local RAG 讲义检索'
                  : `未找到与「${query}」匹配的条目`}
              </div>
              <p className="mt-1 text-[12px] text-[var(--qh-ink-secondary)]">
                {scope === 'rag' && query.trim().length < 2
                  ? `当前离线索引已收录 ${ragStats.totalFiles} 份讲义/笔记 · ${ragStats.totalChunks} 个 BM25 切片，支持中英文关键词与页码引用定位。`
                  : '试试搜索：泰勒公式、氧化磷酸化、米氏方程、中值定理、address、军火库、上手手册'}
              </p>
            </div>
          ) : (
            results.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === activeIndex;
              const prevScope = idx > 0 ? results[idx - 1].scope : null;
              const showGroupHeader = item.scope !== prevScope;

              return (
                <React.Fragment key={item.id}>
                  {showGroupHeader && (
                    <div className="px-2.5 pt-2 pb-1 text-[10.5px] font-semibold tracking-wider text-[var(--qh-ink-muted)] uppercase">
                      {item.categoryLabel}
                    </div>
                  )}
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-palette-idx={idx}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={item.onSelect}
                    className={`w-full text-left px-3 py-2.5 rounded-[11px] border transition flex items-start gap-3 ${
                      isSelected
                        ? 'bg-[var(--qh-accent-tint)] border-[var(--qh-accent-border)]'
                        : 'bg-transparent border-transparent hover:bg-[var(--qh-surface-subtle)]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-[#1B7F5C] text-white'
                          : 'bg-[var(--qh-surface-subtle)] text-[var(--qh-accent)]'
                      }`}
                    >
                      <Icon size={15} weight="duotone" />
                    </span>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[13.5px] font-semibold text-[var(--qh-ink)] leading-snug line-clamp-1">
                          <MathText text={item.title} />
                        </div>
                        {item.badge && (
                          <span className="shrink-0 font-mono-num text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[var(--qh-surface)] border border-[var(--qh-border)] text-[var(--qh-ink-secondary)]">
                            {item.badge}
                          </span>
                        )}
                      </div>

                      {item.mathPreview && (
                        <div className="text-[12.5px] text-[var(--qh-accent-ink)] bg-[var(--qh-surface)] border border-[var(--qh-border)] rounded-[8px] px-2.5 py-1 overflow-x-auto">
                          <MathText text={item.mathPreview} />
                        </div>
                      )}

                      {item.subtitle && (
                        <div
                          className={`text-[12px] text-[var(--qh-ink-secondary)] ${
                            item.scope === 'rag' ? 'line-clamp-2 leading-relaxed' : 'line-clamp-1'
                          }`}
                        >
                          <MathText text={item.subtitle} />
                        </div>
                      )}

                      {item.secondaryTag && (
                        <div className="block w-fit max-w-full truncate text-[11px] font-medium px-2 py-0.5 rounded-[6px] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)] border border-[var(--qh-warning-border)]">
                          <MathText text={item.secondaryTag} />
                        </div>
                      )}
                    </div>

                    {isSelected && (
                      <span className="mt-1 inline-flex items-center text-[var(--qh-accent-ink)] shrink-0">
                        <ArrowElbowDownLeft size={14} weight="bold" />
                      </span>
                    )}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        {/* Footer Telemetry & Key Hints */}
        <div className="shrink-0 px-4 py-2.5 border-t border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--qh-ink-muted)]">
          <div className="flex items-center gap-3 font-mono-num">
            <span>↑↓ 切换</span>
            <span>↵ 执行/定位</span>
            <span>ESC 关闭</span>
          </div>
          <div className="font-mono-num">
            已索引 {state.nodes.length} 节点 · {state.formulas.length} 公式 ·{' '}
            {englishVocabCards.length} 词汇 · {ragStats.totalChunks} RAG 切片
          </div>
        </div>
      </div>
    </div>
  );
};
