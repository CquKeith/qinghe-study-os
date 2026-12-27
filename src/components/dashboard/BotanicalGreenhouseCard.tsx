import React, { Suspense, useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  BatteryCharging,
  Check,
  Cube,
  Drop,
  Leaf,
  Plant,
  Sparkle,
  Warning,
} from '@phosphor-icons/react';
import { calculateRetrievability } from '../../services/fsrs';
import { useStudyStore } from '../../store/useStudyStore';
import type {
  BotanicalSpecies,
  BotanicalStageId,
  StudyAppState,
} from '../../types';

const Terrarium3dView = React.lazy(() => import('../lab3d/Terrarium3dView'));

export type BotanicalVitality = 'hydrated' | 'needs_water';

export interface BotanicalStageSpec {
  id: BotanicalStageId;
  index: number;
  roman: string;
  label: string;
  latinPhase: string;
  minPoints: number;
  maxPoints: number | null;
  arabidopsisNote: string;
  riceNote: string;
}

export interface BotanicalSpeciesSpec {
  id: BotanicalSpecies;
  name: string;
  latinName: string;
  family: string;
  scaleLabel: string;
  specimenCode: string;
}

export interface BotanicalGrowthSummary {
  species: BotanicalSpecies;
  stageId: BotanicalStageId;
  stageIndex: number;
  stageRoman: string;
  stageName: string;
  latinPhase: string;
  stageNote: string;
  nextStageId: BotanicalStageId | null;
  nextStageName: string | null;
  vitality: BotanicalVitality;
  vitalityLabel: string;
  vitalityReason: string;
  growthPoints: number;
  pointsToNextStage: number;
  progressToNextPct: number;
  overallProgressPct: number;
  overdueRescueCount: number;
  hasRecentEmergencyEscape: boolean;
  totalFocusMinutes: number;
  streakDays: number;
  avgMastery: number;
  reviewedUnits: number;
}

export const BOTANICAL_SPECIES_META: Record<BotanicalSpecies, BotanicalSpeciesSpec> = {
  arabidopsis: {
    id: 'arabidopsis',
    name: '拟南芥',
    latinName: 'Arabidopsis thaliana (L.) Heynh.',
    family: 'Brassicaceae · 十字花科模式植物',
    scaleLabel: '10 mm',
    specimenCode: 'NJU-BIO · AT-Col0',
  },
  rice: {
    id: 'rice',
    name: '青禾水稻',
    latinName: 'Oryza sativa L. subsp. japonica',
    family: 'Poaceae · 禾本科经典作物',
    scaleLabel: '5 cm',
    specimenCode: 'QH-OS · Nipponbare',
  },
};

export const BOTANICAL_STAGES: readonly BotanicalStageSpec[] = [
  {
    id: 'seed',
    index: 0,
    roman: 'I',
    label: '萌发期',
    latinPhase: 'Germination',
    minPoints: 0,
    maxPoints: 100,
    arabidopsisNote: '种皮吸水破壳，胚根顺向地性向下延伸，静待首批专注与背词激活生长。',
    riceNote: '颖果吸胀露白，胚芽鞘与种子根初生，开启每日稳定备考节律。',
  },
  {
    id: 'cotyledon',
    index: 1,
    roman: 'II',
    label: '子叶展开',
    latinPhase: 'Cotyledon Expansion',
    minPoints: 100,
    maxPoints: 280,
    arabidopsisNote: '下胚轴挺立，两片倒卵形子叶水平舒展，初建稳定光合与记忆闭环。',
    riceNote: '纤细真叶突破胚芽鞘展开，平行叶脉清晰可见，进入基础夯实节奏。',
  },
  {
    id: 'rosette',
    index: 2,
    roman: 'III',
    label: '莲座叶期',
    latinPhase: 'Rosette Vegetative',
    minPoints: 280,
    maxPoints: 600,
    arabidopsisNote: '基生叶呈螺旋莲座铺展，持续积蓄数二与英一核心知识能量。',
    riceNote: '多蘖成丛、叶鞘紧实，四科知识网络初步成型并稳定扩容。',
  },
  {
    id: 'bolting',
    index: 3,
    roman: 'IV',
    label: '抽薹期',
    latinPhase: 'Bolting Elongation',
    minPoints: 600,
    maxPoints: 1050,
    arabidopsisNote: '主花序轴迅速拔节抽薹，茎生叶错落护茎，进入强化提分窗口。',
    riceNote: '节间伸长拔节、剑叶挺立，幼穗在叶鞘内孕育，冲刺真题综合力。',
  },
  {
    id: 'flowering',
    index: 4,
    roman: 'V',
    label: '盛花期',
    latinPhase: 'Anthesis & Flowering',
    minPoints: 1050,
    maxPoints: 1600,
    arabidopsisNote: '总状花序簇生四瓣十字白花，全真模考与专题复盘全面绽放。',
    riceNote: '圆锥稻穗齐抽扬花，花药轻颤授粉，四科模拟进入高稳态输出期。',
  },
  {
    id: 'silique',
    index: 5,
    roman: 'VI',
    label: '结荚上岸',
    latinPhase: 'Silique Maturation',
    minPoints: 1600,
    maxPoints: null,
    arabidopsisNote: '修长角果饱满昂扬，假隔膜与籽粒清晰可辨，以最佳状态奔赴南大初试。',
    riceNote: '饱满金穗低垂满仓，千日蓄力凝成考场从容，静待金榜题名。',
  },
] as const;

const RECENT_ESCAPE_WINDOW_MS = 48 * 60 * 60 * 1000;

function safeFiniteNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function isTimestampWithinWindow(
  iso: string | null | undefined,
  nowMs: number,
  windowMs: number
): boolean {
  if (!iso || typeof iso !== 'string') return false;
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return false;
  const diff = nowMs - ts;
  return diff >= 0 && diff <= windowMs;
}

/**
 * Pure, deterministic growth & vitality calculator across all 6 authentic botanical stages.
 * Guarantees fresh formal zero-start yields hydrated `seed` (0%) with zero `NaN`.
 */
