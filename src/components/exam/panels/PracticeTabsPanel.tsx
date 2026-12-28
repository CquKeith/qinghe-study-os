import React, { Suspense, useMemo, useState } from 'react';
import {
  BookOpenText,
  Calculator,
  ChartBar,
  ClockCountdown,
  Compass,
  Exam,
  Fire,
  Funnel,
  Lightning,
  MagnifyingGlass,
  PenNib,
  Trophy,
} from '@phosphor-icons/react';
import {
  calculateRetrievability,
  getCriticalMemoryNodes,
  isNodeDue,
} from '../../../services/fsrs';
import { useStudyStore } from '../../../store/useStudyStore';
import type { ActiveRoute } from '../../../types';
import { MathText } from '../../common/MathText';
import { ViewFallback } from '../../common/ViewFallback';
import { type ReadingPassageGroup, WEEKDAY_NAMES } from './examShared';
import { ExamReportAnalytics } from './ExamHistoryPanel';

const LazyEng1SmallThreeModal = React.lazy(() =>
  import('../../curriculum/Eng1SmallThreeModal').then((m) => ({
    default: m.Eng1SmallThreeModal,
  }))
);

export interface AfterClassTabPanelProps {
  courseFilter: string;
  onChangeCourseFilter: (courseId: string) => void;
  readingPassages: ReadingPassageGroup[];
  onOpenReadingPassage: (title: string) => void;
  onOpenCalcDrill?: () => void;
  onOpenEssayStudio?: () => void;
}

