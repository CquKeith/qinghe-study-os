import { useCallback, useMemo } from 'react';
import type React from 'react';
import {
  askFeynmanFollowUpStream,
  generateFeynmanFollowUp,
} from '../../services/aiAgent';
import {
  downloadPreExamFoldBooklet,
  exportMistakePaperHtml,
  exportNotesMarkdown,
  type MistakePaperExportResult,
  type NotesMarkdownExportResult,
} from '../../services/exportService';
import {
  isFlashcardDue,
  reviewFlashcard,
  scoreToFSRSRating,
  updateFSRSState,
  updateNodeMastery,
} from '../../services/fsrs';
import { formatDateKey } from '../../services/planner';
import type {
  AiRuntimeAttribution,
  AiStreamCallbacks,
  FeynmanFollowUpResult,
  FeynmanTurn,
  FlashcardDeckKind,
  FlashcardItem,
  FSRSRating,
  FSRSState,
  KnowledgeNode,
  StudyAppState,
  VocabImportPreviewItem,
} from '../../types';
import {
  applyAiAttributionToConfig,
  makeId,
  patchHeatmapDay,
  stripOuterLatexDelimiters,
  updateStreakOnActivity,
  type PushToastFn,
  type SetStudyStateFn,
} from './storeHelpers';

export interface FlashcardsFeynmanSliceDeps {
  state: StudyAppState;
  stateRef: React.MutableRefObject<StudyAppState>;
  setState: SetStudyStateFn;
  pushToast: PushToastFn;
}

