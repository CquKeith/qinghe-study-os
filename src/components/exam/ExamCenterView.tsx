import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Calculator,
  ClockCountdown,
  Database,
  Exam,
  Lightning,
  Notebook,
  PenNib,
  Repeat,
  Trophy,
} from '@phosphor-icons/react';
import { type ExamSubTab, useStudyStore } from '../../store/useStudyStore';
import type {
  ActiveRoute,
  FullMockExamPaper,
  LanSnapTargetKind,
} from '../../types';
import { ViewFallback } from '../common/ViewFallback';
import {
  ActiveQuizRunnerPanel,
  ReadingPassageRunner,
} from './panels/ActiveQuizRunnerPanel';
import { ExamHistoryPanel } from './panels/ExamHistoryPanel';
import {
  type IncomingLanSnapPhoto,
  type ReadingPassageGroup,
} from './panels/examShared';
import { FullMockHubPanel } from './panels/FullMockHubPanel';
import { MistakeBookPanel } from './panels/MistakeBookPanel';
import { PaperMistakeModal } from './panels/PaperMistakeModal';
import {
  AfterClassTabPanel,
  MonthlyExamTabPanel,
  WeeklyExamTabPanel,
} from './panels/PracticeTabsPanel';

const LazyFullMockExamModal = React.lazy(() =>
  import('./FullMockExamModal').then((m) => ({ default: m.FullMockExamModal }))
);
const LazyCalcSpeedDrillModal = React.lazy(() =>
  import('./CalcSpeedDrillModal').then((m) => ({
    default: m.CalcSpeedDrillModal,
  }))
);
const LazyQuestionBankManagerModal = React.lazy(() =>
  import('./QuestionBankManagerModal').then((m) => ({
    default: m.QuestionBankManagerModal,
  }))
);
const LazyLanSnapModal = React.lazy(() =>
  import('./LanSnapModal').then((m) => ({ default: m.LanSnapModal }))
);
const LazyEssayWritingStudioModal = React.lazy(() =>
  import('../curriculum/EssayWritingStudioModal').then((m) => ({
    default: m.EssayWritingStudioModal,
  }))
);

export interface ExamCenterViewProps {
  initialTab?: ExamSubTab;
  onNavigate?: (route: ActiveRoute) => void;
}