export function AfterClassTabPanel({
  courseFilter,
  onChangeCourseFilter,
  readingPassages,
  onOpenReadingPassage,
  onOpenCalcDrill,
  onOpenEssayStudio,
}: AfterClassTabPanelProps) {
  const { state, startAfterClassQuiz } = useStudyStore();
  const [nodeSearch, setNodeSearch] = useState<string>('');
  const [smallThreeOpen, setSmallThreeOpen] = useState<boolean>(false);

  const courseMap = useMemo(
    () => new Map(state.courses.map((c) => [c.id, c])),
    [state.courses]
  );

  const filteredNodes = useMemo(() => {
    const q = nodeSearch.trim().toLowerCase();
    return state.nodes.filter((n) => {
      if (courseFilter !== 'all' && n.courseId !== courseFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.chapter.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [state.nodes, courseFilter, nodeSearch]);

  const filteredQuestionCount = useMemo(() => {
    const allowedNodeIds = new Set(filteredNodes.map((n) => n.id));
    return state.questions.filter((q) => allowedNodeIds.has(q.nodeId)).length;
  }, [filteredNodes, state.questions]);

  return (
    <div className="space-y-5">
      {/* Course Filter + Fast Search across all 38 nodes */}
      <div className="qh-card space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#52665E]">
              <Funnel size={14} />
              按考研科目筛选：
            </span>
            <button
              type="button"
              onClick={() => onChangeCourseFilter('all')}
              className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition ${
                courseFilter === 'all'
                  ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#1B7F5C]'
                  : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
              }`}
            >
              全部课程 ({state.questions.length} 题)
            </button>
            {state.courses.map((c) => {
              const qCount = state.questions.filter(
                (q) => q.courseId === c.id
              ).length;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onChangeCourseFilter(c.id)}
                  className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition ${
                    courseFilter === c.id
                      ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#1B7F5C]'
                      : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
                  }`}
                >
                  {c.shortName} ({qCount})
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <MagnifyingGlass
              size={14}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#7C8F87]"
            />
            <input
              type="text"
              value={nodeSearch}
              onChange={(e) => setNodeSearch(e.target.value)}
              placeholder="快速检索节点 / 考点..."
              className="qh-focus-ring w-full rounded-[9px] border border-[#DCE5DF] bg-[#F7F9F7] py-1.5 pr-3 pl-8 text-xs text-[#14241E] placeholder:text-[#7C8F87] focus:bg-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#7C8F87]">
          <span>每节随堂练含单选 / 多选 / 演草纸计算推导或英语阅读写作</span>
          <span className="font-mono-num">
            当前显示 {filteredNodes.length} 个考点节点 · 共{' '}
            {filteredQuestionCount} 道考题
          </span>
        </div>
      </div>

      {/* Math II Daily 10-Min Calculation Speed Drill Dojo Launch Card (v3.4.0) */}
      {(courseFilter === 'all' || courseFilter === 'course-math2') &&
        onOpenCalcDrill && (
          <section className="qh-card border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/45 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
                    <Calculator size={14} weight="duotone" />
                    <span>数二计算基本功 · 每日 10 分钟</span>
                  </span>
                  <span className="font-mono-num inline-flex items-center gap-1 text-xs text-[var(--qh-ink-secondary)]">
                    <ClockCountdown size={13} weight="duotone" />
                    10:00 计时连击
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-[var(--qh-warn)]">
                    <Fire size={13} weight="fill" />
                    6 类核心参数化精确题库
                  </span>
                </div>
                <h2 className="text-base font-semibold text-[var(--qh-ink)]">
                  数学二 · 每日 10 分钟计算手速道场
                </h2>
                <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                  覆盖重要极限与洛必达、复合/乘积求导、定/不定积分系数、2×2 与 3×3 行列式、伴随求逆与对称/上三角特征值；内置可折叠演草纸、精确有理数判分、KaTeX 逐步推导与一键加入错题本。
                </p>
              </div>

                <button
                  type="button"
                  onClick={onOpenCalcDrill}
                  className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98]"
                >
                  <Calculator size={16} weight="duotone" />
                  <span>进入每日 10 分钟计算手速道场</span>
                </button>
              </div>
            </section>
          )}

      {/* English I 30-Point Timed Essay Grading & Sentence Upgrade Studio Launch Card (v3.5.0) */}
      {(courseFilter === 'all' || courseFilter === 'course-eng1') &&
        onOpenEssayStudio && (
          <section className="qh-card border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/35 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
                    <PenNib size={14} weight="duotone" />
                    <span>英语一写作专项 · 满分 30 分</span>
                  </span>
                  <span className="font-mono-num inline-flex items-center gap-1 text-xs text-[var(--qh-ink-secondary)]">
                    <ClockCountdown size={13} weight="duotone" />
                    Part A 15m / Part B 35m
                  </span>
                  <span className="text-xs text-[var(--qh-accent-ink)]">
                    16 套五档母题 · 四维精批与逐句升格
                  </span>
                </div>
                <h2 className="text-base font-semibold text-[var(--qh-ink)]">
                  英语一 30 分作文限时精批与逐句升格工作台
                </h2>
                <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                  覆盖告示/纪要/邀请/道歉与 2024–2026 新趋势图文表格母题；内置词数红绿标尺、拼写与中式表达即时预警、诚实 AI / 离线四维 1–5 档打分、逐句升格对照及本地 30 篇归档。
                </p>
              </div>

              <button
                type="button"
                data-testid="practice-open-essay-studio-btn"
                onClick={onOpenEssayStudio}
                className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98]"
              >
                <PenNib size={16} weight="duotone" />
                <span>进入英语一 30 分作文精批工作台</span>
              </button>
            </div>
          </section>
        )}

      {/* English I 30-Point Small Three Practice Cockpit Launch Card (v3.9.0) */}
      {(courseFilter === 'all' || courseFilter === 'course-eng1') && (
        <section className="qh-card border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/35 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
                  <Compass size={14} weight="duotone" />
                  <span>英语一小三门专项 · 满分 30 分</span>
                </span>
                <span className="font-mono-num text-xs text-[var(--qh-ink-secondary)]">
                  完形 10 篇 · 新题型 10 篇 · Part C 翻译 10 套
                </span>
                <span className="text-xs text-[var(--qh-accent-ink)]">
                  补齐英语一 100 分全题型闭环
                </span>
              </div>
              <h2 className="text-base font-semibold text-[var(--qh-ink)]">
                考研英语一 · 30 分小三门实战舱（完形 + 新题型 + 篇章翻译）
              </h2>
              <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                完形填空支持文内 [1]–[10] 原地弹选与词义/逻辑复现精析；新题型全覆盖 7选5、段落排序与小标题匹配并支持一键高亮首尾句指代线索词；Part C 翻译内置 50 句语境划线句实时离线采分与译技点拨。
              </p>
            </div>

            <button
              type="button"
              data-testid="exam-open-eng1-small3-btn"
              onClick={() => setSmallThreeOpen(true)}
              className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98]"
            >
              <Compass size={16} weight="duotone" />
              <span>进入英语一 30 分小三门实战舱</span>
            </button>
          </div>
        </section>
      )}

      {/* English I Reading Comprehension Quick-Launch Card */}
      {(courseFilter === 'all' || courseFilter === 'course-eng1') &&
        readingPassages.length > 0 && (
          <section className="qh-card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-semibold text-[#1B7F5C]">
                    <BookOpenText size={14} weight="duotone" />
                    <span>双栏沉浸精读 · 同义替换定位</span>
                  </span>
                  <span className="font-mono-num text-xs text-[#7C8F87]">
                    {readingPassages.length} 篇全真风格文章 ·{' '}
                    {readingPassages.reduce(
                      (sum, p) => sum + p.questions.length,
                      0
                    )}{' '}
                    道阅读真题风精编题
                  </span>
                </div>
                <h2 className="mt-1.5 text-base font-semibold text-[#14241E]">
                  英语一阅读专项（{readingPassages.length} 篇全真风格文章）
                </h2>
              </div>
              <span className="text-xs text-[#52665E]">
                点击任意篇章直接进入左文右题双栏精读与定位句高亮解析
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {readingPassages.map((item, idx) => (
                <div
                  key={item.title}
                  className="flex flex-col justify-between rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5 transition hover:border-[#B9DEC9] hover:bg-white"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[10.5px] font-semibold text-[#1B7F5C]">
                        Text {idx + 1}
                      </span>
                      <span className="font-mono-num text-[11px] text-[#7C8F87]">
                        {item.passage.paragraphs.length} 段 ·{' '}
                        {item.questions.length} 题
                      </span>
                    </div>
                    <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-[#14241E]">
                      {item.title}
                    </h3>
                    <p className="truncate text-[11px] text-[#52665E]">
                      {item.source}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenReadingPassage(item.title)}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[#B9DEC9] bg-white px-3 py-1.5 text-xs font-medium text-[#1B7F5C] transition hover:bg-[#1B7F5C] hover:text-white active:scale-[0.98]"
                  >
                    <BookOpenText size={13} weight="duotone" />
                    <span>进入双栏精读</span>
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {filteredNodes.map((node) => {
          const course = courseMap.get(node.courseId);
          const due = isNodeDue(node);
          const retPct = Math.round(calculateRetrievability(node.fsrs) * 100);
          const nodeQs = state.questions.filter((q) => q.nodeId === node.id);
          const hasReadingPassage = nodeQs.some((q) => Boolean(q.passage));
          const hasSubjective = nodeQs.some(
            (q) => q.type === 'short_answer' || q.type === 'feynman'
          );

          return (
            <div
              key={node.id}
              className="qh-card flex flex-col justify-between p-4 transition hover:border-[#B9DEC9]"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-[11px] font-medium text-[#52665E]">
                      {course?.shortName || '课程'}
                    </span>
                    <span className="text-[11px] text-[#7C8F87]">
                      {node.chapter}
                    </span>
                    {hasReadingPassage && (
                      <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[10px] font-medium text-[#1B7F5C]">
                        双栏阅读
                      </span>
                    )}
                    {hasSubjective && (
                      <span className="rounded-full border border-[#DCE5DF] bg-white px-2 py-0.5 text-[10px] font-medium text-[#52665E]">
                        支持演草纸批改
                      </span>
                    )}
                  </div>
                  {due ? (
                    <span className="rounded-full border border-[#F2D6A2] bg-[#FEF6E7] px-2 py-0.5 text-[11px] font-medium text-[#B4690E]">
                      FSRS 到期复测
                    </span>
                  ) : (
                    <span className="font-mono-num text-[11px] text-[#7C8F87]">
                      留存率 {retPct}%
                    </span>
                  )}
                </div>

                <h3 className="text-sm font-semibold text-[#14241E]">
                  <MathText text={node.title} />
                </h3>
                <div className="line-clamp-2 text-xs text-[#52665E]">
                  <MathText text={node.summary} />
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#DCE5DF] pt-3">
                <div className="flex items-center gap-2.5">
                  <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#EFF4F0]">
                    <div
                      className={`h-full rounded-full ${
                        node.mastery >= 60 ? 'bg-[#1B7F5C]' : 'bg-[#B4690E]'
                      }`}
                      style={{ width: `${node.mastery}%` }}
                    />
                  </div>
                  <span className="font-mono-num text-xs font-semibold text-[#14241E]">
                    掌握 {node.mastery}%
                  </span>
                  <span className="font-mono-num text-[11px] text-[#7C8F87]">
                    · {nodeQs.length} 题
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => startAfterClassQuiz(node.id)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#15694B] active:scale-[0.98]"
                >
                  <Lightning size={13} weight="fill" />
                  <span>开始随堂练习</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {smallThreeOpen && (
        <Suspense
          fallback={
            <ViewFallback
              variant="modal"
              label="正在加载英语一 30 分小三门实战舱..."
            />
          }
        >
          <LazyEng1SmallThreeModal
            open={smallThreeOpen}
            onClose={() => setSmallThreeOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

export interface WeeklyExamTabPanelProps {
  pasteShortcut: string;
  rebalancedIds: Record<string, string[]>;
  onRebalance: (reportId: string) => void;
  onNavigate?: (route: ActiveRoute) => void;
}

export function WeeklyExamTabPanel({
  pasteShortcut,
  rebalancedIds,
  onRebalance,
  onNavigate,
}: WeeklyExamTabPanelProps) {
  const { state, unresolvedMistakes, startExam } = useStudyStore();

  const nodeMap = useMemo(
    () => new Map(state.nodes.map((n) => [n.id, n])),
    [state.nodes]
  );

  const weeklyPreview = useMemo(() => {
    const recentNodes = [...state.nodes]
      .sort((a, b) => {
        const tA = a.fsrs.lastReviewedAt
          ? new Date(a.fsrs.lastReviewedAt).getTime()
          : 0;
        const tB = b.fsrs.lastReviewedAt
          ? new Date(b.fsrs.lastReviewedAt).getTime()
          : 0;
        return tB - tA;
      })
      .slice(0, 4);
    const criticalNodes = getCriticalMemoryNodes(state.nodes).slice(0, 3);
    return {
      recentNodes,
      criticalNodes,
      mistakeCount: unresolvedMistakes.length,
    };
  }, [state.nodes, unresolvedMistakes.length]);

  const weeklyReports = useMemo(
    () => state.examReports.filter((r) => r.mode === 'weekly'),
    [state.examReports]
  );

  return (
    <div className="space-y-5">
      <div className="qh-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-semibold text-[#1B7F5C]">
                透明组卷公式 · 60% / 30% / 10%
              </span>
              <span className="text-xs text-[#7C8F87]">
                固定周测日：每
                {WEEKDAY_NAMES[state.supervision.weeklyExamDay] || '周日'}
              </span>
            </div>
            <h2 className="text-xl font-semibold text-[#14241E]">
              28 考研本周闭环综合周测（共 10 题）
            </h2>
            <p className="text-xs text-[#52665E]">
              严格依照遗忘规律与薄弱点比例自动抽取数二、英语一与专业课核心题，支持演草纸{' '}
              {pasteShortcut} 粘贴步骤分批改。
            </p>
          </div>

          <button
            type="button"
            onClick={() => startExam('weekly')}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-5 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-[#15694B] active:scale-[0.98]"
          >
            <Exam size={17} weight="fill" />
            <span>开始本周周测（10 题）</span>
          </button>
        </div>

        {/* Visual 60 / 30 / 10 Stacked Bar */}
        <div className="mt-6 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#52665E]">
            <span>本次周测抽题结构占比</span>
            <span className="font-mono-num text-[#14241E]">
              6 题新学 + 3 题错题 + 1 题遗忘临界 = 10 题
            </span>
          </div>
          <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-[#EFF4F0]">
            <div
              className="bg-[#1B7F5C] transition-all"
              style={{ width: '60%' }}
              title="60% 本周新学与近期节点"
            />
            <div
              className="bg-[#C43131] transition-all"
              style={{ width: '30%' }}
              title="30% 历史错题回归"
            />
            <div
              className="bg-[#B4690E] transition-all"
              style={{ width: '10%' }}
              title="10% 遗忘临界点抢救"
            />
          </div>
        </div>

        {/* 3 Transparent Breakdown Cards */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* 60% */}
          <div className="rounded-[12px] border border-[#B9DEC9] bg-[#E7F4EE]/45 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#1B7F5C]">
                本周新学与近期节点
              </span>
              <span className="font-mono-num rounded-full bg-[#1B7F5C] px-2.5 py-0.5 text-xs font-bold text-white">
                60% · 6 题
              </span>
            </div>
            <p className="mt-2 text-xs text-[#52665E]">
              优先覆盖近 7 天主攻的数学二、英语一及核心节点：
            </p>
            <ul className="mt-2.5 space-y-1.5">
              {weeklyPreview.recentNodes.slice(0, 3).map((n) => (
                <li
                  key={n.id}
                  className="flex items-center justify-between gap-2 text-xs text-[#14241E]"
                >
                  <span className="truncate">
                    • <MathText text={n.title} />
                  </span>
                  <span className="font-mono-num shrink-0 text-[11px] text-[#1B7F5C]">
                    {n.mastery}%
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* 30% */}
          <div className="rounded-[12px] border border-[#F3BEBE] bg-[#FCECEC]/75 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#C43131]">
                历史错题回归检验
              </span>
              <span className="font-mono-num rounded-full bg-[#C43131] px-2.5 py-0.5 text-xs font-bold text-white">
                30% · 3 题
              </span>
            </div>
            <p className="mt-2 text-xs text-[#52665E]">
              从当前{' '}
              <strong className="font-mono-num text-[#C43131]">
                {weeklyPreview.mistakeCount} 道
              </strong>{' '}
              未攻克考研错题中按错次优先抽取回测：
            </p>
            <ul className="mt-2.5 space-y-1.5">
              {unresolvedMistakes.slice(0, 3).map((m) => {
                const n = nodeMap.get(m.nodeId);
                return (
                  <li
                    key={m.id}
                    className="flex items-center justify-between gap-2 text-xs text-[#14241E]"
                  >
                    <span className="truncate">
                      • <MathText text={n?.title || '高频错题'} />
                    </span>
                    <span className="font-mono-num shrink-0 text-[11px] text-[#C43131]">
                      错 {m.wrongCount} 次
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* 10% */}
          <div className="rounded-[12px] border border-[#F2D6A2] bg-[#FEF6E7]/65 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#B4690E]">
                FSRS 遗忘临界点抢救
              </span>
              <span className="font-mono-num rounded-full bg-[#B4690E] px-2.5 py-0.5 text-xs font-bold text-white">
                10% · 1 题
              </span>
            </div>
            <p className="mt-2 text-xs text-[#52665E]">
              精准定位记忆留存概率最低的临界节点进行抢救提取：
            </p>
            <ul className="mt-2.5 space-y-1.5">
              {weeklyPreview.criticalNodes.slice(0, 3).map((n) => (
                <li
                  key={n.id}
                  className="flex items-center justify-between gap-2 text-xs text-[#14241E]"
                >
                  <span className="truncate">
                    • <MathText text={n.title} />
                  </span>
                  <span className="font-mono-num shrink-0 text-[11px] text-[#B4690E]">
                    R={Math.round(calculateRetrievability(n.fsrs) * 100)}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Weekly Exam History */}
      {weeklyReports.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-[#14241E]">
            近期周测成绩分析
          </h3>
          {weeklyReports.slice(0, 2).map((report) => (
            <div key={report.id} className="qh-card p-5">
              <ExamReportAnalytics
                report={report}
                compact
                rebalancedAdjustments={rebalancedIds[report.id]}
                onRebalance={onRebalance}
                onNavigate={onNavigate}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export interface MonthlyExamTabPanelProps {
  pasteShortcut: string;
  rebalancedIds: Record<string, string[]>;
  onRebalance: (reportId: string) => void;
  onNavigate?: (route: ActiveRoute) => void;
}

export function MonthlyExamTabPanel({
  pasteShortcut,
  rebalancedIds,
  onRebalance,
  onNavigate,
}: MonthlyExamTabPanelProps) {
  const { state, startExam } = useStudyStore();

  const latestComprehensiveReport = useMemo(() => {
    const monthly = state.examReports.find((r) => r.mode === 'monthly');
    return monthly || state.examReports[0] || null;
  }, [state.examReports]);

  return (
    <div className="space-y-5">
      {/* Monthly Mock Launch Card */}
      <div className="qh-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-semibold text-[#1B7F5C]">
                28 考研全科综合模考
              </span>
              <span className="font-mono-num text-xs text-[#7C8F87]">
                每月 {state.supervision.monthlyExamDay} 日定期综合模考
              </span>
            </div>
            <h2 className="text-xl font-semibold text-[#14241E]">
              月度考研全科综合模拟考（12 题 · 计时验收）
            </h2>
            <p className="max-w-2xl text-xs leading-relaxed text-[#52665E]">
              按当前阶段权重覆盖全部 {state.courses.length}{' '}
              门科目（数二、英语一、南大生物学专业课与政治），考后生成雷达/得分柱图并支持一键重排下阶段权重。
            </p>
          </div>

          <button
            type="button"
            onClick={() => startExam('monthly')}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-5 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-[#15694B] active:scale-[0.98]"
          >
            <Trophy size={17} weight="fill" />
            <span>开启跨学科月考模拟</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3">
            <span className="text-[11px] text-[#7C8F87]">覆盖考研科目</span>
            <p className="font-mono-num mt-1 text-lg font-semibold text-[#14241E]">
              {state.courses.length} 门
            </p>
          </div>
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3">
            <span className="text-[11px] text-[#7C8F87]">标准题量</span>
            <p className="font-mono-num mt-1 text-lg font-semibold text-[#14241E]">
              12 题
            </p>
          </div>
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3">
            <span className="text-[11px] text-[#7C8F87]">达标线</span>
            <p className="font-mono-num mt-1 text-lg font-semibold text-[#1B7F5C]">
              ≥ {state.supervision.passThreshold} 分
            </p>
          </div>
          <div className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3">
            <span className="text-[11px] text-[#7C8F87]">多模态批改</span>
            <p className="mt-1 text-sm font-semibold text-[#14241E]">
              演草纸 {pasteShortcut} 识图
            </p>
          </div>
        </div>
      </div>

      {/* Latest Monthly / Comprehensive Transcript & Subject Mastery Charts */}
      {latestComprehensiveReport && (
        <div className="qh-card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-semibold text-[#14241E]">
              <ChartBar
                size={18}
                weight="duotone"
                className="text-[#1B7F5C]"
              />
              <span>最近一次综合考成绩单与学科掌握度分析</span>
            </h3>
            <span className="font-mono-num text-xs text-[#7C8F87]">
              记录编号 {latestComprehensiveReport.id}
            </span>
          </div>
          <ExamReportAnalytics
            report={latestComprehensiveReport}
            compact={false}
            rebalancedAdjustments={rebalancedIds[latestComprehensiveReport.id]}
            onRebalance={onRebalance}
            onNavigate={onNavigate}
          />
        </div>
      )}
    </div>
  );
}