export function computeBotanicalGrowth(
  state: StudyAppState,
  now: Date = new Date()
): BotanicalGrowthSummary {
  const nowMs = now.getTime();
  const species: BotanicalSpecies =
    state.botanicalSpecies === 'rice' ? 'rice' : 'arabidopsis';

  const heatmapEntries = Object.values(state.heatmapHistory || {});
  const heatmapFocusMinutes = heatmapEntries.reduce(
    (sum, day) => sum + Math.max(0, safeFiniteNumber(day?.focusMinutes)),
    0
  );
  const heatmapTasksDone = heatmapEntries.reduce(
    (sum, day) => sum + Math.max(0, safeFiniteNumber(day?.tasksDone)),
    0
  );
  const heatmapQuizzesDone = heatmapEntries.reduce(
    (sum, day) => sum + Math.max(0, safeFiniteNumber(day?.quizzesDone)),
    0
  );
  const heatmapVocabDone = heatmapEntries.reduce(
    (sum, day) => sum + Math.max(0, safeFiniteNumber(day?.vocabDone)),
    0
  );

  const dailyStatsMinutes = (state.dailyStats || []).reduce(
    (sum, d) => sum + Math.max(0, safeFiniteNumber(d?.focusMinutes)),
    0
  );
  const completedTaskMinutes = (state.tasks || [])
    .filter((t) => t.status === 'completed')
    .reduce((sum, t) => sum + Math.max(0, safeFiniteNumber(t?.actualMinutes)), 0);
  const completedTasksCount = Math.max(
    heatmapTasksDone,
    (state.tasks || []).filter((t) => t.status === 'completed').length
  );

  const liveElapsedMinutes =
    state.focus?.isActive && safeFiniteNumber(state.focus?.elapsedSeconds) > 0
      ? Math.floor(safeFiniteNumber(state.focus.elapsedSeconds) / 60)
      : 0;

  const totalFocusMinutes = Math.max(
    0,
    Math.round(
      Math.max(heatmapFocusMinutes, dailyStatsMinutes, completedTaskMinutes) +
        liveElapsedMinutes
    )
  );

  const streakDays = Math.max(
    0,
    Math.round(safeFiniteNumber(state.studentProfile?.streakDays))
  );

  const nodes = Array.isArray(state.nodes) ? state.nodes : [];
  const flashcards = Array.isArray(state.flashcards) ? state.flashcards : [];

  const avgMastery =
    nodes.length > 0
      ? Math.round(
          nodes.reduce(
            (sum, n) => sum + Math.max(0, Math.min(100, safeFiniteNumber(n?.mastery))),
            0
          ) / nodes.length
        )
      : 0;

  const reviewedNodesCount = nodes.filter(
    (n) => safeFiniteNumber(n?.fsrs?.reps) > 0
  ).length;
  const reviewedFlashcardsCount = flashcards.filter(
    (c) => safeFiniteNumber(c?.fsrs?.reps) > 0
  ).length;
  const vocabToday = Math.max(0, Math.round(safeFiniteNumber(state.vocabReviewedToday)));
  const reviewedUnits =
    reviewedNodesCount +
    Math.max(reviewedFlashcardsCount, vocabToday, Math.min(300, heatmapVocabDone));

  const examReportsCount = Array.isArray(state.examReports)
    ? state.examReports.length
    : 0;
  const fullMockReportsCount = Array.isArray(state.fullMockReports)
    ? state.fullMockReports.length
    : 0;
  const assessmentsDone =
    Math.max(examReportsCount, heatmapQuizzesDone) + fullMockReportsCount * 3;

  // Transparent composite botanical growth points (zero-start -> strictly 0)
  const focusPts = Math.floor(totalFocusMinutes / 20);
  const streakPts = streakDays * 14;
  const masteryPts = Math.round(avgMastery * 6);
  const reviewPts = Math.min(260, Math.floor(reviewedUnits * 1.2));
  const assessmentPts = assessmentsDone * 25;
  const taskPts = Math.min(240, completedTasksCount * 3);

  const growthPoints = Math.max(
    0,
    focusPts + streakPts + masteryPts + reviewPts + assessmentPts + taskPts
  );

  let activeStage: BotanicalStageSpec = BOTANICAL_STAGES[0];
  for (const stage of BOTANICAL_STAGES) {
    if (growthPoints >= stage.minPoints) {
      activeStage = stage;
    }
  }

  const nextStage: BotanicalStageSpec | null =
    BOTANICAL_STAGES[activeStage.index + 1] ?? null;

  let progressToNextPct = 100;
  let pointsToNextStage = 0;
  if (nextStage) {
    const span = Math.max(1, nextStage.minPoints - activeStage.minPoints);
    const earnedInStage = Math.max(0, growthPoints - activeStage.minPoints);
    progressToNextPct = Math.max(
      0,
      Math.min(100, Math.round((earnedInStage / span) * 100))
    );
    pointsToNextStage = Math.max(0, nextStage.minPoints - growthPoints);
  }

  const maxThreshold = BOTANICAL_STAGES[BOTANICAL_STAGES.length - 1].minPoints;
  const overallProgressPct = Math.max(
    0,
    Math.min(100, Math.round((growthPoints / Math.max(1, maxThreshold)) * 100))
  );

  // Real vitality: overdue FSRS memory rescue items > 5 OR recent emergency escape (48h)
  const rescueThresholdPct = Math.max(
    40,
    Math.min(95, Math.round(safeFiniteNumber(state.dailyContract?.memoryRescueThreshold, 70)))
  );
  const rescueThreshold = rescueThresholdPct / 100;

  let overdueRescueCount = 0;
  for (const node of nodes) {
    if (
      safeFiniteNumber(node?.fsrs?.reps) > 0 &&
      node.fsrs.state !== 'new' &&
      Boolean(node.fsrs.lastReviewedAt)
    ) {
      const r = calculateRetrievability(node.fsrs, now);
      if (Number.isFinite(r) && r < rescueThreshold) {
        overdueRescueCount += 1;
      }
    }
  }
  for (const card of flashcards) {
    if (
      safeFiniteNumber(card?.fsrs?.reps) > 0 &&
      card.fsrs.state !== 'new' &&
      Boolean(card.fsrs.lastReviewedAt)
    ) {
      const r = calculateRetrievability(card.fsrs, now);
      if (Number.isFinite(r) && r < rescueThreshold) {
        overdueRescueCount += 1;
      }
    }
  }

  const recentEscapeTimestamp = isTimestampWithinWindow(
    state.focus?.emergencyEscapeUnlockedAt,
    nowMs,
    RECENT_ESCAPE_WINDOW_MS
  );
  const recentBreakageLog = (state.breakageLogs || []).some((log) =>
    isTimestampWithinWindow(log?.timestamp, nowMs, RECENT_ESCAPE_WINDOW_MS)
  );
  const hasRecentEmergencyEscape = recentEscapeTimestamp || recentBreakageLog;

  const vitality: BotanicalVitality =
    overdueRescueCount > 5 || hasRecentEmergencyEscape
      ? 'needs_water'
      : 'hydrated';

  const vitalityLabel = vitality === 'hydrated' ? '生机充沛' : '亟待灌溉';
  const vitalityReason = hasRecentEmergencyEscape
    ? '近 48 小时存在紧急逃生破戒记录，完成 1 次随堂检验即可回润复壮。'
    : overdueRescueCount > 5
      ? `已有 ${overdueRescueCount} 项 FSRS 记忆单元跌破 ${rescueThresholdPct}% 警戒线，建议尽快灌溉复习。`
      : growthPoints === 0
        ? '基质湿润、光照就绪，完成今日第 1 次专注或背词即可破土萌发。'
        : '水分与记忆节律充沛，保持每日 FSRS 复盘即可稳步抽穗结实。';

  return {
    species,
    stageId: activeStage.id,
    stageIndex: activeStage.index,
    stageRoman: activeStage.roman,
    stageName: activeStage.label,
    latinPhase: activeStage.latinPhase,
    stageNote:
      species === 'rice' ? activeStage.riceNote : activeStage.arabidopsisNote,
    nextStageId: nextStage?.id ?? null,
    nextStageName: nextStage?.label ?? null,
    vitality,
    vitalityLabel,
    vitalityReason,
    growthPoints,
    pointsToNextStage,
    progressToNextPct: Number.isFinite(progressToNextPct) ? progressToNextPct : 0,
    overallProgressPct: Number.isFinite(overallProgressPct) ? overallProgressPct : 0,
    overdueRescueCount,
    hasRecentEmergencyEscape,
    totalFocusMinutes,
    streakDays,
    avgMastery,
    reviewedUnits,
  };
}

// ============================================================================
// Scientific Herbarium Line-Art SVG Plates
// Dual-theme native via --qh-* CSS custom properties (Light & Deep Forest Dark)
// ============================================================================

interface BotanicalSpecimenSvgProps {
  species: BotanicalSpecies;
  stageId: BotanicalStageId;
  vitality: BotanicalVitality;
  compact?: boolean;
}

