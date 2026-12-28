import React from 'react';
import {
  ArrowRight,
  BellRinging,
  Brain,
  Broadcast,
  CaretRight,
  CheckCircle,
  MoonStars,
  Sun,
  Warning,
} from '@phosphor-icons/react';
import type {
  DailyContractConfig,
  MemoryRescueSummary,
  WebhookConfig,
} from '../../../types';
import { MathText } from '../../common/MathText';
import type { DashboardNavigateFn } from './types';

export interface StudyContractAndRescuePanelProps {
  dailyContract: DailyContractConfig;
  morningContractDone: boolean;
  eveningContractDone: boolean;
  vocabReviewedToday: number;
  webhookConfig: WebhookConfig;
  memoryRescueItems: MemoryRescueSummary;
  hasReviewedMemoryUnits: boolean;
  onJumpToWebhookSettings: () => void;
  onNavigate: DashboardNavigateFn;
  onStartMemoryRescueDrill: () => void;
}

export const StudyContractAndRescuePanel: React.FC<
  StudyContractAndRescuePanelProps
> = ({
  dailyContract,
  morningContractDone,
  eveningContractDone,
  vocabReviewedToday,
  webhookConfig,
  memoryRescueItems,
  hasReviewedMemoryUnits,
  onJumpToWebhookSettings,
  onNavigate,
  onStartMemoryRescueDrill,
}) => {
  const morningVocabTarget = Math.max(1, dailyContract.morningVocabTarget || 15);
  const morningContractPct = Math.min(
    100,
    Math.round((vocabReviewedToday / morningVocabTarget) * 100)
  );
  const eveningQuizTime = dailyContract.eveningQuizTime || '21:00';
  const contractsDoneCount =
    (morningContractDone ? 1 : 0) + (eveningContractDone ? 1 : 0);
  const guardianName = webhookConfig.guardianName.trim() || '哥哥';
  const webhookHasUrl = webhookConfig.webhookUrl.trim().length > 0;
  const webhookArmed = webhookConfig.enabled && webhookHasUrl;
  const topRescueNodeTitle = memoryRescueItems.nodes[0]?.title;

  return (
    <section
      className="qh-card p-4 sm:p-5 space-y-3.5"
      aria-label="今日学习契约与遗忘抢救"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <BellRinging
            size={18}
            weight="duotone"
            className="text-[#1B7F5C] shrink-0"
          />
          <h2 className="text-[15px] font-semibold text-[#14241E]">
            今日学习契约 &amp; 遗忘抢救
          </h2>
          <span
            className={`font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
              contractsDoneCount === 2
                ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                : 'bg-[#EFF4F0] text-[#52665E] border-[#DCE5DF]'
            }`}
          >
            {contractsDoneCount === 2
              ? '2/2 契约全部履约'
              : `${contractsDoneCount}/2 契约已达成`}
          </span>
        </div>

        {/* Subtle Remote Guardian Webhook Armed Status Chip */}
        <button
          type="button"
          onClick={onJumpToWebhookSettings}
          title="点击前往设置页配置哥哥远程督学 Webhook"
          className={`inline-flex items-center gap-1.5 text-[11.5px] font-medium px-2.5 py-1 rounded-full border whitespace-nowrap transition active:scale-[0.98] qh-focus-ring ${
            webhookArmed
              ? 'bg-[#E7F4EE] hover:bg-[#D9EFE4] text-[#15694B] border-[#B9DEC9]'
              : webhookConfig.enabled
                ? 'bg-[#FEF6E7] hover:bg-[#FDECC8] text-[#9A5507] border-[#F2D6A2]'
                : 'bg-[#F7F9F7] hover:bg-[#EFF4F0] text-[#52665E] border-[#DCE5DF]'
          }`}
        >
          <Broadcast
            size={13}
            weight="duotone"
            className={
              webhookArmed
                ? 'text-[#1B7F5C]'
                : webhookConfig.enabled
                  ? 'text-[#B4690E]'
                  : 'text-[#7C8F87]'
            }
          />
          {webhookArmed && (
            <span className="w-1.5 h-1.5 rounded-full bg-[#1B7F5C] qh-pulse-dot" />
          )}
          <span>
            {guardianName}远程督学：
            {webhookArmed
              ? '已布防'
              : webhookConfig.enabled
                ? '待填链接'
                : '默认关闭'}
          </span>
          <CaretRight size={12} />
        </button>
      </div>

      {/* Two Live Checkable Contract Rows */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Row 1: Morning Vocab Contract */}
        <div
          className={`rounded-[12px] border p-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 transition ${
            morningContractDone
              ? 'border-[#B9DEC9] bg-[#F3FBF7]'
              : 'border-[#DCE5DF] bg-[#FAFDFB]'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <CheckCircle
              size={20}
              weight={morningContractDone ? 'fill' : 'regular'}
              className={`mt-0.5 shrink-0 ${
                morningContractDone ? 'text-[#1B7F5C]' : 'text-[#BCCAC2]'
              }`}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <Sun
                  size={14}
                  weight="duotone"
                  className="text-[#1B7F5C] shrink-0"
                />
                <span className="text-[13.5px] font-semibold text-[#14241E]">
                  早读背词契约
                </span>
                <span className="font-mono-num text-[11.5px] font-semibold text-[#15694B]">
                  {vocabReviewedToday} / {morningVocabTarget} 词
                </span>
                {!dailyContract.enableMorningVocab && (
                  <span className="text-[10.5px] px-1.5 py-0.5 rounded-full bg-[#EFF4F0] text-[#7C8F87] border border-[#DCE5DF]">
                    已暂停
                  </span>
                )}
              </div>
              <div className="mt-2 h-1.5 w-full rounded-full bg-[#EFF4F0] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#1B7F5C] transition-all duration-300"
                  style={{
                    width: `${Math.max(vocabReviewedToday > 0 ? 5 : 0, morningContractPct)}%`,
                  }}
                />
              </div>
            </div>
          </div>

          {morningContractDone ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9] text-[11.5px] font-semibold whitespace-nowrap shrink-0">
              <CheckCircle size={13} weight="fill" />
              <span>已履约</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('flashcards')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[9px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[12px] font-semibold whitespace-nowrap shrink-0 transition active:scale-[0.98] qh-focus-ring"
            >
              <span>去背闪卡</span>
              <ArrowRight size={13} weight="bold" />
            </button>
          )}
        </div>

        {/* Row 2: Evening Review Quiz Contract */}
        <div
          className={`rounded-[12px] border p-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 transition ${
            eveningContractDone
              ? 'border-[#B9DEC9] bg-[#F3FBF7]'
              : 'border-[#DCE5DF] bg-[#FAFDFB]'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <CheckCircle
              size={20}
              weight={eveningContractDone ? 'fill' : 'regular'}
              className={`mt-0.5 shrink-0 ${
                eveningContractDone ? 'text-[#1B7F5C]' : 'text-[#BCCAC2]'
              }`}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <MoonStars
                  size={14}
                  weight="duotone"
                  className="text-[#1B7F5C] shrink-0"
                />
                <span className="text-[13.5px] font-semibold text-[#14241E]">
                  晚间复盘随堂考
                </span>
                <span className="font-mono-num text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#EFF4F0] text-[#52665E] border border-[#DCE5DF] whitespace-nowrap">
                  每日 {eveningQuizTime}
                </span>
                {!dailyContract.enableEveningQuiz && (
                  <span className="text-[10.5px] px-1.5 py-0.5 rounded-full bg-[#EFF4F0] text-[#7C8F87] border border-[#DCE5DF]">
                    已暂停
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11.5px] text-[#52665E] truncate">
                {eveningContractDone
                  ? '今日晚间随堂复盘已打卡，巩固记录已写入学情档案'
                  : '快速验收当日数二 / 英一核心考点与错题，防止学完即忘'}
              </p>
            </div>
          </div>

          {eveningContractDone ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9] text-[11.5px] font-semibold whitespace-nowrap shrink-0">
              <CheckCircle size={13} weight="fill" />
              <span>已履约</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('exam', { examTab: 'after_class' })}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[9px] bg-white hover:bg-[#E7F4EE] border border-[#B9DEC9] text-[#15694B] text-[12px] font-semibold whitespace-nowrap shrink-0 transition active:scale-[0.98] qh-focus-ring"
            >
              <span>立即复盘测</span>
              <ArrowRight size={13} weight="bold" />
            </button>
          )}
        </div>
      </div>

      {/* FSRS Memory Critical Rescue Alert Bar */}
      {memoryRescueItems.totalCount > 0 ? (
        <div
          role="status"
          className="rounded-[12px] border border-[#F2D6A2] bg-[#FEF6E7] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-[9px] bg-[#B4690E] text-white flex items-center justify-center shrink-0 mt-0.5">
              <Brain size={17} weight="duotone" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-semibold text-[#7A4406]">
                  FSRS 遗忘临界预警：{memoryRescueItems.totalCount} 项急需抢救
                </span>
                <span className="font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white text-[#9A5507] border border-[#F2D6A2] whitespace-nowrap">
                  最低保持率 {memoryRescueItems.lowestRetention}%
                </span>
              </div>
              <p className="mt-0.5 text-[11.5px] text-[#8C5514] leading-relaxed">
                {memoryRescueItems.nodes.length} 个知识点 ·{' '}
                {memoryRescueItems.flashcards.length} 张闪卡保持率已低于{' '}
                {dailyContract.memoryRescueThreshold}%
                {topRescueNodeTitle ? (
                  <>
                    {' · 最紧急：'}
                    <MathText text={topRescueNodeTitle} />
                  </>
                ) : null}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onStartMemoryRescueDrill}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#B4690E] hover:bg-[#9A5507] text-white text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition active:scale-[0.98] qh-focus-ring"
          >
            <Warning size={15} weight="duotone" />
            <span>3 分钟立即抢救</span>
            <ArrowRight size={13} weight="bold" />
          </button>
        </div>
      ) : (
        <div className="rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#15694B]">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Brain size={15} weight="duotone" className="text-[#1B7F5C] shrink-0" />
            <span>
              {hasReviewedMemoryUnits
                ? `FSRS 记忆曲线状态健康：全部已学知识点与闪卡保持率均 ≥ ${dailyContract.memoryRescueThreshold}%`
                : 'FSRS 记忆追踪已就绪 · 完成今日第 1 次背词或随堂测验后自动建立遗忘曲线'}
            </span>
          </span>
          <span className="font-mono-num text-[11px] font-semibold">
            {hasReviewedMemoryUnits ? '暂无临界遗忘项' : '等待首次学习'}
          </span>
        </div>
      )}
    </section>
  );
};
