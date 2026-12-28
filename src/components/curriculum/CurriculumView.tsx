import React, { Suspense, useEffect, useMemo, useState } from 'react';
import {
  ArrowsClockwise,
  Article,
  BookOpen,
  CalendarBlank,
  CaretDown,
  CaretUp,
  ChartLine,
  ChartLineUp,
  Cube,
  Dna,
  Flask,
  FolderOpen,
  GraduationCap,
  Leaf,
  MathOperations,
  Microscope,
  Package,
  Path,
  PenNib,
  Plus,
  SquaresFour,
  Translate,
} from '@phosphor-icons/react';
import { ARSENAL_PACK_CATALOG } from '../../data/arsenal';
import { RecoveryDialog } from '../common/RecoveryDialog';
import { type ExamSubTab, useStudyStore } from '../../store/useStudyStore';
import type {
  ActiveRoute,
  CourseCategory,
  KnowledgeNode,
  StudyStage,
} from '../../types';
import { ViewFallback } from '../common/ViewFallback';
import { AddCourseDrawer } from './panels/AddCourseDrawer';
import {
  type BioLabSubTab,
  type Lab3dSubTab,
  STUDY_STAGE_META,
  type VaultTab,
} from './panels/curriculumShared';
import { KnowledgeTreePanel } from './panels/KnowledgeTreePanel';
import { LocalFolderRagPanel } from './panels/LocalFolderRagPanel';
import {
  EssayTemplatesVaultPanel,
  FormulasVaultPanel,
  LongSentencesVaultPanel,
} from './panels/ResourceVaultPanels';

const LazyMath3dLab = React.lazy(() => import('../lab3d/Math3dLab'));
const LazyMath2dInteractiveLab = React.lazy(
  () => import('../lab3d/Math2dInteractiveLab')
);
const LazyBio3dAnatomyLab = React.lazy(() => import('../lab3d/Bio3dAnatomyLab'));
const LazyBioPathwayLab = React.lazy(() =>
  import('./BioPathwayLab').then((m) => ({ default: m.BioPathwayLab }))
);
const LazyExperimentalDesignLab = React.lazy(() =>
  import('./ExperimentalDesignLab').then((m) => ({
    default: m.ExperimentalDesignLab,
  }))
);
const LazyBioAssayKineticsLab = React.lazy(() =>
  import('./BioAssayKineticsLab').then((m) => ({
    default: m.BioAssayKineticsLab,
  }))
);
const LazyArsenalManagerModal = React.lazy(() =>
  import('./ArsenalManagerModal').then((m) => ({
    default: m.ArsenalManagerModal,
  }))
);
const LazyEssayWritingStudioModal = React.lazy(() =>
  import('./EssayWritingStudioModal').then((m) => ({
    default: m.EssayWritingStudioModal,
  }))
);
const LazyFeynmanTutorModal = React.lazy(() =>
  import('./FeynmanTutorModal').then((m) => ({ default: m.FeynmanTutorModal }))
);

export interface CurriculumViewProps {
  initialCourseId?: string | null;
  onNavigate?: (
    route: ActiveRoute,
    opts?: { examTab?: ExamSubTab; courseId?: string }
  ) => void;
}

