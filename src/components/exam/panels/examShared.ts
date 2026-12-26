import type React from 'react';
import type {
  AiRuntimeAttribution,
  LanSnapTargetKind,
  MistakeErrorTag,
  Question,
  QuestionPassage,
  QuestionType,
  QuizMode,
} from '../../../types';

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single: '单选题',
  multi: '多选题',
  short_answer: '简答 / 计算推导',
  feynman: '费曼 / 翻译写作',
};

export const QUIZ_MODE_LABELS: Record<QuizMode, string> = {
  after_class: '随堂练习',
  weekly: '闭环周测',
  monthly: '月考模拟',
  lock_penalty: '锁屏解锁考',
  mistake_drill: '错题专练',
};

export const KAOYAN_MISTAKE_TAG_FILTERS: Array<{
  id: 'all' | MistakeErrorTag;
  label: string;
}> = [
  { id: 'all', label: '全部' },
  { id: '计算失误', label: '计算失误' },
  { id: '思路卡壳', label: '思路卡壳' },
  { id: '公式忘背', label: '公式忘背' },
  { id: '审题漏条件', label: '审题漏条件' },
  { id: '长难句拆解', label: '长难句拆解' },
  { id: '词汇辨析', label: '词汇辨析' },
];

export const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export interface ExamDraftImage {
  dataUrl: string;
  fileName: string;
  source?: 'upload' | 'paste' | 'scratchpad' | 'lan_snap';
}

export interface ReadingPassageGroup {
  title: string;
  source: string;
  passage: QuestionPassage;
  questions: Question[];
  primaryNodeId: string;
}

export interface IncomingLanSnapPhoto {
  seq: number;
  kind: LanSnapTargetKind;
  questionId?: string;
  imageDataUrl: string;
  fileName: string;
}

export interface ExamChartPalette {
  isDark: boolean;
  chartGridStroke: string;
  chartInkFill: string;
  chartMutedFill: string;
  chartAccent: string;
  chartWarn: string;
  chartTooltipStyle: React.CSSProperties;
}

export function getExamChartPalette(theme: 'light' | 'dark'): ExamChartPalette {
  const isDark = theme === 'dark';
  const chartGridStroke = isDark ? '#273C33' : '#DCE5DF';
  const chartInkFill = isDark ? '#EBF3EF' : '#14241E';
  const chartMutedFill = isDark ? '#A6BDB2' : '#7C8F87';
  const chartAccent = isDark ? '#2EA87B' : '#1B7F5C';
  const chartWarn = isDark ? '#E2A13B' : '#B4690E';
  const chartTooltipStyle: React.CSSProperties = {
    borderRadius: '10px',
    border: `1px solid ${chartGridStroke}`,
    backgroundColor: isDark ? '#14201B' : '#FFFFFF',
    color: chartInkFill,
    fontSize: '12px',
  };
  return {
    isDark,
    chartGridStroke,
    chartInkFill,
    chartMutedFill,
    chartAccent,
    chartWarn,
    chartTooltipStyle,
  };
}

export function formatExamAttributionLatency(latencyMs?: number): string {
  if (typeof latencyMs !== 'number' || !Number.isFinite(latencyMs) || latencyMs <= 0) {
    return '';
  }
  return latencyMs >= 1000
    ? ` · ${(latencyMs / 1000).toFixed(1)}s`
    : ` · ${Math.round(latencyMs)}ms`;
}

export function getExamAttributionTitle(attr: AiRuntimeAttribution): string {
  if (attr.engine === 'gemini_api') return `真实 Gemini (${attr.model})`;
  if (attr.engine === 'gemini_cli') return `真实 Gemini CLI (${attr.model})`;
  if (attr.engine === 'openai_compatible') return `真实 OpenAI (${attr.model})`;
  return '内置离线引擎';
}

export function extractOptionLetter(optionText: string, index: number): string {
  const match = optionText.trim().match(/^([A-F])[.、\s]/i);
  if (match) return match[1].toUpperCase();
  return String.fromCharCode(65 + index);
}

export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

export function stripOptionPrefix(optionText: string): string {
  return optionText.trim().replace(/^[A-F][.、:\s]+/i, '').trim();
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatAnswerDisplay(ans: string | string[] | undefined): string {
  if (!ans) return '未作答';
  if (Array.isArray(ans)) {
    return ans.length > 0 ? ans.join('、') : '未作答';
  }
  return ans.trim() || '未作答';
}

export function extractSentenceContainingWord(
  paragraph: string,
  word: string
): string {
  const sentences = paragraph
    .split(/(?<=[.!?。！？])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const lower = word.toLowerCase();
  const matched = sentences.find((s) => s.toLowerCase().includes(lower));
  return matched || paragraph.slice(0, 260);
}