export function ExamCenterView({
  initialTab,
  onNavigate,
}: ExamCenterViewProps) {
  const {
    state,
    platform,
    examSubTab,
    setExamSubTab,
    activeFullMock,
    startFullMockExam,
    discardFullMockDraft,
    unresolvedMistakes,
    startExam,
    startMistakeDrill,
    startCustomPaperQuiz,
    applyExamRebalance,
    pendingSnipCapture,
    clearPendingSnipCapture,
  } = useStudyStore();

  const isMac = platform === 'darwin';
  const pasteShortcut = isMac ? '⌘V' : 'Ctrl+V';

  useEffect(() => {
    if (initialTab) {
      setExamSubTab(initialTab);
    }
  }, [initialTab, setExamSubTab]);

  useEffect(() => {
    const onOpenEssayStudio = () => setEssayStudioOpen(true);
    window.addEventListener('qh:open-essay-studio', onOpenEssayStudio);
    return () => {
      window.removeEventListener('qh:open-essay-studio', onOpenEssayStudio);
    };
  }, []);

  // Automatically switch to mistakes tab and open PaperMistakeModal on global screen-snip capture
  useEffect(() => {
    if (!pendingSnipCapture) return;
    if (examSubTab !== 'mistakes') {
      setExamSubTab('mistakes');
    }
    setPaperModalOpen(true);
  }, [pendingSnipCapture, examSubTab, setExamSubTab]);

  // Shared cross-panel filter & rebalance state
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [rebalancedIds, setRebalancedIds] = useState<Record<string, string[]>>(
    {}
  );

  // Dedicated English I 6-Passage Split-View Reading Drill state
  const [activePassageTitle, setActivePassageTitle] = useState<string | null>(
    null
  );
  // Custom Year Mock Paper passed directly to FullMockExamModal (v3.9.0)
  const [customYearMockPaper, setCustomYearMockPaper] =
    useState<FullMockExamPaper | null>(null);

  // Modal states orchestrated by ExamCenterView
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [paperModalOpen, setPaperModalOpen] = useState(false);
  const [calcDrillOpen, setCalcDrillOpen] = useState(false);
  const [essayStudioOpen, setEssayStudioOpen] = useState(false);
  const [lanSnapTarget, setLanSnapTarget] = useState<{
    kind: LanSnapTargetKind;
    questionId?: string;
  } | null>(null);
  const [incomingLanSnap, setIncomingLanSnap] =
    useState<IncomingLanSnapPhoto | null>(null);
  const lanSnapSeqRef = useRef(0);

  const needsMultimodalSetup =
    state.aiConfig.provider === 'builtin' ||
    !state.aiConfig.enableMultimodalGrading;

  const navigateToAiSettings = useCallback(() => {
    try {
      sessionStorage.setItem('qh_settings_scroll_target', 'ai-engine-settings');
    } catch {
      // Ignore storage access restrictions
    }
    setPaperModalOpen(false);
    onNavigate?.('settings');
    window.setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent('qh:scroll-to-settings-section', {
          detail: { id: 'ai-engine-settings' },
        })
      );
    }, 60);
  }, [onNavigate]);

  const handleLanSnapPhotoReceived = useCallback(
    (payload: { imageDataUrl: string; fileName: string }) => {
      if (!payload?.imageDataUrl || !lanSnapTarget) return;
      const seq = ++lanSnapSeqRef.current;
      setIncomingLanSnap({
        seq,
        kind: lanSnapTarget.kind,
        questionId: lanSnapTarget.questionId,
        imageDataUrl: payload.imageDataUrl,
        fileName: payload.fileName,
      });
      setLanSnapTarget(null);
    },
    [lanSnapTarget]
  );

  const handleRebalance = useCallback(
    (reportId: string) => {
      const adjustments = applyExamRebalance(reportId);
      setRebalancedIds((prev) => ({ ...prev, [reportId]: adjustments }));
    },
    [applyExamRebalance]
  );

  const readingPassages = useMemo(() => {
    const map = new Map<string, ReadingPassageGroup>();
    for (const q of state.questions) {
      if (!q.passage) continue;
      const existing = map.get(q.passage.title);
      if (existing) {
        existing.questions.push(q);
      } else {
        map.set(q.passage.title, {
          title: q.passage.title,
          source: q.passage.source,
          passage: q.passage,
          questions: [q],
          primaryNodeId: q.nodeId,
        });
      }
    }
    return Array.from(map.values());
  }, [state.questions]);

  const activeReadingPassage = useMemo(
    () =>
      activePassageTitle
        ? readingPassages.find((p) => p.title === activePassageTitle) ?? null
        : null,
    [readingPassages, activePassageTitle]
  );

  const paperInitialCourseId =
    courseFilter !== 'all'
      ? courseFilter
      : state.courses[0]?.id || 'course-math2';

  // Fullscreen 3-Hour Kaoyan Full Mock Exam Hall Overlay (v2.4.0 / v3.9.0 Year Mock)
  const activeMockPaper = activeFullMock ?? customYearMockPaper;
  if (activeMockPaper) {
    return (
      <Suspense
        fallback={
          <ViewFallback variant="view" label="正在进入 3 小时全真模拟考场..." />
        }
      >
        <LazyFullMockExamModal
          key={activeMockPaper.id}
          customPaper={activeFullMock ? undefined : customYearMockPaper}
          onCloseCustomPaper={
            activeFullMock ? undefined : () => setCustomYearMockPaper(null)
          }
        />
      </Suspense>
    );
  }

  const activeQuiz = state.activeQuiz;
  const mock = state.fullMockDraft;

  const SUB_TABS: Array<{
    id: ExamSubTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'after_class',
      label: '随堂练习',
      icon: <Lightning size={16} weight="duotone" />,
    },
    {
      id: 'weekly',
      label: '周测中心',
      icon: <Exam size={16} weight="duotone" />,
    },
    {
      id: 'monthly',
      label: '月考模拟',
      icon: <Trophy size={16} weight="duotone" />,
    },
    {
      id: 'full_mock',
      label: '全真模拟考场（3h）',
      icon: <ClockCountdown size={16} weight="duotone" />,
      badge: state.fullMockReports.length,
    },
    {
      id: 'mistakes',
      label: '错题本 & 历史成绩',
      icon: <Notebook size={16} weight="duotone" />,
      badge: unresolvedMistakes.length,
    },
  ];

  return (
    <>
      {activeQuiz ? (
        <ActiveQuizRunnerPanel
          isMac={isMac}
          pasteShortcut={pasteShortcut}
          needsMultimodalSetup={needsMultimodalSetup}
          externalModalOpen={
            bankModalOpen ||
            paperModalOpen ||
            calcDrillOpen ||
            essayStudioOpen ||
            Boolean(lanSnapTarget)
          }
          incomingLanSnap={incomingLanSnap}
          rebalancedIds={rebalancedIds}
          onRebalance={handleRebalance}
          onOpenLanSnap={(questionId) =>
            setLanSnapTarget({ kind: 'scratchpad_grade', questionId })
          }
          onNavigate={onNavigate}
          onNavigateToAiSettings={onNavigate ? navigateToAiSettings : undefined}
        />
      ) : activeReadingPassage ? (
        <ReadingPassageRunner
          activeReadingPassage={activeReadingPassage}
          readingPassages={readingPassages}
          onClose={() => setActivePassageTitle(null)}
          onSelectPassage={(title) => setActivePassageTitle(title)}
        />
      ) : (
        <div className="space-y-6 pb-8">
          {mock && (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] p-4">
              <div className="min-w-0 space-y-1">
                <h2 className="text-sm font-semibold text-[var(--qh-accent-ink)]">{mock.paper.title}</h2>
                <p className="font-mono-num text-xs text-[var(--qh-ink-secondary)]">
                  未交卷 · 第 {mock.currentIdx + 1} / {mock.paper.questions.length} 题 ·
                  {'pausedMs' in mock.clock ? ' 已暂停' : mock.clock.deadline > Date.now() ? ' 计时中' : ' 时间到，待交卷'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button type="button" onClick={discardFullMockDraft} className="px-2 py-2 text-xs text-[var(--qh-danger)] hover:underline">
                  放弃本卷
                </button>
                <button
                  type="button"
                  onClick={() => startFullMockExam(mock.paper.subject)}
                  className="rounded-[10px] bg-[var(--qh-accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--qh-accent-hover)]"
                >
                  继续模考
                </button>
              </div>
            </section>
          )}
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-medium text-[#1B7F5C]">
                  <Exam size={14} weight="duotone" />
                  28 考研高强度测评闭环
                </span>
                <span className="font-mono-num text-xs text-[#7C8F87]">
                  达标及格线 {state.supervision.passThreshold}% · 题库共{' '}
                  {state.questions.length} 题
                </span>
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-[#14241E]">
                考研测评中心与智能错题本
              </h1>
              <p className="text-sm text-[#52665E]">
                四科 500 分两天全真模拟 · 演草纸画板与拍照步骤分批改 · 英语一双栏阅读与写作评阅 · 周测 60/30/10 黄金配比。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setCalcDrillOpen(true)}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3.5 py-2 text-sm font-medium text-[var(--qh-accent-ink)] transition hover:bg-[var(--qh-accent)] hover:text-white active:scale-[0.98]"
              >
                <Calculator size={16} weight="duotone" />
                <span>每日 10 分钟计算手速道场</span>
              </button>

              <button
                type="button"
                data-testid="exam-open-essay-studio-btn"
                onClick={() => setEssayStudioOpen(true)}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3.5 py-2 text-sm font-medium text-[var(--qh-accent-ink)] transition hover:bg-[var(--qh-accent)] hover:text-white active:scale-[0.98]"
              >
                <PenNib size={16} weight="duotone" />
                <span>英语一 30 分作文精批工作台</span>
              </button>

              <button
                type="button"
                onClick={() => setBankModalOpen(true)}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-2 text-sm font-medium text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)] active:scale-[0.98]"
              >
                <Database
                  size={16}
                  weight="duotone"
                  className="text-[var(--qh-accent)]"
                />
                <span>题库管理与批量补题</span>
                <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                  {state.questions.length}
                </span>
              </button>

              <button
                type="button"
                disabled={!unresolvedMistakes.length}
                onClick={() => startMistakeDrill()}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border border-[#F3BEBE] bg-[#FCECEC] px-3.5 py-2 text-sm font-medium text-[#C43131] transition hover:bg-[#F9DADA] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Repeat size={16} weight="bold" />
                <span>{unresolvedMistakes.length ? '一键刷错题' : '暂无待练错题'}</span>
                {unresolvedMistakes.length > 0 && (
                  <span className="font-mono-num rounded-full bg-[#C43131] px-1.5 py-0.5 text-[11px] font-semibold text-white">
                    {unresolvedMistakes.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => startExam('weekly')}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#15694B] active:scale-[0.98]"
              >
                <Exam size={16} weight="fill" />
                <span>立即开启周测</span>
              </button>
            </div>
          </div>

          {/* 5 Sub-Tabs Navigation Bar */}
          <div className="flex flex-wrap items-center gap-2 border-b border-[#DCE5DF] pb-3">
            {SUB_TABS.map((tab) => {
              const active = examSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setExamSubTab(tab.id)}
                  className={`inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border px-4 py-2 text-sm font-medium transition active:scale-[0.98] ${
                    active
                      ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white shadow-xs'
                      : 'border-[#DCE5DF] bg-white text-[#52665E] hover:border-[#B9DEC9] hover:text-[#14241E]'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {typeof tab.badge === 'number' && tab.badge > 0 && (
                    <span
                      className={`font-mono-num rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-[#FCECEC] text-[#C43131]'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* TAB 1: 随堂练习 */}
          {examSubTab === 'after_class' && (
            <AfterClassTabPanel
              courseFilter={courseFilter}
              onChangeCourseFilter={setCourseFilter}
              readingPassages={readingPassages}
              onOpenReadingPassage={(title) => setActivePassageTitle(title)}
              onOpenCalcDrill={() => setCalcDrillOpen(true)}
              onOpenEssayStudio={() => setEssayStudioOpen(true)}
            />
          )}

          {/* TAB 2: 周测中心 */}
          {examSubTab === 'weekly' && (
            <WeeklyExamTabPanel
              pasteShortcut={pasteShortcut}
              rebalancedIds={rebalancedIds}
              onRebalance={handleRebalance}
              onNavigate={onNavigate}
            />
          )}

          {/* TAB 3: 月考模拟 */}
          {examSubTab === 'monthly' && (
            <MonthlyExamTabPanel
              pasteShortcut={pasteShortcut}
              rebalancedIds={rebalancedIds}
              onRebalance={handleRebalance}
              onNavigate={onNavigate}
            />
          )}

          {/* TAB 3.5: 考研两天四场模拟周 · 500 分南大录线雷达 + 历年高仿真套卷 */}
          {examSubTab === 'full_mock' && (
            <FullMockHubPanel
              pasteShortcut={pasteShortcut}
              onStartYearFullMock={(paper) => setCustomYearMockPaper(paper)}
              onStartYearComprehensiveQuiz={(params) => {
                startCustomPaperQuiz(params);
              }}
            />
          )}

          {/* TAB 4: 考研错题本 & 历史成绩 */}
          {examSubTab === 'mistakes' && (
            <div className="space-y-6">
              <MistakeBookPanel
                courseFilter={courseFilter}
                onChangeCourseFilter={setCourseFilter}
                onOpenPaperModal={() => setPaperModalOpen(true)}
              />
              <ExamHistoryPanel
                rebalancedIds={rebalancedIds}
                onRebalance={handleRebalance}
                onNavigate={onNavigate}
              />
            </div>
          )}
        </div>
      )}

      {/* Paper Mistake Photo / Ctrl+V Quick Ingest + Auto Variant Generator Modal */}
      <PaperMistakeModal
        open={paperModalOpen}
        initialCourseId={paperInitialCourseId}
        pasteShortcut={pasteShortcut}
        needsMultimodalSetup={needsMultimodalSetup}
        lanSnapOpen={Boolean(lanSnapTarget)}
        incomingLanSnap={incomingLanSnap}
        onClose={() => {
          setPaperModalOpen(false);
          clearPendingSnipCapture();
        }}
        onOpenLanSnap={() => setLanSnapTarget({ kind: 'paper_mistake' })}
        onNavigateToAiSettings={onNavigate ? navigateToAiSettings : undefined}
      />

      {/* Sustainable Question-Bank Manager (JSON / Markdown / CSV Batch Import + SourceTag Drills + Export) */}
      {bankModalOpen && (
        <Suspense
          fallback={
            <ViewFallback
              variant="modal"
              label="正在加载题库管理与拆卷中心..."
            />
          }
        >
          <LazyQuestionBankManagerModal
            open
            onClose={() => setBankModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Same-Wi-Fi Phone LAN Snap Bridge Modal */}
      {Boolean(lanSnapTarget) && (
        <Suspense
          fallback={
            <ViewFallback variant="modal" label="正在加载手机局域网快拍..." />
          }
        >
          <LazyLanSnapModal
            open
            targetKind={lanSnapTarget?.kind ?? 'paper_mistake'}
            onClose={() => setLanSnapTarget(null)}
            onPhotoReceived={handleLanSnapPhotoReceived}
          />
        </Suspense>
      )}

      {/* Math II Daily 10-Min Calculation Speed Drill Dojo (v3.4.0) */}
      {calcDrillOpen && (
        <Suspense
          fallback={
            <ViewFallback
              variant="modal"
              label="正在加载每日计算手速道场..."
            />
          }
        >
          <LazyCalcSpeedDrillModal
            open
            onClose={() => setCalcDrillOpen(false)}
          />
        </Suspense>
      )}

      {/* Kaoyan English I 30-Point Timed Essay Grading & Upgrade Studio (v3.5.0) */}
      {essayStudioOpen && (
        <Suspense
          fallback={
            <ViewFallback
              variant="modal"
              label="正在加载英语一 30 分作文工作台..."
            />
          }
        >
          <LazyEssayWritingStudioModal
            open
            onClose={() => setEssayStudioOpen(false)}
          />
        </Suspense>
      )}
    </>
  );
}