export function CurriculumView({
  initialCourseId,
  onNavigate,
}: CurriculumViewProps) {
  const {
    state,
    overdueTasks,
    selectedCourseId,
    setSelectedCourseId,
    generateSchedule,
    installedArsenalPacks,
    uiDensityMode,
    setUiDensityMode,
  } = useStudyStore();

  const [vaultTab, setVaultTab] = useState<VaultTab>('tree');
  const [advancedLabsExpanded, setAdvancedLabsExpanded] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [bioLabSubTab, setBioLabSubTab] = useState<BioLabSubTab>('pathway');
  const [lab3dSubTab, setLab3dSubTab] = useState<Lab3dSubTab>('math3d');
  const [feynmanNode, setFeynmanNode] = useState<KnowledgeNode | null>(null);
  const [arsenalModalOpen, setArsenalModalOpen] = useState(false);
  const [essayStudioOpen, setEssayStudioOpen] = useState(false);
  const [essayStudioInit, setEssayStudioInit] = useState<{
    kind?: 'part_a' | 'part_b';
    templateId?: string;
  }>({});
  const [inlineRagQuery, setInlineRagQuery] = useState('');
  const [scheduleBanner, setScheduleBanner] = useState<string | null>(null);

  // Add Custom Course Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPresetCategory, setDrawerPresetCategory] = useState<
    CourseCategory | undefined
  >(undefined);
  const [drawerOpenSeq, setDrawerOpenSeq] = useState(0);

  // Cross-component deep links from CommandPalette (⌘K) & Vault panels for Arsenal, RAG & Essay Studio
  useEffect(() => {
    const onOpenArsenal = () => setArsenalModalOpen(true);
    const onOpenEssayStudio = (event: Event) => {
      const detail = (
        event as CustomEvent<{ kind?: 'part_a' | 'part_b'; templateId?: string }>
      ).detail;
      setEssayStudioInit({
        kind: detail?.kind,
        templateId: detail?.templateId,
      });
      setEssayStudioOpen(true);
    };
    const onOpenRag = (event: Event) => {
      const detail = (event as CustomEvent<{ query?: string }>).detail;
      setVaultTab('local_folder');
      if (detail?.query) {
        setInlineRagQuery(detail.query);
      }
    };

    window.addEventListener('qh:open-arsenal-modal', onOpenArsenal);
    window.addEventListener('qh:open-essay-studio', onOpenEssayStudio);
    window.addEventListener('qh:open-curriculum-rag', onOpenRag);

    try {
      if (sessionStorage.getItem('qh_open_arsenal_modal') === '1') {
        sessionStorage.removeItem('qh_open_arsenal_modal');
        setArsenalModalOpen(true);
      }
      if (sessionStorage.getItem('qh_open_essay_studio') === '1') {
        sessionStorage.removeItem('qh_open_essay_studio');
        setEssayStudioOpen(true);
      }
      const pendingRag = sessionStorage.getItem('qh_curriculum_rag_query');
      if (pendingRag) {
        sessionStorage.removeItem('qh_curriculum_rag_query');
        setVaultTab('local_folder');
        setInlineRagQuery(pendingRag);
      }
    } catch {
      // Ignore restricted storage
    }

    return () => {
      window.removeEventListener('qh:open-arsenal-modal', onOpenArsenal);
      window.removeEventListener('qh:open-essay-studio', onOpenEssayStudio);
      window.removeEventListener('qh:open-curriculum-rag', onOpenRag);
    };
  }, []);

  const currentStage: StudyStage =
    state.studentProfile.studyStage ?? 'foundation';
  const stageMeta = STUDY_STAGE_META[currentStage];
  const localVaultFiles = state.localVaultFiles ?? [];

  // Sync external course selection
  useEffect(() => {
    if (
      initialCourseId &&
      state.courses.some((c) => c.id === initialCourseId)
    ) {
      setSelectedCourseId(initialCourseId);
    }
  }, [initialCourseId, state.courses, setSelectedCourseId]);

  const activeCourseId = useMemo(() => {
    if (
      selectedCourseId &&
      state.courses.some((c) => c.id === selectedCourseId)
    ) {
      return selectedCourseId;
    }
    return state.courses[0]?.id ?? null;
  }, [selectedCourseId, state.courses]);

  const handleOpenDrawer = (presetCategory?: CourseCategory) => {
    setDrawerPresetCategory(presetCategory);
    setDrawerOpenSeq((seq) => seq + 1);
    setDrawerOpen(true);
  };

  const handleRescheduleOverdue = () => setRecovering(true);

  const handleGenerateSchedule = () => {
    const res = generateSchedule(7);
    setScheduleBanner(res.summary);
  };

  const handleOpenCourseTree = (courseId: string) => {
    setSelectedCourseId(courseId);
    setVaultTab('tree');
  };

  useEffect(() => {
    if (uiDensityMode === 'clean') {
      setAdvancedLabsExpanded(false);
      setVaultTab((prev) =>
        prev === 'bio_lab' || prev === 'lab_3d' ? 'tree' : prev
      );
    }
  }, [uiDensityMode]);

  const handleToggleAdvancedLabs = () => {
    setAdvancedLabsExpanded((prev) => {
      const next = !prev;
      if (!next && (vaultTab === 'bio_lab' || vaultTab === 'lab_3d')) {
        setVaultTab('tree');
      }
      return next;
    });
  };

  const coreVaultTabs = [
    {
      id: 'tree' as VaultTab,
      label: '课程知识树与排期',
      count: state.nodes.length,
      icon: <BookOpen size={16} weight="duotone" />,
    },
    {
      id: 'formulas' as VaultTab,
      label: `数学二公式宝典 (${state.formulas.length})`,
      count: null,
      icon: <MathOperations size={16} weight="duotone" />,
    },
    {
      id: 'sentences' as VaultTab,
      label: `英语一长难句精析 (${state.longSentences.length})`,
      count: null,
      icon: <Translate size={16} weight="duotone" />,
    },
    {
      id: 'essays' as VaultTab,
      label: `英语一大小作文模板 (${state.essayTemplates.length})`,
      count: null,
      icon: <Article size={16} weight="duotone" />,
    },
    {
      id: 'local_folder' as VaultTab,
      label: '本地文件夹',
      count: state.localVaultPath ? localVaultFiles.length : null,
      icon: <FolderOpen size={16} weight="duotone" />,
    },
  ];

  const advancedLabTabs = [
    {
      id: 'bio_lab' as VaultTab,
      label: '南大生物实验室',
      count: null,
      icon: <Flask size={16} weight="duotone" />,
    },
    {
      id: 'lab_3d' as VaultTab,
      label: '3D 空间与分子实验室',
      count: null,
      icon: <Cube size={16} weight="duotone" />,
    },
  ];

  const renderVaultTabButton = (tab: {
    id: VaultTab;
    label: string;
    count: number | null;
    icon: React.ReactNode;
  }) => {
    const active = vaultTab === tab.id;
    return (
      <button
        key={tab.id}
        type="button"
        data-vault-tab-btn={tab.id}
        onClick={() => setVaultTab(tab.id)}
        className={`inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border px-3.5 py-2 text-sm font-medium transition active:scale-[0.98] ${
          active
            ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white shadow-xs'
            : 'border-[#DCE5DF] bg-white text-[#52665E] hover:border-[#B9DEC9] hover:text-[#14241E]'
        }`}
      >
        {tab.icon}
        <span>{tab.label}</span>
        {tab.count !== null && (
          <span
            className={`font-mono-num rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
              active
                ? 'bg-white/20 text-white'
                : 'bg-[#EFF4F0] text-[#52665E]'
            }`}
          >
            {tab.count}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-6 pb-8" data-ui-density-mode={uiDensityMode}>
      {recovering && <RecoveryDialog onClose={() => setRecovering(false)} />}
      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-medium text-[#1B7F5C]">
              <GraduationCap size={14} weight="duotone" />
              {state.studentProfile.examCohort || '28 考研'} ·{' '}
              {state.studentProfile.targetUniversity || '南京大学'}
              {state.studentProfile.targetMajor || '生物学'}四科路线图
            </span>
            <span className="rounded-full border border-[#DCE5DF] bg-white px-2.5 py-0.5 text-xs font-medium text-[#14241E]">
              当前阶段：{stageMeta.label}
            </span>
            <span className="font-mono-num text-xs text-[#7C8F87]">
              共 {state.courses.length} 门在修 · {state.nodes.length} 个知识节点
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#14241E]">
            28 考研课程知识库与资料宝典
          </h1>
          <p className="text-sm text-[#52665E]">
            {stageMeta.focusSummary}；内置数二公式宝典、英语一长难句与大小作文模板，支持 PDF/MD/TXT 考纲解析与费曼 AI 追问。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {vaultTab === 'tree' && (
            <>
              <button
                type="button"
                onClick={handleRescheduleOverdue}
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border px-3.5 py-2 text-sm font-medium transition active:scale-[0.98] ${
                  overdueTasks.length > 0
                    ? 'border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E] hover:bg-[#FDECC9]'
                    : 'border-[#DCE5DF] bg-white text-[#14241E] hover:bg-[#EFF4F0]'
                }`}
              >
                <ArrowsClockwise size={16} weight="regular" />
                <span>智能重排逾期任务</span>
                {overdueTasks.length > 0 && (
                  <span className="font-mono-num rounded-full bg-[#B4690E] px-1.5 py-0.5 text-[11px] font-semibold text-white">
                    {overdueTasks.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={handleGenerateSchedule}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-2 text-sm font-medium text-[#14241E] transition hover:bg-[#EFF4F0] active:scale-[0.98]"
              >
                <CalendarBlank size={16} weight="regular" />
                <span>补全 7 日自动排期</span>
              </button>
            </>
          )}

          <button
            type="button"
            data-testid="curriculum-open-essay-studio-btn"
            onClick={() => {
              setEssayStudioInit({});
              setEssayStudioOpen(true);
            }}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3.5 py-2 text-sm font-semibold text-[var(--qh-accent-ink)] transition hover:bg-[var(--qh-accent)] hover:text-white active:scale-[0.98]"
          >
            <PenNib size={16} weight="duotone" />
            <span>30 分作文精批工作台</span>
          </button>

          <button
            type="button"
            data-testid="curriculum-open-arsenal-btn"
            onClick={() => setArsenalModalOpen(true)}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE] px-3.5 py-2 text-sm font-semibold text-[#15694B] transition hover:bg-[#D9EFE4] active:scale-[0.98]"
          >
            <Package size={16} weight="duotone" />
            <span>官方超级军火库</span>
            <span className="font-mono-num rounded-full bg-white px-1.5 py-0.5 text-[11px] font-semibold text-[#15694B]">
              {installedArsenalPacks.length}/{ARSENAL_PACK_CATALOG.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenDrawer()}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-[#15694B] active:scale-[0.98]"
          >
            <Plus size={16} weight="bold" />
            <span>新增自选学习内容</span>
          </button>
        </div>
      </div>

      {/* Top Resource Vault Bar (All 7 tabs in Pro; Core 5 + 1-Click Expandable Advanced Labs in Clean) */}
      <div className="space-y-2.5 border-b border-[#DCE5DF] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {coreVaultTabs.map(renderVaultTabButton)}

          {uiDensityMode === 'pro' ? (
            advancedLabTabs.map(renderVaultTabButton)
          ) : (
            <>
              <button
                type="button"
                aria-expanded={advancedLabsExpanded}
                data-testid="curriculum-advanced-labs-toggle"
                onClick={handleToggleAdvancedLabs}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3.5 py-2 text-sm font-semibold transition active:scale-[0.98] qh-focus-ring ${
                  advancedLabsExpanded
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                    : 'border-[var(--qh-accent-border)] bg-[var(--qh-surface-elevated)] text-[var(--qh-accent-ink)] hover:bg-[var(--qh-accent-tint)]'
                }`}
              >
                <Flask size={15} weight="duotone" className="shrink-0" />
                <span>
                  {advancedLabsExpanded
                    ? '收起进阶实验室'
                    : '展开进阶 3D 与生物实验室'}
                </span>
                {advancedLabsExpanded ? (
                  <CaretUp size={13} weight="bold" className="shrink-0" />
                ) : (
                  <CaretDown size={13} weight="bold" className="shrink-0" />
                )}
              </button>

              <button
                type="button"
                data-testid="curriculum-switch-pro-btn"
                onClick={() => setUiDensityMode('pro')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-accent-ink)] px-3 py-2 text-xs font-medium text-[var(--qh-ink-secondary)] transition active:scale-[0.98] qh-focus-ring"
              >
                <SquaresFour size={14} weight="duotone" className="shrink-0" />
                <span>切回全功能</span>
              </button>
            </>
          )}
        </div>

        {uiDensityMode === 'clean' && advancedLabsExpanded && (
          <div
            data-testid="curriculum-advanced-labs-panel"
            className="flex flex-wrap items-center justify-between gap-2.5 rounded-[12px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/55 px-3.5 py-2.5"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
                <Leaf size={13} weight="duotone" className="shrink-0" />
                <span>进阶交互实验室</span>
              </span>
              {advancedLabTabs.map(renderVaultTabButton)}
            </div>
            <span className="text-xs text-[var(--qh-ink-secondary)]">
              含：3D 实验室 · 生物代谢通路 · 实验图谱与酶动力学 · 高数 2D 动态画板
            </span>
          </div>
        )}
      </div>

      {/* VAULT TAB 1: 课程知识树与排期 */}
      {vaultTab === 'tree' && (
        <KnowledgeTreePanel
          activeCourseId={activeCourseId}
          currentStage={currentStage}
          scheduleBanner={scheduleBanner}
          onClearScheduleBanner={() => setScheduleBanner(null)}
          onRescheduleOverdue={handleRescheduleOverdue}
          onGenerateSchedule={handleGenerateSchedule}
          onOpenDrawer={handleOpenDrawer}
          onOpenFeynman={setFeynmanNode}
          onNavigate={onNavigate}
        />
      )}

      {/* VAULT TAB 2: 数学二公式宝典 */}
      {vaultTab === 'formulas' && <FormulasVaultPanel />}

      {/* VAULT TAB 3: 英语一长难句精析 */}
      {vaultTab === 'sentences' && <LongSentencesVaultPanel />}

      {/* VAULT TAB 4: 英语一大小作文模板 */}
      {vaultTab === 'essays' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/45 px-4 py-3">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
                  <PenNib size={13} weight="duotone" />
                  <span>英语一 30 分写作实战闭环</span>
                </span>
                <span className="text-xs text-[var(--qh-ink-secondary)]">
                  Part A 15 分钟 / Part B 35 分钟限时写练 · 词数红绿标尺 · 四维评分与逐句升格
                </span>
              </div>
            </div>
            <button
              type="button"
              data-testid="curriculum-essays-open-studio-btn"
              onClick={() => {
                setEssayStudioInit({});
                setEssayStudioOpen(true);
              }}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98]"
            >
              <PenNib size={14} weight="duotone" />
              <span>打开英语一 30 分作文精批工作台</span>
            </button>
          </div>
          <EssayTemplatesVaultPanel />
        </div>
      )}

      {/* VAULT TAB 5: 本地文件夹资料库 + 纯离线 BM25 RAG */}
      {vaultTab === 'local_folder' && (
        <LocalFolderRagPanel
          inlineRagQuery={inlineRagQuery}
          onChangeInlineRagQuery={setInlineRagQuery}
          onOpenCourseTree={handleOpenCourseTree}
          onNavigate={onNavigate}
        />
      )}

      {/* VAULT TAB 6: 南大生物实验室（代谢通路模拟器 + 实验设计 5 步训练舱 + 实验图谱与酶动力学） */}
      {vaultTab === 'bio_lab' && (
        <div className="space-y-5" data-vault-tab="bio_lab">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#B9DEC9] bg-[#FAFDFB] px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-semibold text-[#15694B]">
                <Flask size={14} weight="duotone" />
                <span>南京大学生物学专业课交互实验室</span>
              </span>
              <span className="text-xs text-[#52665E]">
                生化代谢断路推演 · 压轴实验设计 5 步闭环 · 酶动力学与 12 组实验图谱判读
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 rounded-[10px] border border-[#DCE5DF] bg-[#EFF4F0] p-1 max-w-full">
              <button
                type="button"
                data-bio-lab-subtab="pathway"
                onClick={() => setBioLabSubTab('pathway')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
                  bioLabSubTab === 'pathway'
                    ? 'bg-[#1B7F5C] text-white shadow-xs'
                    : 'text-[#52665E] hover:text-[#14241E]'
                }`}
              >
                <Path size={14} weight="duotone" />
                <span>生化代谢通路模拟器</span>
              </button>
              <button
                type="button"
                data-bio-lab-subtab="experimental"
                onClick={() => setBioLabSubTab('experimental')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
                  bioLabSubTab === 'experimental'
                    ? 'bg-[#1B7F5C] text-white shadow-xs'
                    : 'text-[#52665E] hover:text-[#14241E]'
                }`}
              >
                <Microscope size={14} weight="duotone" />
                <span>实验设计 5 步训练舱</span>
              </button>
              <button
                type="button"
                data-bio-lab-subtab="assay_kinetics"
                onClick={() => setBioLabSubTab('assay_kinetics')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
                  bioLabSubTab === 'assay_kinetics'
                    ? 'bg-[#1B7F5C] text-white shadow-xs'
                    : 'text-[#52665E] hover:text-[#14241E]'
                }`}
              >
                <ChartLineUp size={14} weight="duotone" />
                <span>实验图谱 &amp; 酶动力学</span>
              </button>
            </div>
          </div>

          <Suspense
            fallback={
              <ViewFallback
                variant="panel"
                label="正在按需加载南大生物交互实验室..."
              />
            }
          >
            {bioLabSubTab === 'pathway' ? (
              <LazyBioPathwayLab />
            ) : bioLabSubTab === 'experimental' ? (
              <LazyExperimentalDesignLab />
            ) : (
              <LazyBioAssayKineticsLab />
            )}
          </Suspense>
        </div>
      )}

      {/* VAULT TAB 7: 3D 空间与分子实验室（数二 3D 积分与旋转体 + 高数 2D 动态画板 + 南大生物 3D 解剖台） */}
      {vaultTab === 'lab_3d' && (
        <div className="space-y-5" data-vault-tab="lab_3d">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#B9DEC9] bg-[#FAFDFB] px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-semibold text-[#15694B]">
                <Cube size={14} weight="duotone" />
                <span>3D 空间与分子实验室</span>
              </span>
              <span className="text-xs text-[#52665E]">
                按需懒加载 · 数二 3D 曲面与高数 2D 纯 Canvas 动态画板 · 南大生物 3D 分子爆炸拆解
              </span>
            </div>

            <div
              role="tablist"
              aria-label="3D 实验室学科切换"
              className="flex flex-wrap items-center gap-1.5 rounded-[10px] border border-[#DCE5DF] bg-[#EFF4F0] p-1 max-w-full"
            >
              <button
                type="button"
                role="tab"
                aria-selected={lab3dSubTab === 'math3d'}
                data-lab3d-subtab="math3d"
                onClick={() => setLab3dSubTab('math3d')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
                  lab3dSubTab === 'math3d'
                    ? 'bg-[#1B7F5C] text-white shadow-xs'
                    : 'text-[#52665E] hover:text-[#14241E]'
                }`}
              >
                <MathOperations size={14} weight="duotone" />
                <span>数学二 3D 积分与旋转体</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={lab3dSubTab === 'math2d'}
                data-lab3d-subtab="math2d"
                onClick={() => setLab3dSubTab('math2d')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
                  lab3dSubTab === 'math2d'
                    ? 'bg-[#1B7F5C] text-white shadow-xs'
                    : 'text-[#52665E] hover:text-[#14241E]'
                }`}
              >
                <ChartLine size={14} weight="duotone" />
                <span>高数 2D 动态画板</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={lab3dSubTab === 'bio3d'}
                data-lab3d-subtab="bio3d"
                onClick={() => setLab3dSubTab('bio3d')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
                  lab3dSubTab === 'bio3d'
                    ? 'bg-[#1B7F5C] text-white shadow-xs'
                    : 'text-[#52665E] hover:text-[#14241E]'
                }`}
              >
                <Dna size={14} weight="duotone" />
                <span>南大生物 3D 分子解剖台</span>
              </button>
            </div>
          </div>

          <Suspense
            fallback={
              <div
                data-testid="lab3d-suspense-fallback"
                className="qh-card flex flex-col items-center justify-center gap-3 py-16 text-center"
              >
                <div className="inline-flex h-12 w-12 items-center justify-center rounded-[14px] border border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]">
                  <ArrowsClockwise
                    size={22}
                    weight="bold"
                    className="animate-spin"
                  />
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-[#14241E]">
                    正在按需加载空间与高数交互实验引擎...
                  </div>
                  <p className="text-xs text-[#52665E]">
                    主界面与刷题页不预载 Three.js，离开标签页将自动暂停帧渲染以节省电量
                  </p>
                </div>
              </div>
            }
          >
            {lab3dSubTab === 'math3d' ? (
              <LazyMath3dLab />
            ) : lab3dSubTab === 'math2d' ? (
              <LazyMath2dInteractiveLab />
            ) : (
              <LazyBio3dAnatomyLab />
            )}
          </Suspense>
        </div>
      )}

      {/* "+ 新增自选学习内容" Slide-over Drawer Modal */}
      <AddCourseDrawer
        open={drawerOpen}
        presetCategory={drawerPresetCategory}
        openRequestSeq={drawerOpenSeq}
        onClose={() => setDrawerOpen(false)}
        onCourseCreated={handleOpenCourseTree}
        onNavigate={onNavigate}
      />

      {/* Multi-Turn Socratic Feynman AI Tutor Modal */}
      {feynmanNode && (
        <Suspense
          fallback={
            <ViewFallback variant="modal" label="正在打开费曼追问导师..." />
          }
        >
          <LazyFeynmanTutorModal
            node={feynmanNode}
            courseName={
              state.courses.find((c) => c.id === feynmanNode.courseId)
                ?.shortName
            }
            onClose={() => setFeynmanNode(null)}
          />
        </Suspense>
      )}

      {/* Official Super Content Arsenal Lazy-Load Modal */}
      {arsenalModalOpen && (
        <Suspense
          fallback={
            <ViewFallback variant="modal" label="正在加载官方超级军火库..." />
          }
        >
          <LazyArsenalManagerModal
            open
            onClose={() => setArsenalModalOpen(false)}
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
            initialKind={essayStudioInit.kind}
            initialTemplateId={essayStudioInit.templateId}
            onClose={() => setEssayStudioOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