const BotanicalSpecimenSvg: React.FC<BotanicalSpecimenSvgProps> = ({
  species,
  stageId,
  vitality,
  compact = false,
}) => {
  const isThirsty = vitality === 'needs_water';
  const primaryStroke = isThirsty ? 'var(--qh-warn)' : 'var(--qh-accent)';
  const deepStroke = isThirsty ? 'var(--qh-warn)' : 'var(--qh-accent-ink)';
  const leafFill = isThirsty ? 'var(--qh-warn-bg)' : 'var(--qh-accent-tint)';
  const subtleInk = 'var(--qh-ink-muted)';
  const frameStroke = 'var(--qh-border)';
  const soilStroke = 'var(--qh-border-strong)';
  const petalFill = 'var(--qh-surface)';

  const renderArabidopsis = () => {
    switch (stageId) {
      case 'seed':
        return (
          <g>
            {/* Emerging primary radicle & delicate root hairs */}
            <path
              d="M 110 171 C 110 183, 114 191, 108 202"
              fill="none"
              stroke={deepStroke}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <path
              d="M 111 183 L 118 186 M 112 190 L 104 194 M 111 195 L 116 198"
              fill="none"
              stroke={subtleInk}
              strokeWidth="0.95"
              strokeLinecap="round"
            />
            {/* Reticulate ovoid Arabidopsis seed coat */}
            <ellipse
              cx="110"
              cy="159"
              rx="15"
              ry="11"
              transform="rotate(-14 110 159)"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.8"
            />
            <path
              d="M 99 161 C 106 154, 116 153, 122 157"
              fill="none"
              stroke={deepStroke}
              strokeWidth="1.05"
              strokeDasharray="2 2.2"
            />
            <circle cx="105" cy="158" r="1.1" fill={deepStroke} />
            <circle cx="111" cy="155" r="1.1" fill={deepStroke} />
            <circle cx="116" cy="160" r="1.1" fill={deepStroke} />
            {/* Tiny emerging hypocotyl hook */}
            <path
              d="M 118 151 C 123 142, 115 134, 109 140"
              fill="none"
              stroke={primaryStroke}
              strokeWidth="1.85"
              strokeLinecap="round"
            />
            <circle cx="109" cy="140" r="2.2" fill={primaryStroke} />
          </g>
        );

      case 'cotyledon':
        return (
          <g>
            {/* Taproot & lateral rootlets */}
            <path
              d="M 110 176 C 110 189, 108 197, 111 207 M 110 185 C 101 189, 97 193, 92 197 M 110 190 C 118 194, 123 197, 128 202"
              fill="none"
              stroke={subtleInk}
              strokeWidth="1.15"
              strokeLinecap="round"
            />
            {/* Slender hypocotyl */}
            <path
              d="M 110 176 C 110 158, 110 144, 110 128"
              fill="none"
              stroke={deepStroke}
              strokeWidth="2"
              strokeLinecap="round"
            />
            {/* Left & Right obovate cotyledons */}
            <path
              d="M 110 131 C 98 128, 76 116, 68 126 C 63 134, 79 146, 107 135 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
            <path
              d="M 110 131 C 122 128, 144 116, 152 126 C 157 134, 141 146, 113 135 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
            {/* Midribs */}
            <path
              d="M 108 132 C 95 130, 84 128, 74 128 M 112 132 C 125 130, 136 128, 146 128"
              fill="none"
              stroke={deepStroke}
              strokeWidth="1.05"
              strokeLinecap="round"
            />
            {/* Shoot apical meristem primordia */}
            <path
              d="M 110 129 C 106 121, 106 115, 110 112 C 114 115, 114 121, 110 129 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.4"
            />
          </g>
        );

      case 'rosette':
        return (
          <g>
            {/* Fibrous taproot */}
            <path
              d="M 110 176 L 110 207 M 110 183 C 98 188, 91 193, 84 201 M 110 187 C 122 191, 130 197, 137 204 M 110 195 C 103 200, 99 204, 95 208"
              fill="none"
              stroke={subtleInk}
              strokeWidth="1.1"
              strokeLinecap="round"
            />
            {/* Back outer rosette leaves */}
            <path
              d="M 110 164 C 95 150, 72 132, 62 140 C 56 146, 70 162, 106 168 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.5"
            />
            <path
              d="M 110 164 C 125 150, 148 132, 158 140 C 164 146, 150 162, 114 168 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.5"
            />
            {/* Broad lateral spatulate rosette leaves */}
            <path
              d="M 108 168 C 85 162, 54 156, 48 166 C 44 174, 68 182, 106 172 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.75"
            />
            <path
              d="M 112 168 C 135 162, 166 156, 172 166 C 176 174, 152 182, 114 172 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.75"
            />
            {/* Ascending upper rosette leaves */}
            <path
              d="M 109 164 C 98 145, 88 118, 96 114 C 104 111, 112 134, 111 162 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.65"
            />
            <path
              d="M 111 164 C 122 145, 132 118, 124 114 C 116 111, 108 134, 109 162 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.65"
            />
            {/* Central young rosette blades */}
            <path
              d="M 110 164 C 105 148, 105 133, 110 127 C 115 133, 115 148, 110 164 Z"
              fill={petalFill}
              stroke={deepStroke}
              strokeWidth="1.45"
            />
            {/* Delicate midrib veins */}
            <path
              d="M 104 169 L 58 166 M 116 169 L 162 166 M 106 163 L 70 144 M 114 163 L 150 144 M 107 159 L 97 123 M 113 159 L 123 123"
              fill="none"
              stroke={deepStroke}
              strokeWidth="0.95"
              strokeLinecap="round"
            />
          </g>
        );

      case 'bolting':
        return (
          <g>
            {/* Root system */}
            <path
              d="M 110 176 L 110 207 M 110 183 C 97 188, 90 194, 83 202 M 110 186 C 123 190, 132 197, 139 204"
              fill="none"
              stroke={subtleInk}
              strokeWidth="1.1"
              strokeLinecap="round"
            />
            {/* Basal rosette */}
            <path
              d="M 108 171 C 84 164, 58 158, 53 167 C 50 174, 74 180, 107 174 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.55"
            />
            <path
              d="M 112 171 C 136 164, 162 158, 167 167 C 170 174, 146 180, 113 174 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.55"
            />
            <path
              d="M 109 169 C 93 156, 75 144, 70 151 C 66 157, 83 168, 108 172 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.4"
            />
            <path
              d="M 111 169 C 127 156, 145 144, 150 151 C 154 157, 137 168, 112 172 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.4"
            />
            {/* Elongating primary bolt stem */}
            <path
              d="M 110 173 C 109 144, 111 106, 110 64"
              fill="none"
              stroke={deepStroke}
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            {/* Cauline leaves clasping bolt nodes */}
            <path
              d="M 110 138 C 99 133, 88 124, 86 129 C 85 134, 96 141, 110 142 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.45"
            />
            <path
              d="M 110 112 C 121 107, 133 98, 134 103 C 135 108, 124 115, 110 116 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.45"
            />
            <path
              d="M 110 88 C 101 84, 93 78, 93 82 C 93 86, 101 91, 110 91 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.3"
            />
            {/* Terminal floral bud cluster (raceme primordium) */}
            <g stroke={primaryStroke} strokeWidth="1.35" fill={petalFill}>
              <ellipse cx="110" cy="56" rx="4.5" ry="6.5" />
              <ellipse cx="102" cy="63" rx="3.8" ry="5.5" transform="rotate(-24 102 63)" />
              <ellipse cx="118" cy="63" rx="3.8" ry="5.5" transform="rotate(24 118 63)" />
              <ellipse cx="105" cy="70" rx="3" ry="4.5" transform="rotate(-35 105 70)" />
              <ellipse cx="115" cy="70" rx="3" ry="4.5" transform="rotate(35 115 70)" />
            </g>
          </g>
        );

      case 'flowering':
        return (
          <g>
            {/* Root system */}
            <path
              d="M 110 176 L 110 207 M 110 183 C 96 188, 88 194, 82 203 M 110 186 C 124 191, 133 197, 139 205"
              fill="none"
              stroke={subtleInk}
              strokeWidth="1.1"
              strokeLinecap="round"
            />
            {/* Basal rosette */}
            <path
              d="M 108 171 C 83 165, 58 159, 54 167 C 51 174, 74 180, 107 174 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.45"
            />
            <path
              d="M 112 171 C 137 165, 162 159, 166 167 C 169 174, 146 180, 113 174 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.45"
            />
            <path
              d="M 109 169 C 94 157, 77 148, 73 154 C 69 160, 85 169, 108 172 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.35"
            />
            <path
              d="M 111 169 C 126 157, 143 148, 147 154 C 151 160, 135 169, 112 172 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.35"
            />
            {/* Main & lateral inflorescence stems */}
            <path
              d="M 110 173 L 110 54 M 110 130 C 97 118, 85 103, 76 84 M 110 116 C 123 105, 135 92, 145 76"
              fill="none"
              stroke={deepStroke}
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            {/* Cauline leaves at branch axils */}
            <path
              d="M 110 132 C 100 130, 91 124, 90 128 C 89 132, 99 137, 110 136 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.25"
            />
            <path
              d="M 110 118 C 120 116, 129 110, 130 114 C 131 118, 121 123, 110 122 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.25"
            />
            {/* Cruciform 4-petaled Brassicaceae blossoms */}
            {[
              { cx: 110, cy: 48, r: 7.5 },
              { cx: 95, cy: 62, r: 6.2 },
              { cx: 125, cy: 60, r: 6.2 },
              { cx: 74, cy: 80, r: 6.4 },
              { cx: 147, cy: 73, r: 6.4 },
            ].map((fl, idx) => (
              <g key={`at-fl-${idx}`} transform={`translate(${fl.cx} ${fl.cy})`}>
                <ellipse
                  cx="0"
                  cy={-fl.r * 0.72}
                  rx={fl.r * 0.42}
                  ry={fl.r * 0.68}
                  fill={petalFill}
                  stroke={primaryStroke}
                  strokeWidth="1.25"
                />
                <ellipse
                  cx="0"
                  cy={fl.r * 0.72}
                  rx={fl.r * 0.42}
                  ry={fl.r * 0.68}
                  fill={petalFill}
                  stroke={primaryStroke}
                  strokeWidth="1.25"
                />
                <ellipse
                  cx={-fl.r * 0.72}
                  cy="0"
                  rx={fl.r * 0.68}
                  ry={fl.r * 0.42}
                  fill={petalFill}
                  stroke={primaryStroke}
                  strokeWidth="1.25"
                />
                <ellipse
                  cx={fl.r * 0.72}
                  cy="0"
                  rx={fl.r * 0.68}
                  ry={fl.r * 0.42}
                  fill={petalFill}
                  stroke={primaryStroke}
                  strokeWidth="1.25"
                />
                <circle cx="0" cy="0" r={fl.r * 0.28} fill={primaryStroke} />
              </g>
            ))}
            {/* Pedicels */}
            <path
              d="M 110 68 L 99 64 M 110 66 L 121 62"
              fill="none"
              stroke={deepStroke}
              strokeWidth="1.15"
            />
          </g>
        );

      case 'silique':
      default:
        return (
          <g>
            {/* Mature root crown */}
            <path
              d="M 110 176 L 110 208 M 110 183 C 94 188, 86 195, 79 204 M 110 186 C 126 191, 135 197, 142 205"
              fill="none"
              stroke={subtleInk}
              strokeWidth="1.1"
              strokeLinecap="round"
            />
            {/* Mature rosette */}
            <path
              d="M 108 172 C 84 166, 60 161, 56 168 C 53 175, 76 180, 107 175 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.4"
            />
            <path
              d="M 112 172 C 136 166, 160 161, 164 168 C 167 175, 144 180, 113 175 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.4"
            />
            {/* Main & secondary fruiting inflorescence stems */}
            <path
              d="M 110 174 L 110 46 M 110 134 C 96 122, 84 106, 75 84 M 110 122 C 124 110, 136 96, 146 76"
              fill="none"
              stroke={deepStroke}
              strokeWidth="2"
              strokeLinecap="round"
            />
            {/* Ascending elongated cylindrical siliques (长角果) with replum seam & seed dots */}
            {[
              { x1: 110, y1: 118, x2: 86, y2: 91 },
              { x1: 110, y1: 106, x2: 135, y2: 79 },
              { x1: 110, y1: 92, x2: 87, y2: 66 },
              { x1: 110, y1: 80, x2: 132, y2: 56 },
              { x1: 110, y1: 68, x2: 94, y2: 49 },
              { x1: 86, y1: 106, x2: 65, y2: 85 },
              { x1: 134, y1: 98, x2: 155, y2: 76 },
            ].map((pod, idx) => {
              const mx = (pod.x1 + pod.x2) / 2;
              const my = (pod.y1 + pod.y2) / 2;
              const dx = pod.x2 - pod.x1;
              const dy = pod.y2 - pod.y1;
              const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
              const len = Math.hypot(dx, dy);
              return (
                <g key={`at-silique-${idx}`}>
                  {/* Fine pedicel */}
                  <line
                    x1={pod.x1}
                    y1={pod.y1}
                    x2={pod.x1 + dx * 0.22}
                    y2={pod.y1 + dy * 0.22}
                    stroke={deepStroke}
                    strokeWidth="1.1"
                  />
                  {/* Silique pod body */}
                  <g transform={`translate(${mx + dx * 0.08} ${my + dy * 0.08}) rotate(${angle})`}>
                    <rect
                      x={-len * 0.36}
                      y="-3.1"
                      width={len * 0.72}
                      height="6.2"
                      rx="3.1"
                      fill={leafFill}
                      stroke={primaryStroke}
                      strokeWidth="1.35"
                    />
                    {/* Replum center septum */}
                    <line
                      x1={-len * 0.28}
                      y1="0"
                      x2={len * 0.28}
                      y2="0"
                      stroke={deepStroke}
                      strokeWidth="0.7"
                    />
                    <circle cx={-len * 0.16} cy="-1" r="0.9" fill={deepStroke} />
                    <circle cx="0" cy="1" r="0.9" fill={deepStroke} />
                    <circle cx={len * 0.16} cy="-1" r="0.9" fill={deepStroke} />
                  </g>
                </g>
              );
            })}
            {/* Apex lingering cruciform blossom */}
            <g transform="translate(110 42)">
              <ellipse cx="0" cy="-4.5" rx="2.5" ry="4.2" fill={petalFill} stroke={primaryStroke} strokeWidth="1.2" />
              <ellipse cx="0" cy="4.5" rx="2.5" ry="4.2" fill={petalFill} stroke={primaryStroke} strokeWidth="1.2" />
              <ellipse cx="-4.5" cy="0" rx="4.2" ry="2.5" fill={petalFill} stroke={primaryStroke} strokeWidth="1.2" />
              <ellipse cx="4.5" cy="0" rx="4.2" ry="2.5" fill={petalFill} stroke={primaryStroke} strokeWidth="1.2" />
              <circle cx="0" cy="0" r="1.9" fill={primaryStroke} />
            </g>
          </g>
        );
    }
  };

  const renderRice = () => {
    switch (stageId) {
      case 'seed':
        return (
          <g>
            {/* Seminal roots descending */}
            <path
              d="M 103 173 C 101 185, 96 194, 92 204 M 110 174 C 110 187, 111 196, 109 207 M 117 173 C 120 185, 125 193, 129 201"
              fill="none"
              stroke={subtleInk}
              strokeWidth="1.15"
              strokeLinecap="round"
            />
            {/* Oryza sativa hulled caryopsis (grain) with lemma ridges & awn */}
            <path
              d="M 92 165 C 95 154, 122 151, 130 162 C 124 173, 98 175, 92 165 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.8"
            />
            <path
              d="M 96 164 C 107 159, 117 159, 126 162 M 98 168 C 108 165, 117 165, 124 165"
              fill="none"
              stroke={deepStroke}
              strokeWidth="0.95"
            />
            {/* Delicate rice awn */}
            <path
              d="M 130 162 C 138 158, 144 153, 150 146"
              fill="none"
              stroke={subtleInk}
              strokeWidth="1"
              strokeLinecap="round"
            />
            {/* Emerging vertical coleoptile shoot */}
            <path
              d="M 103 157 C 102 144, 104 132, 109 124 C 113 133, 112 146, 111 156"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
          </g>
        );

      case 'cotyledon':
        return (
          <g>
            {/* Fibrous root tuft */}
            <path
              d="M 110 176 L 110 207 M 107 177 C 98 186, 92 195, 87 204 M 113 177 C 122 186, 128 195, 134 204 M 104 178 C 94 183, 86 189, 80 194"
              fill="none"
              stroke={subtleInk}
              strokeWidth="1.1"
              strokeLinecap="round"
            />
            {/* Seedling culm sheath */}
            <path
              d="M 107 176 L 108 134 L 112 134 L 113 176 Z"
              fill={leafFill}
              stroke={deepStroke}
              strokeWidth="1.5"
            />
            {/* First & second linear parallel-veined seedling blades */}
            <path
              d="M 108 144 C 95 128, 78 117, 63 119 C 77 125, 92 136, 108 152 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.65"
            />
            <path
              d="M 112 138 C 126 118, 143 107, 158 110 C 144 117, 128 130, 112 148 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.65"
            />
            {/* Erect central emerging blade */}
            <path
              d="M 109 138 C 108 114, 109 94, 111 82 C 114 96, 114 116, 112 138 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.6"
            />
          </g>
        );

      case 'rosette':
        return (
          <g>
            {/* Dense fibrous rice roots */}
            <path
              d="M 110 176 L 110 208 M 104 177 C 92 186, 83 195, 76 205 M 116 177 C 128 186, 137 195, 144 205 M 98 178 C 85 184, 75 190, 68 197 M 122 178 C 135 184, 145 190, 152 197"
              fill="none"
              stroke={subtleInk}
              strokeWidth="1.05"
              strokeLinecap="round"
            />
            {/* Multi-tiller clump (分蘖叶丛) */}
            <path
              d="M 102 175 C 86 146, 65 126, 46 128 C 66 136, 84 154, 100 175 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.6"
            />
            <path
              d="M 118 175 C 134 146, 155 126, 174 128 C 154 136, 136 154, 120 175 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.6"
            />
            <path
              d="M 105 175 C 94 135, 80 103, 66 92 C 83 108, 96 138, 107 175 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.7"
            />
            <path
              d="M 115 175 C 126 135, 140 103, 154 92 C 137 108, 124 138, 113 175 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.7"
            />
            <path
              d="M 108 175 C 105 130, 104 94, 110 72 C 116 94, 115 130, 112 175 Z"
              fill={leafFill}
              stroke={deepStroke}
              strokeWidth="1.75"
            />
            {/* Parallel leaf midribs */}
            <path
              d="M 110 174 L 110 82 M 105 172 C 94 138, 82 112, 72 99 M 115 172 C 126 138, 138 112, 148 99"
              fill="none"
              stroke={deepStroke}
              strokeWidth="0.9"
            />
          </g>
        );

      case 'bolting':
        return (
          <g>
            {/* Fibrous root crown */}
            <path
              d="M 110 176 L 110 208 M 103 177 C 90 187, 81 196, 75 205 M 117 177 C 130 187, 139 196, 145 205"
              fill="none"
              stroke={subtleInk}
              strokeWidth="1.1"
              strokeLinecap="round"
            />
            {/* Segmented culm with botanical internode rings (拔节茎秆) */}
            <path
              d="M 107 176 L 108 72 L 112 72 L 113 176 Z"
              fill={leafFill}
              stroke={deepStroke}
              strokeWidth="1.6"
            />
            <line x1="106" y1="150" x2="114" y2="150" stroke={deepStroke} strokeWidth="2.1" />
            <line x1="106.5" y1="124" x2="113.5" y2="124" stroke={deepStroke} strokeWidth="2" />
            <line x1="107" y1="98" x2="113" y2="98" stroke={deepStroke} strokeWidth="1.8" />
            {/* Lower arching rice leaves */}
            <path
              d="M 107 148 C 86 132, 65 123, 49 128 C 66 134, 86 144, 107 154 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.55"
            />
            <path
              d="M 113 123 C 134 108, 155 100, 171 106 C 154 112, 134 121, 113 130 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.55"
            />
            {/* Erect Flag Leaf (剑叶) */}
            <path
              d="M 108 98 C 98 76, 91 55, 88 38 C 97 54, 104 74, 110 96 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.65"
            />
            {/* Swelling boot sheath with emerging young panicle tip (孕穗) */}
            <path
              d="M 110 96 C 117 82, 118 66, 111 54 C 104 66, 105 82, 110 96 Z"
              fill={petalFill}
              stroke={primaryStroke}
              strokeWidth="1.65"
            />
            <path
              d="M 111 54 L 111 40 M 111 47 L 106 42 M 111 46 L 116 41"
              fill="none"
              stroke={deepStroke}
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          </g>
        );

      case 'flowering':
        return (
          <g>
            {/* Root crown */}
            <path
              d="M 106 176 L 106 208 M 100 177 C 87 187, 79 196, 73 205 M 112 177 C 125 187, 134 196, 140 205"
              fill="none"
              stroke={subtleInk}
              strokeWidth="1.1"
              strokeLinecap="round"
            />
            {/* Culm & internodes */}
            <path
              d="M 106 176 C 106 138, 106 102, 109 68"
              fill="none"
              stroke={deepStroke}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <line x1="103" y1="146" x2="109" y2="146" stroke={deepStroke} strokeWidth="2.1" />
            <line x1="103.5" y1="116" x2="109.5" y2="116" stroke={deepStroke} strokeWidth="2" />
            {/* Leaves + erect flag leaf */}
            <path
              d="M 105 144 C 84 128, 63 121, 48 128 C 66 134, 85 142, 105 151 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.5"
            />
            <path
              d="M 107 115 C 128 100, 149 95, 165 103 C 148 108, 128 115, 107 122 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.5"
            />
            <path
              d="M 107 95 C 94 74, 84 55, 79 38 C 90 54, 100 73, 108 93 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.55"
            />
            {/* Exserted arching panicle (抽穗扬花) */}
            <path
              d="M 109 68 C 112 46, 127 36, 148 44"
              fill="none"
              stroke={deepStroke}
              strokeWidth="1.65"
              strokeLinecap="round"
            />
            {/* Spikelets & fine protruding anthers */}
            {[
              { x: 112, y: 58, rot: -35 },
              { x: 118, y: 50, rot: -20 },
              { x: 126, y: 44, rot: -5 },
              { x: 135, y: 42, rot: 12 },
              { x: 144, y: 43, rot: 25 },
              { x: 123, y: 55, rot: 18 },
              { x: 133, y: 52, rot: 28 },
              { x: 142, y: 52, rot: 36 },
            ].map((sp, idx) => (
              <g key={`os-fl-${idx}`} transform={`translate(${sp.x} ${sp.y}) rotate(${sp.rot})`}>
                <ellipse
                  cx="0"
                  cy="0"
                  rx="4.6"
                  ry="2.2"
                  fill={petalFill}
                  stroke={primaryStroke}
                  strokeWidth="1.2"
                />
                {/* Delicate exserted stamens */}
                <line x1="4.5" y1="-1" x2="7.5" y2="-3" stroke={deepStroke} strokeWidth="0.8" />
                <line x1="4.5" y1="1" x2="7.5" y2="2.8" stroke={deepStroke} strokeWidth="0.8" />
                <circle cx="7.8" cy="-3.2" r="0.85" fill={primaryStroke} />
                <circle cx="7.8" cy="3" r="0.85" fill={primaryStroke} />
              </g>
            ))}
          </g>
        );

      case 'silique':
      default:
        return (
          <g>
            {/* Root crown */}
            <path
              d="M 96 176 L 96 208 M 90 177 C 78 187, 70 196, 65 205 M 102 177 C 114 187, 123 196, 129 205"
              fill="none"
              stroke={subtleInk}
              strokeWidth="1.1"
              strokeLinecap="round"
            />
            {/* Mature graceful arching culm */}
            <path
              d="M 96 176 C 95 130, 96 86, 108 55 C 118 34, 144 38, 158 70 C 164 84, 166 99, 165 113"
              fill="none"
              stroke={deepStroke}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <line x1="92.5" y1="145" x2="99.5" y2="145" stroke={deepStroke} strokeWidth="2.1" />
            <line x1="93" y1="114" x2="100" y2="114" stroke={deepStroke} strokeWidth="2" />
            {/* Mature rice blades & erect flag leaf */}
            <path
              d="M 95 144 C 74 130, 54 125, 42 134 C 58 138, 76 145, 95 151 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.45"
            />
            <path
              d="M 97 113 C 114 102, 130 100, 142 108 C 128 111, 112 115, 97 120 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.4"
            />
            <path
              d="M 97 92 C 83 70, 73 51, 69 34 C 80 51, 90 71, 99 90 Z"
              fill={leafFill}
              stroke={primaryStroke}
              strokeWidth="1.5"
            />
            {/* Secondary panicle cascade branches */}
            <path
              d="M 122 44 C 132 58, 138 74, 138 92 M 138 46 C 147 62, 152 82, 151 104 M 151 58 C 158 76, 160 96, 158 116"
              fill="none"
              stroke={deepStroke}
              strokeWidth="1.1"
              strokeLinecap="round"
            />
            {/* Plump ripened harvest rice grains (金穗沉实) */}
            {[
              { x: 118, y: 45, rot: 25 },
              { x: 127, y: 43, rot: 42 },
              { x: 136, y: 47, rot: 56 },
              { x: 145, y: 55, rot: 66 },
              { x: 153, y: 66, rot: 74 },
              { x: 159, y: 78, rot: 80 },
              { x: 163, y: 92, rot: 85 },
              { x: 165, y: 106, rot: 88 },
              { x: 132, y: 63, rot: 72 },
              { x: 137, y: 77, rot: 82 },
              { x: 139, y: 91, rot: 88 },
              { x: 146, y: 72, rot: 76 },
              { x: 150, y: 86, rot: 84 },
              { x: 152, y: 101, rot: 88 },
              { x: 157, y: 115, rot: 90 },
            ].map((grain, idx) => (
              <g
                key={`os-grain-${idx}`}
                transform={`translate(${grain.x} ${grain.y}) rotate(${grain.rot})`}
              >
                <ellipse
                  cx="0"
                  cy="0"
                  rx="5.2"
                  ry="2.6"
                  fill={leafFill}
                  stroke={primaryStroke}
                  strokeWidth="1.35"
                />
                <line
                  x1="-3.2"
                  y1="0"
                  x2="3.2"
                  y2="0"
                  stroke={deepStroke}
                  strokeWidth="0.7"
                />
              </g>
            ))}
          </g>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 220 220"
      className={compact ? 'w-10 h-10 shrink-0' : 'w-full h-full max-w-[208px] max-h-[208px]'}
      role="img"
      aria-label={`${BOTANICAL_SPECIES_META[species].name} ${
        BOTANICAL_STAGES.find((s) => s.id === stageId)?.label ?? ''
      } 植物标本插画`}
    >
      {/* Subtle Herbarium Plate Framing (full plate only) */}
      {!compact && (
        <g aria-hidden="true">
          <rect
            x="8"
            y="8"
            width="204"
            height="204"
            rx="10"
            fill="none"
            stroke={frameStroke}
            strokeWidth="1"
          />
          <rect
            x="13"
            y="13"
            width="194"
            height="194"
            rx="7"
            fill="none"
            stroke={frameStroke}
            strokeWidth="0.65"
            strokeDasharray="2 3"
          />
          {/* Corner registration marks */}
          <path
            d="M 18 24 L 18 18 L 24 18 M 196 18 L 202 18 L 202 24 M 18 196 L 18 202 L 24 202 M 196 202 L 202 202 L 202 196"
            fill="none"
            stroke={soilStroke}
            strokeWidth="1"
          />
          {/* Scientific millimeter scale bar (bottom-left) */}
          <g transform="translate(22 194)">
            <line x1="0" y1="0" x2="28" y2="0" stroke={subtleInk} strokeWidth="1" />
            <line x1="0" y1="-2.5" x2="0" y2="2.5" stroke={subtleInk} strokeWidth="1" />
            <line x1="14" y1="-1.8" x2="14" y2="1.8" stroke={subtleInk} strokeWidth="0.8" />
            <line x1="28" y1="-2.5" x2="28" y2="2.5" stroke={subtleInk} strokeWidth="1" />
            <text
              x="33"
              y="3"
              fill={subtleInk}
              fontSize="7.5"
              fontFamily="JetBrains Mono, ui-monospace, monospace"
            >
              {BOTANICAL_SPECIES_META[species].scaleLabel}
            </text>
          </g>
          {/* Vitality subtle dewdrop glyph (top-right) */}
          <g transform="translate(186 24)">
            <path
              d="M 0 -5 C 3.4 0, 5.2 2.4, 5.2 4.8 C 5.2 7.6, 2.9 9.8, 0 9.8 C -2.9 9.8, -5.2 7.6, -5.2 4.8 C -5.2 2.4, -3.4 0, 0 -5 Z"
              fill={isThirsty ? 'none' : leafFill}
              stroke={primaryStroke}
              strokeWidth="1.2"
              strokeDasharray={isThirsty ? '2 1.8' : undefined}
            />
          </g>
        </g>
      )}

      {/* Botanical Ground Horizon Line */}
      <line
        x1={compact ? '28' : '26'}
        y1="176"
        x2={compact ? '192' : '194'}
        y2="176"
        stroke={soilStroke}
        strokeWidth={compact ? '1.6' : '1.15'}
        strokeDasharray={compact ? undefined : '4 3'}
      />

      {/* Species Specimen Line Art */}
      {species === 'rice' ? renderRice() : renderArabidopsis()}
    </svg>
  );
};

// ============================================================================
// BotanicalGreenhouseCard — Full Dashboard Showcase & Compact Focus Studio Badge
// ============================================================================

export interface BotanicalGreenhouseCardProps {
  compact?: boolean;
  onActionMemoryRescue?: () => void;
}

export const BotanicalGreenhouseCard: React.FC<BotanicalGreenhouseCardProps> = ({
  compact = false,
  onActionMemoryRescue,
}) => {
  const {
    state,
    setBotanicalSpecies,
    startMemoryRescueDrill,
    render3dEnabled,
    setRender3dEnabled,
    greenhouseViewMode,
    setGreenhouseViewMode,
  } = useStudyStore();
  const [previewStageId, setPreviewStageId] = useState<BotanicalStageId | null>(null);

  const show3dTerrarium = greenhouseViewMode === '3d' && render3dEnabled;

  const growth = useMemo(() => computeBotanicalGrowth(state), [state]);
  const speciesMeta = BOTANICAL_SPECIES_META[growth.species];

  const displayedStageSpec = useMemo(() => {
    const targetId = previewStageId ?? growth.stageId;
    return (
      BOTANICAL_STAGES.find((s) => s.id === targetId) ?? BOTANICAL_STAGES[0]
    );
  }, [previewStageId, growth.stageId]);

  const isPreviewing =
    previewStageId !== null && previewStageId !== growth.stageId;

  const displayedNote =
    growth.species === 'rice'
      ? displayedStageSpec.riceNote
      : displayedStageSpec.arabidopsisNote;

  const focusHoursLabel = (growth.totalFocusMinutes / 60).toFixed(1);

  const handleRescue = () => {
    if (onActionMemoryRescue) {
      onActionMemoryRescue();
    } else {
      startMemoryRescueDrill();
    }
  };

  if (compact) {
    return (
      <div
        data-testid="botanical-greenhouse-compact"
        className="inline-flex items-center gap-2.5 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 shadow-[var(--qh-shadow-card)]"
        title={`${speciesMeta.name} (${speciesMeta.latinName}) · ${growth.stageName} · ${growth.vitalityLabel}`}
      >
        <div className="rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-0.5 flex items-center justify-center">
          <BotanicalSpecimenSvg
            species={growth.species}
            stageId={growth.stageId}
            vitality={growth.vitality}
            compact
          />
        </div>

        <div className="min-w-0 leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="text-[12px] font-semibold text-[var(--qh-ink)] whitespace-nowrap">
              {speciesMeta.name}
            </span>
            <span className="font-mono-num text-[10.5px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] border border-[var(--qh-accent-border)] whitespace-nowrap">
              {growth.stageName}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2 text-[10.5px] text-[var(--qh-ink-secondary)]">
            {growth.vitality === 'needs_water' && growth.overdueRescueCount > 0 ? (
              <button
                type="button"
                onClick={handleRescue}
                title="点击立即进入 FSRS 记忆灌溉抢救"
                className="inline-flex items-center gap-1 whitespace-nowrap text-[var(--qh-warn)] font-semibold hover:underline qh-focus-ring rounded"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--qh-warn)]" />
                <span>{growth.vitalityLabel}</span>
                <span className="font-mono-num">· {growth.overdueRescueCount} 项</span>
              </button>
            ) : (
              <span
                className={`inline-flex items-center gap-1 whitespace-nowrap ${
                  growth.vitality === 'needs_water'
                    ? 'text-[var(--qh-warn)] font-semibold'
                    : ''
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    growth.vitality === 'hydrated'
                      ? 'bg-[var(--qh-accent)]'
                      : 'bg-[var(--qh-warn)]'
                  }`}
                />
                <span>{growth.vitalityLabel}</span>
              </span>
            )}
            <span className="font-mono-num text-[var(--qh-ink-muted)]">
              {growth.nextStageName
                ? `至${growth.nextStageName} ${growth.progressToNextPct}%`
                : '终阶满穗 100%'}
            </span>
          </div>
        </div>

        <div className="ml-0.5 flex items-center gap-1">
          <button
            type="button"
            data-testid="greenhouse-compact-mode-toggle"
            onClick={() => {
              if (!render3dEnabled) {
                setRender3dEnabled(true);
                setGreenhouseViewMode('3d');
              } else {
                setGreenhouseViewMode(greenhouseViewMode === '3d' ? '2d' : '3d');
              }
            }}
            title={
              !render3dEnabled
                ? '当前全局 2D 省电模式，点击恢复作战台 3D 生态缸（沉浸自习室保持 0 GPU 占用）'
                : greenhouseViewMode === '3d'
                  ? '作战台生态缸：3D 模式（点击切换 2D 省电；自习室内始终零 GPU）'
                  : '作战台生态缸：2D 省电模式（点击预设 3D 生态缸）'
            }
            aria-label="切换温室 2D 省电或 3D 生态缸偏好"
            className={`inline-flex items-center gap-1 rounded-[7px] border px-2 py-1 text-[10.5px] font-mono-num font-semibold whitespace-nowrap transition qh-focus-ring ${
              show3dTerrarium
                ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-border-strong)] hover:text-[var(--qh-ink)]'
            }`}
          >
            {show3dTerrarium ? (
              <Cube size={11} weight="duotone" className="text-[var(--qh-accent)]" />
            ) : (
              <BatteryCharging size={11} weight="duotone" />
            )}
            <span>{show3dTerrarium ? '3D' : '2D'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setBotanicalSpecies(
                growth.species === 'arabidopsis' ? 'rice' : 'arabidopsis'
              )
            }
            title="切换拟南芥 / 青禾水稻标本"
            aria-label="切换温室培养物种"
            className="inline-flex items-center justify-center rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-accent-ink)] px-2 py-1 text-[10.5px] font-medium text-[var(--qh-ink-secondary)] whitespace-nowrap transition qh-focus-ring"
          >
            {growth.species === 'arabidopsis' ? '切水稻' : '切拟南芥'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <section
      data-testid="botanical-greenhouse-card"
      aria-label="青禾植物精准生长温室"
      className="qh-card p-5 space-y-4"
    >
      {/* Top Header: Title, Vitality Status & Species Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-[10px] bg-[var(--qh-accent-tint)] border border-[var(--qh-accent-border)] text-[var(--qh-accent)] flex items-center justify-center shrink-0">
            <Plant size={18} weight="duotone" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15.5px] font-semibold tracking-tight text-[var(--qh-ink)]">
                青禾植物温室
              </h2>
              <span className="text-[11.5px] italic text-[var(--qh-ink-muted)] truncate">
                {speciesMeta.latinName}
              </span>
            </div>
            <p className="text-[11.5px] text-[var(--qh-ink-secondary)]">
              {speciesMeta.family} · 真实专注时长、FSRS 复盘与连续节律驱动 6 阶发育
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          {/* Vitality Status Pill */}
          <span
            data-testid="greenhouse-vitality-badge"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-semibold border whitespace-nowrap ${
              growth.vitality === 'hydrated'
                ? 'bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] border-[var(--qh-accent-border)]'
                : 'bg-[var(--qh-warn-bg)] text-[var(--qh-warn)] border-[var(--qh-warning-border)]'
            }`}
          >
            {growth.vitality === 'hydrated' ? (
              <Drop size={13} weight="fill" className="text-[var(--qh-accent)]" />
            ) : (
              <Warning size={13} weight="duotone" className="text-[var(--qh-warn)]" />
            )}
            <span>{growth.vitalityLabel}</span>
            {growth.overdueRescueCount > 0 && (
              <span className="font-mono-num text-[10.5px] opacity-90">
                · {growth.overdueRescueCount} 项待救
              </span>
            )}
          </span>

          {/* 2D Power-Saving vs 3D Terrarium Segmented Toggle */}
          <div
            role="radiogroup"
            aria-label="选择温室呈现模式"
            className="inline-flex items-center gap-1 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-1"
          >
            <button
              type="button"
              role="radio"
              aria-checked={greenhouseViewMode === '2d'}
              data-testid="greenhouse-mode-2d"
              onClick={() => setGreenhouseViewMode('2d')}
              className={`inline-flex items-center gap-1 rounded-[7px] px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap transition qh-focus-ring ${
                greenhouseViewMode === '2d'
                  ? 'bg-[var(--qh-surface)] text-[var(--qh-accent-ink)] shadow-[0_1px_2px_rgba(20,36,30,0.08)]'
                  : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
              }`}
            >
              <BatteryCharging
                size={12}
                weight={greenhouseViewMode === '2d' ? 'fill' : 'regular'}
                className={greenhouseViewMode === '2d' ? 'text-[var(--qh-accent)]' : ''}
              />
              <span>2D 省电</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={greenhouseViewMode === '3d'}
              data-testid="greenhouse-mode-3d"
              onClick={() => setGreenhouseViewMode('3d')}
              className={`inline-flex items-center gap-1 rounded-[7px] px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap transition qh-focus-ring ${
                greenhouseViewMode === '3d'
                  ? 'bg-[var(--qh-surface)] text-[var(--qh-accent-ink)] shadow-[0_1px_2px_rgba(20,36,30,0.08)]'
                  : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
              }`}
            >
              <Cube
                size={12}
                weight={greenhouseViewMode === '3d' ? 'duotone' : 'regular'}
                className={greenhouseViewMode === '3d' ? 'text-[var(--qh-accent)]' : ''}
              />
              <span>3D 生态缸</span>
            </button>
          </div>

          {/* Species Switcher: Arabidopsis vs Rice */}
          <div
            role="radiogroup"
            aria-label="选择温室培养植物物种"
            className="inline-flex items-center gap-1 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-1"
          >
            {(['arabidopsis', 'rice'] as const).map((sp) => {
              const active = growth.species === sp;
              return (
                <button
                  key={sp}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-testid={`greenhouse-species-${sp}`}
                  onClick={() => setBotanicalSpecies(sp)}
                  className={`inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap transition qh-focus-ring ${
                    active
                      ? 'bg-[var(--qh-surface)] text-[var(--qh-accent-ink)] shadow-[0_1px_2px_rgba(20,36,30,0.08)]'
                      : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                  }`}
                >
                  <Leaf
                    size={12}
                    weight={active ? 'fill' : 'regular'}
                    className={active ? 'text-[var(--qh-accent)]' : ''}
                  />
                  <span>{BOTANICAL_SPECIES_META[sp].name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Botanical Plate + Growth Telemetry & 6-Stage Developmental Roadmap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Herbarium Plate Specimen Frame */}
        <div className="lg:col-span-4 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-3.5 flex flex-col items-center justify-between gap-2">
          <div className="w-full flex items-center justify-between text-[10.5px] font-mono-num text-[var(--qh-ink-muted)]">
            <span>{speciesMeta.specimenCode}</span>
            <span>STAGE {displayedStageSpec.roman} / VI</span>
          </div>

          <div className="w-full flex items-center justify-center py-1">
            {show3dTerrarium ? (
              <Suspense
                fallback={
                  <div className="w-full h-[220px] rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] flex flex-col items-center justify-center gap-2 text-[11.5px] text-[var(--qh-ink-secondary)]">
                    <Cube
                      size={20}
                      weight="duotone"
                      className="text-[var(--qh-accent)] animate-pulse"
                    />
                    <span>正在加载 3D 生态缸模型…</span>
                  </div>
                }
              >
                <Terrarium3dView
                  stageId={displayedStageSpec.id}
                  species={growth.species}
                  vitality={growth.vitality}
                  heightClass="h-[220px]"
                  fallback2d={
                    <BotanicalSpecimenSvg
                      species={growth.species}
                      stageId={displayedStageSpec.id}
                      vitality={growth.vitality}
                    />
                  }
                />
              </Suspense>
            ) : (
              <BotanicalSpecimenSvg
                species={growth.species}
                stageId={displayedStageSpec.id}
                vitality={growth.vitality}
              />
            )}
          </div>

          {!render3dEnabled && (
            <button
              type="button"
              data-testid="greenhouse-restore-3d-notice"
              onClick={() => {
                setRender3dEnabled(true);
                setGreenhouseViewMode('3d');
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-accent-ink)] transition qh-focus-ring"
            >
              <BatteryCharging
                size={13}
                weight="duotone"
                className="text-[var(--qh-accent)] shrink-0"
              />
              <span>当前处于 2D 省电模式 · 点击恢复 3D 生态缸</span>
            </button>
          )}

          <div className="w-full flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--qh-border)] text-[11px]">
            <span className="italic text-[var(--qh-ink-secondary)] truncate">
              {displayedStageSpec.latinPhase}
            </span>
            {isPreviewing ? (
              <button
                type="button"
                onClick={() => setPreviewStageId(null)}
                className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--qh-accent-ink)] hover:underline whitespace-nowrap shrink-0"
              >
                <ArrowCounterClockwise size={11} weight="bold" />
                <span>返回实况</span>
              </button>
            ) : (
              <span className="font-mono-num font-semibold text-[var(--qh-accent-ink)] whitespace-nowrap shrink-0">
                总发育 {growth.overallProgressPct}%
              </span>
            )}
          </div>
        </div>

        {/* Right: Stage Progress, Real Telemetry & 6-Phase Roadmap */}
        <div className="lg:col-span-8 flex flex-col justify-between gap-3.5">
          {/* Active Stage Banner + Progress Bar */}
          <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-4 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] border border-[var(--qh-accent-border)]">
                  阶段 {displayedStageSpec.roman}
                </span>
                <h3
                  data-testid="greenhouse-stage-name"
                  className="text-[16px] font-semibold text-[var(--qh-ink)]"
                >
                  {displayedStageSpec.label}
                </h3>
                {isPreviewing && (
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--qh-surface-subtle)] border border-[var(--qh-border)] text-[var(--qh-ink-secondary)]">
                    图谱预览（当前实况：{growth.stageName}）
                  </span>
                )}
              </div>

              <span className="font-mono-num text-[12px] font-semibold text-[var(--qh-accent-ink)]">
                {growth.nextStageName
                  ? `距「${growth.nextStageName}」${growth.progressToNextPct}%`
                  : '终阶达成 · 100%'}
              </span>
            </div>

            <p className="text-[12.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
              {displayedNote}
            </p>

            {/* Next-Stage Progress Bar */}
            <div className="space-y-1.5">
              <div
                className="h-2 w-full rounded-full bg-[var(--qh-surface-subtle)] border border-[var(--qh-border)] overflow-hidden"
                role="progressbar"
                aria-valuenow={growth.progressToNextPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="当前生长阶段进度"
              >
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    growth.vitality === 'needs_water'
                      ? 'bg-[var(--qh-warn)]'
                      : 'bg-[var(--qh-accent)]'
                  }`}
                  style={{ width: `${growth.progressToNextPct}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--qh-ink-muted)] font-mono-num">
                <span>
                  当前生长值 <strong className="text-[var(--qh-ink)]">{growth.growthPoints}</strong>
                </span>
                <span>
                  {growth.nextStageName
                    ? `还需 ${growth.pointsToNextStage} 生长值步入 ${growth.nextStageName}`
                    : '已抵达结荚上岸阶段，维持每日 FSRS 稳态复习'}
                </span>
              </div>
            </div>
          </div>

          {/* 4 Live Growth Metric Pills */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-3 py-2">
              <div className="text-[11px] text-[var(--qh-ink-muted)]">累计专注</div>
              <div className="mt-0.5 font-mono-num text-[14.5px] font-semibold text-[var(--qh-ink)]">
                {focusHoursLabel}h
              </div>
            </div>
            <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-3 py-2">
              <div className="text-[11px] text-[var(--qh-ink-muted)]">连续打卡</div>
              <div className="mt-0.5 font-mono-num text-[14.5px] font-semibold text-[var(--qh-ink)]">
                {growth.streakDays} 天
              </div>
            </div>
            <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-3 py-2">
              <div className="text-[11px] text-[var(--qh-ink-muted)]">平均掌握度</div>
              <div className="mt-0.5 font-mono-num text-[14.5px] font-semibold text-[var(--qh-accent-ink)]">
                {growth.avgMastery}%
              </div>
            </div>
            <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-3 py-2">
              <div className="text-[11px] text-[var(--qh-ink-muted)]">已复盘单元</div>
              <div className="mt-0.5 font-mono-num text-[14.5px] font-semibold text-[var(--qh-ink)]">
                {growth.reviewedUnits} 项
              </div>
            </div>
          </div>

          {/* 6-Stage Developmental Roadmap (Clickable to inspect herbarium plates) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-[var(--qh-ink-muted)]">
              <span>
                6 阶植物发育路线（点击任意阶段可预览
                {show3dTerrarium ? ' 3D 生态缸形态' : '标本线稿'}）
              </span>
              <span className="font-mono-num">
                {growth.stageIndex + 1} / {BOTANICAL_STAGES.length}
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {BOTANICAL_STAGES.map((st) => {
                const reached = st.index <= growth.stageIndex;
                const isCurrent = st.index === growth.stageIndex;
                const isSelectedPreview = displayedStageSpec.id === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() =>
                      setPreviewStageId(st.id === growth.stageId ? null : st.id)
                    }
                    className={`rounded-[9px] border px-2 py-1.5 text-left transition qh-focus-ring ${
                      isSelectedPreview
                        ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)]'
                        : reached
                          ? 'border-[var(--qh-accent-border)] bg-[var(--qh-surface-elevated)] hover:border-[var(--qh-accent)]'
                          : 'border-[var(--qh-border)] bg-[var(--qh-canvas)] hover:border-[var(--qh-border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`font-mono-num text-[10px] font-semibold ${
                          reached
                            ? 'text-[var(--qh-accent-ink)]'
                            : 'text-[var(--qh-ink-muted)]'
                        }`}
                      >
                        {st.roman}
                      </span>
                      {isCurrent ? (
                        <Sparkle
                          size={10}
                          weight="fill"
                          className="text-[var(--qh-accent)]"
                        />
                      ) : reached ? (
                        <Check
                          size={10}
                          weight="bold"
                          className="text-[var(--qh-accent)]"
                        />
                      ) : null}
                    </div>
                    <div
                      className={`mt-0.5 text-[11.5px] font-semibold truncate ${
                        reached
                          ? 'text-[var(--qh-ink)]'
                          : 'text-[var(--qh-ink-muted)]'
                      }`}
                    >
                      {st.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Vitality Guidance Footer */}
          <div
            className={`rounded-[10px] border px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[12px] ${
              growth.vitality === 'needs_water'
                ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                : 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
            }`}
          >
            <span className="leading-snug">{growth.vitalityReason}</span>
            {growth.vitality === 'needs_water' && growth.overdueRescueCount > 0 && (
              <button
                type="button"
                onClick={handleRescue}
                className="inline-flex items-center gap-1 rounded-[8px] bg-[#B4690E] hover:bg-[#9A5507] px-2.5 py-1 text-[11.5px] font-semibold text-white whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
              >
                <Drop size={12} weight="fill" />
                <span>立即灌溉抢救</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