export function useFlashcardsFeynmanSlice({
  state,
  stateRef,
  setState,
  pushToast,
}: FlashcardsFeynmanSliceDeps) {
  const dueFlashcardsByDeck = useMemo<Record<FlashcardDeckKind, FlashcardItem[]>>(() => {
    const now = new Date();
    const grouped: Record<FlashcardDeckKind, FlashcardItem[]> = {
      english_vocab: [],
      math_formula: [],
      bio_term: [],
      custom: [],
    };
    for (const card of state.flashcards) {
      if (!isFlashcardDue(card, now)) continue;
      if (grouped[card.deck]) {
        grouped[card.deck].push(card);
      } else {
        grouped.custom.push(card);
      }
    }
    const stateRank = (s: FSRSState['state']): number => {
      if (s === 'relearning') return 0;
      if (s === 'learning') return 1;
      if (s === 'review') return 2;
      return 3;
    };
    (Object.keys(grouped) as FlashcardDeckKind[]).forEach((deck) => {
      grouped[deck].sort((a, b) => {
        const rankDiff = stateRank(a.fsrs.state) - stateRank(b.fsrs.state);
        if (rankDiff !== 0) return rankDiff;
        const freqDiff = (b.frequency ?? 3) - (a.frequency ?? 3);
        if (freqDiff !== 0) return freqDiff;
        return (
          new Date(a.fsrs.nextReviewAt).getTime() - new Date(b.fsrs.nextReviewAt).getTime()
        );
      });
    });
    return grouped;
  }, [state.flashcards]);

  const reviewFlashcardCard = useCallback(
    (cardId: string, rating: FSRSRating): FlashcardItem | null => {
      const current = stateRef.current;
      const target = current.flashcards.find((c) => c.id === cardId);
      if (!target) return null;
      const updatedCard = reviewFlashcard(target, rating);
      const tKey = formatDateKey();
      const morningTarget = Math.max(1, current.dailyContract.morningVocabTarget || 15);
      const nextVocabCount = current.vocabReviewedToday + 1;
      const justCompletedMorning =
        current.dailyContract.lastMorningCompletedDate !== tKey &&
        nextVocabCount >= morningTarget;

      setState((prev) => {
        const updatedCount = prev.vocabReviewedToday + 1;
        const reachedMorning =
          updatedCount >= Math.max(1, prev.dailyContract.morningVocabTarget || 15);
        const nextHeatmap = patchHeatmapDay(prev.heatmapHistory, tKey, {
          vocabDone: 1,
        });
        const nextProfile = updateStreakOnActivity(
          prev.studentProfile,
          prev.heatmapHistory,
          nextHeatmap,
          tKey
        );
        return {
          ...prev,
          studentProfile: nextProfile,
          flashcards: prev.flashcards.map((c) => (c.id === cardId ? updatedCard : c)),
          vocabReviewedToday: updatedCount,
          heatmapHistory: nextHeatmap,
          dailyContract:
            reachedMorning && prev.dailyContract.lastMorningCompletedDate !== tKey
              ? {
                  ...prev.dailyContract,
                  lastMorningCompletedDate: tKey,
                }
              : prev.dailyContract,
        };
      });

      if (justCompletedMorning && current.dailyContract.enableMorningVocab) {
        pushToast({
          kind: 'success',
          title: '早读背词契约已达成！',
          detail: `今日已完成 ${nextVocabCount} 张 FSRS 闪卡复习（目标 ${morningTarget} 词），状态已点亮。`,
        });
      }

      return updatedCard;
    },
    [pushToast, setState, stateRef]
  );

  const addCustomFlashcard = useCallback(
    (
      cardInput: Omit<FlashcardItem, 'id' | 'fsrs'> & { id?: string; fsrs?: FSRSState }
    ): FlashcardItem => {
      const nowIso = new Date().toISOString();
      const created: FlashcardItem = {
        ...cardInput,
        id: cardInput.id || makeId('fc-custom'),
        deck: cardInput.deck || 'custom',
        courseId: cardInput.courseId || 'course-math2',
        tags: cardInput.tags && cardInput.tags.length > 0 ? cardInput.tags : ['自建闪卡'],
        fsrs: cardInput.fsrs || {
          stability: 1.0,
          difficultyScore: 5.5,
          nextReviewAt: nowIso,
          reps: 0,
          lapses: 0,
          state: 'new',
        },
      };

      setState((prev) => ({
        ...prev,
        flashcards: [created, ...prev.flashcards],
      }));

      pushToast({
        kind: 'success',
        title: '已添加自定义闪卡',
        detail: `「${created.front.slice(0, 28)}」已加入 FSRS 记忆队列。`,
      });
      return created;
    },
    [pushToast, setState]
  );

  const importFlashcardsBatch = useCallback(
    (items: VocabImportPreviewItem[]): { added: number; skipped: number } => {
      if (!Array.isArray(items) || items.length === 0) {
        pushToast({
          kind: 'warning',
          title: '未检测到可导入的词卡',
          detail: '请检查导入文件格式或模板内容后重试。',
        });
        return { added: 0, skipped: 0 };
      }

      const normalizeFront = (raw: string) =>
        raw.trim().toLowerCase().replace(/\s+/g, ' ');

      const current = stateRef.current;
      const seenFronts = new Set<string>(
        current.flashcards.map((c) => normalizeFront(c.front))
      );
      const nowIso = new Date().toISOString();
      const toAdd: FlashcardItem[] = [];
      let skipped = 0;

      const deckToCourseId = (deck: FlashcardDeckKind): string => {
        if (deck === 'english_vocab') return 'course-eng1';
        if (deck === 'math_formula') return 'course-math2';
        if (deck === 'bio_term') return 'course-nju-bio';
        return current.courses[0]?.id || 'course-eng1';
      };

      const validDecks = new Set<FlashcardDeckKind>([
        'english_vocab',
        'math_formula',
        'bio_term',
        'custom',
      ]);

      items.forEach((item, idx) => {
        const front = (item.front || '').trim();
        const back = (item.back || '').trim();
        if (!front || !back) {
          skipped += 1;
          return;
        }
        const key = normalizeFront(front);
        if (seenFronts.has(key)) {
          skipped += 1;
          return;
        }
        seenFronts.add(key);

        const deck: FlashcardDeckKind = validDecks.has(item.deck)
          ? item.deck
          : 'custom';
        const cleanLatex = stripOuterLatexDelimiters(item.latex);

        toAdd.push({
          id: `${makeId('fc-imp')}-${idx}`,
          deck,
          courseId: deckToCourseId(deck),
          front,
          phonetic: item.phonetic?.trim() || undefined,
          back,
          secondaryMeaning: item.secondaryMeaning?.trim() || undefined,
          example: item.example?.trim() || undefined,
          latex: cleanLatex,
          tags: ['批量导入'],
          fsrs: {
            stability: 1.0,
            difficultyScore: 5.5,
            nextReviewAt: nowIso,
            reps: 0,
            lapses: 0,
            state: 'new',
          },
        });
      });

      if (toAdd.length > 0) {
        setState((prev) => ({
          ...prev,
          flashcards: [...toAdd, ...prev.flashcards],
        }));
      }

      if (toAdd.length > 0) {
        pushToast({
          kind: 'success',
          title: `已批量导入 ${toAdd.length} 张 FSRS 闪卡`,
          detail:
            skipped > 0
              ? `已自动跳过 ${skipped} 张重复或空白词卡，新卡均按全新状态排入记忆队列。`
              : '新卡均按全新 FSRS 状态排入记忆队列，可直接开始翻卡或拼写默写。',
        });
      } else {
        pushToast({
          kind: 'info',
          title: '全部词卡已存在于闪卡库中',
          detail: `本次共自动跳过 ${skipped} 条重复项。`,
        });
      }

      return { added: toAdd.length, skipped };
    },
    [pushToast, setState, stateRef]
  );

  const saveAiSnippetToFlashcard = useCallback(
    (input: {
      courseId: string;
      nodeId?: string;
      front: string;
      back: string;
      latex?: string;
      deck?: FlashcardItem['deck'];
    }): FlashcardItem => {
      const current = stateRef.current;
      const linkedNode = input.nodeId
        ? current.nodes.find((n) => n.id === input.nodeId)
        : undefined;
      const inferredDeck: FlashcardDeckKind =
        input.deck ||
        (input.courseId === 'course-math2'
          ? 'math_formula'
          : input.courseId === 'course-eng1'
            ? 'english_vocab'
            : input.courseId === 'course-nju-bio'
              ? 'bio_term'
              : 'custom');

      const cleanFront =
        input.front.trim() || linkedNode?.title || '费曼苏格拉底提炼卡';
      const cleanBack = input.back.trim();
      const cleanLatex = stripOuterLatexDelimiters(input.latex);
      const nowIso = new Date().toISOString();

      const created: FlashcardItem = {
        id: makeId('fc-feynman'),
        deck: inferredDeck,
        courseId: input.courseId || linkedNode?.courseId || 'course-math2',
        front: cleanFront,
        back: cleanBack,
        ...(cleanLatex ? { latex: cleanLatex } : {}),
        tags: linkedNode
          ? ['费曼提炼', linkedNode.chapter, linkedNode.title].slice(0, 3)
          : ['费曼提炼', 'AI 闪卡'],
        fsrs: {
          stability: 1.0,
          difficultyScore: 5.2,
          nextReviewAt: nowIso,
          reps: 0,
          lapses: 0,
          state: 'new',
        },
      };

      setState((prev) => ({
        ...prev,
        flashcards: [created, ...prev.flashcards],
      }));

      pushToast({
        kind: 'success',
        title: '已转为 FSRS 闪卡',
        detail: `「${cleanFront.slice(0, 26)}${cleanFront.length > 26 ? '…' : ''}」已加入 FSRS 间隔复习队列。`,
      });
      return created;
    },
    [pushToast, setState, stateRef]
  );

  const setDailyVocabGoal = useCallback(
    (goal: number) => {
      const normalized = Math.max(5, Math.min(200, Math.round(goal || 30)));
      setState((prev) => ({
        ...prev,
        dailyVocabGoal: normalized,
      }));
      pushToast({
        kind: 'info',
        title: `每日闪卡目标已更新为 ${normalized} 张`,
      });
    },
    [pushToast, setState]
  );

  const feynmanChat = useCallback(
    async (
      nodeId: string,
      history: FeynmanTurn[],
      studentInput: string,
      callbacks?: AiStreamCallbacks,
      options?: { ragContext?: string }
    ): Promise<FeynmanFollowUpResult> => {
      const current = stateRef.current;
      const node = current.nodes.find((n) => n.id === nodeId);
      if (!node) {
        return {
          teacherReply: '未找到对应知识点节点，请先在课程树中选择一个 28 考研专题。',
          probingQuestion: '',
          understandingScore: 0,
          masterTip: '请在课程目录中点选目标知识点后再启动费曼对练。',
          isComplete: true,
        };
      }

      const nodeForPrompt: KnowledgeNode = options?.ragContext?.trim()
        ? {
            ...node,
            summary: `${node.summary}\n\n${options.ragContext.trim()}`,
          }
        : node;

      const result = await generateFeynmanFollowUp(
        nodeForPrompt,
        history,
        studentInput,
        current.aiConfig,
        callbacks
      );

      if (result.isComplete) {
        const rating = scoreToFSRSRating(result.understandingScore);
        const tKey = formatDateKey();
        setState((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id === nodeId
              ? {
                  ...n,
                  mastery: updateNodeMastery(n.mastery, result.understandingScore, rating),
                  fsrs: updateFSRSState(n.fsrs, rating),
                }
              : n
          ),
          heatmapHistory: patchHeatmapDay(prev.heatmapHistory, tKey, { quizzesDone: 1 }),
          dailyContract:
            prev.dailyContract.lastEveningCompletedDate === tKey
              ? prev.dailyContract
              : {
                  ...prev.dailyContract,
                  lastEveningCompletedDate: tKey,
                },
          aiConfig: applyAiAttributionToConfig(prev.aiConfig, result.attribution),
          lastAiAttribution: result.attribution ?? prev.lastAiAttribution,
        }));

        pushToast({
          kind: result.understandingScore >= 80 ? 'success' : 'info',
          title: `费曼验真完成 · ${result.understandingScore} 分`,
          detail: `「${node.title}」的掌握度与 FSRS 间隔复习周期已自动更新。`,
        });
      } else if (result.attribution) {
        setState((prev) => ({
          ...prev,
          aiConfig: applyAiAttributionToConfig(prev.aiConfig, result.attribution),
          lastAiAttribution: result.attribution ?? prev.lastAiAttribution,
        }));
      }

      return result;
    },
    [pushToast, setState, stateRef]
  );

  const feynmanFollowUpStream = useCallback(
    async (
      nodeId: string,
      history: FeynmanTurn[],
      userQuestion: string,
      callbacks?: AiStreamCallbacks,
      options?: { ragContext?: string }
    ): Promise<{ reply: string; attribution: AiRuntimeAttribution }> => {
      const current = stateRef.current;
      const node = current.nodes.find((n) => n.id === nodeId) || current.nodes[0];
      if (!node) {
        return {
          reply: '未找到对应知识点节点，请先在课程目录中选中目标专题后再发起追问。',
          attribution: {
            engine: 'builtin',
            model: '青禾内置 28 考研引擎',
            isLiveExternal: false,
            latencyMs: 2,
            timestamp: new Date().toISOString(),
          },
        };
      }

      const nodeForPrompt: KnowledgeNode = options?.ragContext?.trim()
        ? {
            ...node,
            summary: `${node.summary}\n\n${options.ragContext.trim()}`,
          }
        : node;

      const result = await askFeynmanFollowUpStream(
        nodeForPrompt,
        history,
        userQuestion,
        current.aiConfig,
        callbacks
      );

      setState((prev) => ({
        ...prev,
        aiConfig: applyAiAttributionToConfig(prev.aiConfig, result.attribution),
        lastAiAttribution: result.attribution,
      }));

      return result;
    },
    [setState, stateRef]
  );

  const exportMistakePaper = useCallback(
    (includeAnswers = true): MistakePaperExportResult => {
      const current = stateRef.current;
      const result = exportMistakePaperHtml(
        current.mistakes,
        current.questions,
        current.courses,
        current.studentProfile.name,
        { includeAnswers, triggerDownload: true }
      );
      pushToast({
        kind: 'success',
        title: `已导出 A4 错题重测卷（${result.questionCount} 题）`,
        detail: `${result.fileName}（打开即可直接打印或另存为 PDF）`,
      });
      return result;
    },
    [pushToast, stateRef]
  );

  const exportMarkdownNotes = useCallback((): NotesMarkdownExportResult => {
    const current = stateRef.current;
    const result = exportNotesMarkdown(
      current.courses,
      current.nodes,
      current.formulas,
      {
        studentName: current.studentProfile.name,
        targetLabel: `${current.studentProfile.examCohort} · ${current.studentProfile.targetUniversity}${current.studentProfile.targetMajor}`,
        longSentences: current.longSentences,
        essayTemplates: current.essayTemplates,
        triggerDownload: true,
      }
    );
    pushToast({
      kind: 'success',
      title: 'Obsidian 笔记归档已导出',
      detail: `${result.fileName}（含 ${result.nodeCount} 节点 · ${result.formulaCount} 条公式）`,
    });
    return result;
  }, [pushToast, stateRef]);

  const exportPreExamBooklet = useCallback(() => {
    const current = stateRef.current;
    downloadPreExamFoldBooklet(current);
    const hasMistakes = current.mistakes.some((m) =>
      current.questions.some((q) => q.id === m.questionId)
    );
    pushToast({
      kind: 'success',
      title: hasMistakes
        ? '已导出考前 A4 折叠错题小册'
        : '已导出考前 A4 折叠公式速查小册',
      detail: hasMistakes
        ? '已按未清零与 FSRS 最低保持率精选 Top-30 高危错题，打印后沿中线虚线对折即可盲测。'
        : '当前错题本为空，已自动汇总高频公式与核心考点，打印后沿中线虚线对折即可随身盲测。',
    });
  }, [pushToast, stateRef]);

  return useMemo(
    () => ({
      dueFlashcardsByDeck,
      reviewFlashcardCard,
      addCustomFlashcard,
      importFlashcardsBatch,
      saveAiSnippetToFlashcard,
      setDailyVocabGoal,
      feynmanChat,
      feynmanFollowUpStream,
      exportMistakePaper,
      exportMarkdownNotes,
      exportPreExamBooklet,
    }),
    [
      dueFlashcardsByDeck,
      reviewFlashcardCard,
      addCustomFlashcard,
      importFlashcardsBatch,
      saveAiSnippetToFlashcard,
      setDailyVocabGoal,
      feynmanChat,
      feynmanFollowUpStream,
      exportMistakePaper,
      exportMarkdownNotes,
      exportPreExamBooklet,
    ]
  );
}
