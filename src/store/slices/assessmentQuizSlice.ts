import { useCallback, useMemo, useRef, useState } from 'react';
import type React from 'react';
import {
  generateExamSummaryWithAttribution,
  gradeQuizWithAi,
  lookupEnglishWord,
  ocrAndIngestPaperMistake,
} from '../../services/aiAgent';
import {
  assembleAfterClassQuiz,
  assembleFullMockExam,
  assembleMistakeDrillQuiz,
  assembleMonthlyExam,
  assembleWeeklyExam,
  buildFullMockExamReport,
  scoreToFSRSRating,
  updateFSRSState,
  updateNodeMastery,
} from '../../services/fsrs';
import {
  MISTAKE_REASON_META,
  assembleMistakeSurgeryQuestions,
  inferMistakeReasonTag,
} from '../../services/mistakeDna';
import {
  MISTAKE_VARIANT_CLEAR_THRESHOLD,
  computeNextMistakeSchedule,
} from '../../services/mistakeVariantEngine';
import { formatDateKey } from '../../services/planner';
import { createMockDraft, remainingMockMs, toggleMockClock } from '../../services/fullMockDraft';
import { savePersistedState } from '../../services/storage';
import type {
  ActiveRoute,
  AiRuntimeAttribution,
  AnswerRecord,
  CourseBreakdownItem,
  ExamReport,
  FlashcardItem,
  FSRSRating,
  FullMockDraft,
  FullMockExamPaper,
  FullMockExamReport,
  FullMockSubject,
  InterviewSessionRecord,
  MistakeItem,
  MistakeReasonTag,
  PaperMistakeIngestInput,
  PaperMistakeIngestResult,
  Question,
  QuizMode,
  QuizSession,
  StudyAppState,
  WordLookupResult,
} from '../../types';
import {
  applyAiAttributionToConfig,
  errorReasonToTag,
  makeId,
  normalizePromptKey,
  patchHeatmapDay,
  recordQuizActivity,
  updateStreakOnActivity,
  upsertDailyStat,
  type ExamSubTab,
  type PushToastFn,
  type QuizSubmissionInput,
  type SetStudyStateFn,
} from './storeHelpers';

export interface AssessmentQuizSliceDeps {
  stateRef: React.MutableRefObject<StudyAppState>;
  setState: SetStudyStateFn;
  pushToast: PushToastFn;
  clearToasts: () => void;
  setActiveRoute: (route: ActiveRoute) => void;
  setExamSubTab: (tab: ExamSubTab) => void;
  triggerExamLockRef: React.MutableRefObject<
    (reason?: string, appName?: string, windowTitle?: string) => void
  >;
}

export function useAssessmentQuizSlice({
  stateRef,
  setState,
  pushToast,
  clearToasts,
  setActiveRoute,
  setExamSubTab,
  triggerExamLockRef,
}: AssessmentQuizSliceDeps) {
  const [isGrading, setIsGrading] = useState(false);
  const [isIngestingPaperMistake, setIsIngestingPaperMistake] = useState(false);
  const [activeFullMock, setActiveFullMock] = useState<FullMockExamPaper | null>(null);
  const activeFullMockRef = useRef<FullMockExamPaper | null>(null);
  activeFullMockRef.current = activeFullMock;
  const [lastFullMockGradedAnswers, setLastFullMockGradedAnswers] = useState<
    Record<string, AnswerRecord>
  >({});

  const clearMockState = useCallback(() => {
    setActiveFullMock(null);
    setLastFullMockGradedAnswers({});
  }, []);

  // Check the latest session at launch, including after async paper generation.
  const prepareQuizLaunch = useCallback((title: string) => {
    const { activeQuiz, fullMockDraft } = stateRef.current;
    const mock = activeFullMockRef.current;
    if (isGrading || activeQuiz?.status === 'grading') {
      setActiveRoute('exam');
      pushToast({ kind: 'info', title: '正在批改，请稍后再开新卷' });
      return false;
    }
    if (mock && fullMockDraft && !window.confirm(
      `《${mock.title}》还没交卷。确定暂存模考并打开《${title}》吗？取消可继续模考。`
    )) {
      setActiveRoute('exam');
      return false;
    }
    if (activeQuiz && activeQuiz.status !== 'completed' && !window.confirm(
      `《${activeQuiz.title}》还没交卷。确定放弃原卷并打开《${title}》吗？\n原卷答案将被清除，不计成绩。取消可继续原卷。`
    )) {
      setActiveRoute('exam');
      return false;
    }
    if (mock) clearMockState();
    return true;
  }, [clearMockState, isGrading, pushToast, setActiveRoute, stateRef]);

  const startReviewQuiz = useCallback((questionIds: string[], title?: string, taskId?: string) => {
    const current = stateRef.current;
    const byId = new Map(current.questions.map((q) => [q.id, q]));
    const questions = [...new Set(questionIds)].map((id) => byId.get(id))
      .filter((q): q is Question => Boolean(q));
    if (!questions.length) {
      pushToast({ kind: 'info', title: '本次复习的题目已不在题库中' });
      return false;
    }
    const name = title?.trim() || '针对性复习';
    if (!prepareQuizLaunch(name)) return false;
    const session: QuizSession = {
      id: makeId('quiz-review'),
      mode: 'mistake_drill',
      title: name,
      taskId,
      courseId: questions.every((q) => q.courseId === questions[0].courseId)
        ? questions[0].courseId : undefined,
      nodeIds: [...new Set(questions.map((q) => q.nodeId))],
      questions,
      answers: {},
      passThreshold: current.supervision.passThreshold,
      startedAt: new Date().toISOString(),
      status: 'in_progress',
    };
    setState((prev) => ({ ...prev, activeQuiz: session }));
    setExamSubTab('mistakes');
    setActiveRoute('exam');
    return true;
  }, [prepareQuizLaunch, pushToast, setActiveRoute, setExamSubTab, setState, stateRef]);

  const startAfterClassQuiz = useCallback(
    (nodeId: string, taskId?: string) => {
      const current = stateRef.current;
      const node = current.nodes.find((n) => n.id === nodeId) || current.nodes[0];
      if (!node) return;
      const session = assembleAfterClassQuiz(
        node,
        current.questions,
        current.supervision.passThreshold,
        taskId
      );
      if (!prepareQuizLaunch(session.title)) return;
      setState((prev) => ({ ...prev, activeQuiz: session }));
      setExamSubTab('after_class');
      setActiveRoute('exam');
    },
    [prepareQuizLaunch, setActiveRoute, setExamSubTab, setState, stateRef]
  );

  const completeTaskAndStartQuiz = useCallback(
    (taskId?: string) => {
      const current = stateRef.current;
      const targetId = taskId || current.focus.taskId;
      const task = current.tasks.find((t) => t.id === targetId);
      if (task?.reviewQuestionIds?.length) {
        startReviewQuiz(task.reviewQuestionIds, task.title, task.id);
      } else if (task) {
        startAfterClassQuiz(task.nodeId, task.id);
      } else if (current.focus.nodeId) {
        startAfterClassQuiz(current.focus.nodeId);
      } else if (current.nodes[0]) {
        startAfterClassQuiz(current.nodes[0].id);
      }
    },
    [startAfterClassQuiz, startReviewQuiz, stateRef]
  );

  const startExam = useCallback(
    (
      mode: QuizMode,
      options?: { courseId?: string; nodeId?: string; taskId?: string }
    ) => {
      const current = stateRef.current;
      if (mode === 'lock_penalty') {
        triggerExamLockRef.current('主动启动 Lv.3 随堂考锁屏演练：达标即可解锁桌面');
        return;
      }

      let session: QuizSession;
      if (mode === 'after_class') {
        const node =
          current.nodes.find((n) => n.id === options?.nodeId) ||
          current.nodes.find((n) => n.courseId === options?.courseId) ||
          current.nodes[0];
        if (node) startAfterClassQuiz(node.id, options?.taskId);
        return;
      } else if (mode === 'weekly') {
        session = assembleWeeklyExam(
          current.nodes,
          current.questions,
          current.mistakes,
          current.supervision.passThreshold,
          10
        );
      } else if (mode === 'monthly') {
        session = assembleMonthlyExam(
          current.courses,
          current.nodes,
          current.questions,
          current.mistakes,
          current.supervision.passThreshold,
          12
        );
      } else {
        // An empty drill must not fall back to unrelated questions from the bank.
        const pendingIds = new Set(
          current.mistakes
            .filter((m) => !m.resolved && (!options?.courseId || m.courseId === options.courseId))
            .map((m) => m.questionId)
        );
        const available = current.questions.filter((q) => pendingIds.has(q.id));
        if (!available.length) {
          pushToast({ kind: 'info', title: '暂无待练错题', detail: '可先做一组随堂练习。' });
          return;
        }
        session = assembleMistakeDrillQuiz(
          current.mistakes,
          available,
          current.supervision.passThreshold,
          options?.courseId,
          6
        );
      }

      if (!prepareQuizLaunch(session.title)) return;
      setExamSubTab(mode === 'mistake_drill' ? 'mistakes' : mode);
      setState((prev) => ({ ...prev, activeQuiz: session }));
      setActiveRoute('exam');
    },
    [prepareQuizLaunch, pushToast, setActiveRoute, setExamSubTab, setState, startAfterClassQuiz, stateRef, triggerExamLockRef]
  );

  const startMistakeDrill = useCallback(
    (courseId?: string) => {
      startExam('mistake_drill', { courseId });
    },
    [startExam]
  );

  const startMistakeSurgeryQuiz = useCallback(
    (
      reasonTag?: MistakeReasonTag
    ): { launched: boolean; count: number; title?: string } => {
      const current = stateRef.current;
      const assembled = assembleMistakeSurgeryQuestions(
        current.mistakes,
        current.questions,
        reasonTag
      );

      if (assembled.questions.length === 0) {
        const tagLabel = reasonTag
          ? MISTAKE_REASON_META[reasonTag].label
          : '高频病灶';
        pushToast({
          kind: 'warning',
          title: `暂无「${tagLabel}」待清零错题`,
          detail:
            '完成随堂测验、周测或拍录纸质错题后，即可一键生成 15 分钟病灶外科手术卷。',
        });
        return { launched: false, count: 0 };
      }

      const session: QuizSession = {
        id: makeId('quiz-surgery'),
        mode: 'mistake_drill',
        title: assembled.title,
        courseId: assembled.questions[0]?.courseId,
        nodeIds: Array.from(
          new Set(assembled.questions.map((q) => q.nodeId).filter(Boolean))
        ),
        questions: assembled.questions,
        answers: {},
        passThreshold: current.supervision.passThreshold,
        startedAt: new Date().toISOString(),
        status: 'in_progress',
        triggerReason:
          assembled.targetTag === 'all'
            ? '错题基因外科手术 · 15 分钟高频病灶清零专练'
            : `错题基因外科手术 · 「${MISTAKE_REASON_META[assembled.targetTag].label}」靶向清零`,
      };

      if (!prepareQuizLaunch(session.title)) return { launched: false, count: 0 };
      setState((prev) => ({
        ...prev,
        activeQuiz: session,
      }));
      setExamSubTab('mistakes');
      setActiveRoute('exam');

      pushToast({
        kind: 'success',
        title: `已启动 ${assembled.questions.length} 题病灶外科手术卷`,
        detail: assembled.title,
      });

      return {
        launched: true,
        count: assembled.questions.length,
        title: assembled.title,
      };
    },
    [prepareQuizLaunch, pushToast, setActiveRoute, setExamSubTab]
  );

  const ingestPaperMistake = useCallback(
    async (input: PaperMistakeIngestInput): Promise<PaperMistakeIngestResult> => {
      setIsIngestingPaperMistake(true);
      try {
        const current = stateRef.current;
        const course = current.courses.find((c) => c.id === input.courseId);
        const courseName = course?.name || '28 考研错题本';

        const result = await ocrAndIngestPaperMistake(
          input,
          courseName,
          current.nodes,
          current.aiConfig
        );

        const taggedMistake: MistakeItem = {
          ...result.mistake,
          reasonTag:
            result.mistake.reasonTag ??
            inferMistakeReasonTag(
              {
                ...result.mistake,
                userNote: input.userNote,
              },
              result.mainQuestion
            ),
        };
        const enrichedResult: PaperMistakeIngestResult = {
          ...result,
          mistake: taggedMistake,
        };

        const dateKey = formatDateKey();
        setState((prev) => {
          const existingQIds = new Set(prev.questions.map((q) => q.id));
          const newQuestions = [
            enrichedResult.mainQuestion,
            ...enrichedResult.variantQuestions,
          ].filter((q) => !existingQIds.has(q.id));
          return {
            ...prev,
            questions: [...newQuestions, ...prev.questions],
            mistakes: [taggedMistake, ...prev.mistakes],
            ...recordQuizActivity(prev, dateKey),
            aiConfig: applyAiAttributionToConfig(
              prev.aiConfig,
              enrichedResult.attribution
            ),
            lastAiAttribution: enrichedResult.attribution,
          };
        });

        // Clear any stale transient toasts so the Paper OCR modal result & CTA stay unobstructed
        clearToasts();

        return enrichedResult;
      } finally {
        setIsIngestingPaperMistake(false);
      }
    },
    []
  );

  const startVariantQuestionsQuiz = useCallback(
    (questions: Question[], title?: string) => {
      if (!questions || questions.length === 0) {
        pushToast({
          kind: 'warning',
          title: '暂无可练习的变式题',
          detail: '请先拍照或录入一道纸质错题以生成同源变式题。',
        });
        return;
      }

      const current = stateRef.current;
      const session: QuizSession = {
        id: makeId('quiz-variant'),
        mode: 'mistake_drill',
        title: title?.trim() || '纸质错题 · 同源变式题专项巩固',
        courseId: questions[0]?.courseId,
        nodeIds: Array.from(new Set(questions.map((q) => q.nodeId).filter(Boolean))),
        questions,
        answers: {},
        passThreshold: current.supervision.passThreshold,
        startedAt: new Date().toISOString(),
        status: 'in_progress',
        triggerReason: '纸质错题 OCR 入库后的同源变式题即时巩固',
      };

      if (!prepareQuizLaunch(session.title)) return;
      setState((prev) => {
        const existingQIds = new Set(prev.questions.map((q) => q.id));
        const missing = questions.filter((q) => !existingQIds.has(q.id));
        return {
          ...prev,
          questions: missing.length > 0 ? [...missing, ...prev.questions] : prev.questions,
          activeQuiz: session,
        };
      });
      setExamSubTab('mistakes');
      setActiveRoute('exam');

      pushToast({
        kind: 'success',
        title: `已开启 ${questions.length} 道同源变式题巩固`,
        detail: '攻克变式题后系统将同步更新错题复习进度与 FSRS 稳定度。',
      });
    },
    [prepareQuizLaunch, pushToast, setActiveRoute, setExamSubTab]
  );

  const importQuestionsBatch = useCallback(
    (
      questions: Question[],
      sourceTag?: string
    ): { added: number; skipped: number } => {
      if (!Array.isArray(questions) || questions.length === 0) {
        pushToast({
          kind: 'warning',
          title: '未检测到可导入的题目',
          detail: '请检查导入文件内容或模板格式后重试。',
        });
        return { added: 0, skipped: 0 };
      }

      const current = stateRef.current;
      const seenIds = new Set(current.questions.map((q) => q.id));
      const seenPrompts = new Set(
        current.questions.map((q) => normalizePromptKey(q.prompt))
      );
      const normalizedTag = sourceTag?.trim() || undefined;
      const nowIso = new Date().toISOString();

      const accepted: Question[] = [];
      let skipped = 0;

      for (const raw of questions) {
        const promptKey = normalizePromptKey(raw.prompt);
        const candidateId = raw.id?.trim() || makeId('q-imp');
        if (!promptKey || seenIds.has(candidateId) || seenPrompts.has(promptKey)) {
          skipped += 1;
          continue;
        }
        seenIds.add(candidateId);
        seenPrompts.add(promptKey);
        accepted.push({
          ...raw,
          id: candidateId,
          source: raw.source ?? 'imported',
          sourceTag: normalizedTag || raw.sourceTag?.trim() || undefined,
          addedByUser: true,
          createdAt: raw.createdAt || nowIso,
        });
      }

      if (accepted.length > 0) {
        const nextState: StudyAppState = {
          ...current,
          questions: [...current.questions, ...accepted],
        };
        setState(nextState);
        void savePersistedState(nextState);

        pushToast({
          kind: 'success',
          title: `已导入 ${accepted.length} 道题目至题库`,
          detail:
            skipped > 0
              ? `自动去重跳过 ${skipped} 道重复题${normalizedTag ? ` · 套卷标签「${normalizedTag}」` : ''}，已本地持久化。`
              : normalizedTag
                ? `已归入套卷标签「${normalizedTag}」，可随时一键按套卷开练。`
                : '新题已持久化保存，可直接用于随堂测、周测与专项练习。',
        });
      } else {
        pushToast({
          kind: 'info',
          title: '未新增题目（均已存在于题库）',
          detail: `本次 ${skipped} 道题目与现有题库重复，已自动跳过。`,
        });
      }

      return { added: accepted.length, skipped };
    },
    [pushToast]
  );

  const startSourceTagQuiz = useCallback(
    (sourceTag: string, title?: string) => {
      const normalizedTag = sourceTag.trim();
      const current = stateRef.current;
      const matching = current.questions.filter(
        (q) => (q.sourceTag || '').trim() === normalizedTag
      );

      if (!normalizedTag || matching.length === 0) {
        pushToast({
          kind: 'warning',
          title: '该套卷标签下暂无可练题目',
          detail: '请先导入或选择包含题目的来源标签。',
        });
        return;
      }

      const selected = matching.slice(0, 20);
      const session: QuizSession = {
        id: makeId('quiz-pack'),
        mode: 'after_class',
        title: title?.trim() || `专项套卷 · ${normalizedTag}`,
        courseId: selected[0]?.courseId,
        nodeIds: Array.from(new Set(selected.map((q) => q.nodeId).filter(Boolean))),
        questions: selected,
        answers: {},
        passThreshold: current.supervision.passThreshold,
        startedAt: new Date().toISOString(),
        status: 'in_progress',
        triggerReason: `按来源标签「${normalizedTag}」开启专项套卷练习（共 ${selected.length} 题）`,
      };

      if (!prepareQuizLaunch(session.title)) return;
      setState((prev) => ({
        ...prev,
        activeQuiz: session,
      }));
      setExamSubTab('after_class');
      setActiveRoute('exam');

      pushToast({
        kind: 'success',
        title: `已开启「${normalizedTag}」套卷练习`,
        detail: `共抽取 ${selected.length} 道题目，交卷后自动计入错题本与 FSRS 复习曲线。`,
      });
    },
    [prepareQuizLaunch, pushToast, setActiveRoute, setExamSubTab]
  );

  const startCustomPaperQuiz = useCallback(
    (params: {
      title: string;
      courseId: string;
      questions: Question[];
      sourceTag?: string;
    }): {
      launched: boolean;
      added: number;
      skipped: number;
      count: number;
      session: QuizSession | null;
    } => {
      const rawQuestions = Array.isArray(params?.questions) ? params.questions : [];
      if (rawQuestions.length === 0) {
        pushToast({
          kind: 'warning',
          title: '暂无可开考的拆卷题目',
          detail: '请先解析整套试卷并保留至少 1 道有效题目。',
        });
        return { launched: false, added: 0, skipped: 0, count: 0, session: null };
      }

      const current = stateRef.current;
      const cleanTitle = params.title?.trim() || '智能拆卷专项套卷';
      const resolvedTag = params.sourceTag?.trim() || cleanTitle;
      const fallbackCourseId =
        params.courseId?.trim() ||
        rawQuestions[0]?.courseId ||
        current.courses[0]?.id ||
        'course-math2';
      const fallbackNodeId =
        current.nodes.find((n) => n.courseId === fallbackCourseId)?.id ||
        current.nodes[0]?.id ||
        'node-m2-1';

      const existingById = new Map<string, Question>();
      const existingByPrompt = new Map<string, Question>();
      for (const q of current.questions) {
        existingById.set(q.id, q);
        const key = normalizePromptKey(q.prompt);
        if (key && !existingByPrompt.has(key)) {
          existingByPrompt.set(key, q);
        }
      }

      const seenNewIds = new Set<string>(existingById.keys());
      const seenNewPrompts = new Set<string>(existingByPrompt.keys());
      const nowIso = new Date().toISOString();

      const accepted: Question[] = [];
      const sessionQuestions: Question[] = [];
      let skipped = 0;

      for (const raw of rawQuestions) {
        const promptKey = normalizePromptKey(raw.prompt);
        if (!promptKey) continue;

        const candidateId = raw.id?.trim() || makeId('q-paper');
        const normalizedQuestion: Question = {
          ...raw,
          id: candidateId,
          courseId: raw.courseId || fallbackCourseId,
          nodeId: raw.nodeId || fallbackNodeId,
          source: raw.source ?? 'imported',
          sourceTag: raw.sourceTag?.trim() || resolvedTag,
          addedByUser: true,
          createdAt: raw.createdAt || nowIso,
        };

        const existingMatch =
          existingById.get(candidateId) || existingByPrompt.get(promptKey);

        if (existingMatch) {
          skipped += 1;
          sessionQuestions.push({
            ...normalizedQuestion,
            id: existingMatch.id,
          });
          continue;
        }

        if (seenNewIds.has(candidateId) || seenNewPrompts.has(promptKey)) {
          skipped += 1;
          continue;
        }

        seenNewIds.add(candidateId);
        seenNewPrompts.add(promptKey);
        accepted.push(normalizedQuestion);
        sessionQuestions.push(normalizedQuestion);
      }

      if (sessionQuestions.length === 0) {
        pushToast({
          kind: 'warning',
          title: '未能组装有效开考题目',
          detail: '请检查每道题目的题干内容是否完整。',
        });
        return { launched: false, added: 0, skipped, count: 0, session: null };
      }

      const session: QuizSession = {
        id: makeId('quiz-paper'),
        mode: 'after_class',
        title: cleanTitle,
        courseId: fallbackCourseId,
        nodeIds: Array.from(
          new Set(sessionQuestions.map((q) => q.nodeId).filter(Boolean))
        ),
        questions: sessionQuestions,
        answers: {},
        passThreshold: current.supervision.passThreshold,
        startedAt: nowIso,
        status: 'in_progress',
        triggerReason: `整套真题智能拆卷 · ${cleanTitle}（共 ${sessionQuestions.length} 题）`,
      };

      if (!prepareQuizLaunch(session.title)) {
        return { launched: false, added: 0, skipped, count: 0, session: null };
      }
      const nextState: StudyAppState = {
        ...current,
        questions:
          accepted.length > 0
            ? [...current.questions, ...accepted]
            : current.questions,
        activeQuiz: session,
      };
      stateRef.current = nextState;
      setState(nextState);
      void savePersistedState(nextState);

      setExamSubTab('after_class');
      setActiveRoute('exam');

      pushToast({
        kind: 'success',
        title: `已导入套卷并开考：${cleanTitle}`,
        detail:
          accepted.length > 0
            ? `共 ${sessionQuestions.length} 题直达考场（新入库 ${accepted.length} 题${skipped > 0 ? `，复用库内 ${skipped} 题` : ''}）。`
            : `共 ${sessionQuestions.length} 题直达考场（均已收录于本地题库）。`,
      });

      return {
        launched: true,
        added: accepted.length,
        skipped,
        count: sessionQuestions.length,
        session,
      };
    },
    [prepareQuizLaunch, pushToast, setActiveRoute, setExamSubTab, setState, stateRef]
  );

  const lookupReadingWord = useCallback(
    async (word: string, contextSentence = ''): Promise<WordLookupResult> => {
      const current = stateRef.current;
      const result = await lookupEnglishWord(
        word,
        contextSentence,
        current.flashcards,
        current.aiConfig
      );

      if (result.attribution?.isLiveExternal) {
        setState((prev) => ({
          ...prev,
          aiConfig: applyAiAttributionToConfig(prev.aiConfig, result.attribution),
          lastAiAttribution: result.attribution,
        }));
      }

      return result;
    },
    []
  );

  const saveWordLookupToFlashcards = useCallback(
    (lookup: WordLookupResult): { added: boolean; card: FlashcardItem } => {
      const targetWord = lookup.word.trim();
      const targetLower = targetWord.toLowerCase();
      const existing = stateRef.current.flashcards.find(
        (c) => c.front.trim().toLowerCase() === targetLower
      );
      if (existing) {
        pushToast({
          kind: 'info',
          title: `「${existing.front}」已在英语闪卡库中`,
          detail: '系统将继续按 FSRS 艾宾浩斯节奏为你安排复习。',
        });
        return { added: false, card: existing };
      }

      const nowIso = new Date().toISOString();
      const created: FlashcardItem = {
        id: makeId('fc-reading'),
        deck: 'english_vocab',
        courseId: 'course-eng1',
        front: targetWord,
        phonetic: lookup.phonetic || undefined,
        pos: lookup.pos || undefined,
        back: lookup.meaning,
        secondaryMeaning: lookup.secondaryMeaning || undefined,
        example: lookup.example || undefined,
        exampleZh: lookup.exampleZh || undefined,
        frequency: 4,
        tags: ['阅读划词', '英语一真题'],
        fsrs: {
          stability: 1.0,
          difficultyScore: 5.2,
          nextReviewAt: nowIso,
          reps: 0,
          lapses: 0,
          state: 'new',
        },
      };

      // Adding a new card is not a review. Count it when the learner rates it.
      setState((prev) => ({
        ...prev,
        flashcards: [created, ...prev.flashcards],
      }));

      pushToast({
        kind: 'success',
        title: `已将「${created.front}」加入英语闪卡库`,
        detail: `${created.back.slice(0, 32)}${created.secondaryMeaning ? ` · 熟词僻义：${created.secondaryMeaning}` : ''}`,
      });

      return { added: true, card: created };
    },
    [pushToast]
  );

  const saveDraftAnswer = useCallback(
    (
      questionId: string,
      userAnswer: string | string[],
      imageDataUrl?: string,
      isExamLock = false
    ) => {
      setState((prev) => {
        const target = isExamLock ? prev.examLockQuiz : prev.activeQuiz;
        if (!target) return prev;
        const existing = target.answers[questionId];
        const nextDraft: AnswerRecord = {
          questionId,
          userAnswer,
          imageDataUrl: imageDataUrl !== undefined ? imageDataUrl : existing?.imageDataUrl,
          isCorrect: existing?.isCorrect ?? false,
          score: existing?.score ?? 0,
          aiFeedback: existing?.aiFeedback ?? '',
          answeredAt: new Date().toISOString(),
        };
        const updatedSession: QuizSession = {
          ...target,
          answers: { ...target.answers, [questionId]: nextDraft },
        };
        return isExamLock
          ? { ...prev, examLockQuiz: updatedSession }
          : { ...prev, activeQuiz: updatedSession };
      });
    },
    []
  );

  const submitQuiz = useCallback(
    async (
      answersInput?: QuizSubmissionInput,
      isExamLock = false
    ): Promise<{ session: QuizSession; report: ExamReport | null }> => {
      const current = stateRef.current;
      const targetSession = isExamLock ? current.examLockQuiz : current.activeQuiz;
      if (!targetSession) {
        throw new Error('当前没有进行中的测评会话');
      }

      const submittedAt = new Date().toISOString();
      setIsGrading(true);
      setState((prev) =>
        isExamLock && prev.examLockQuiz
          ? { ...prev, examLockQuiz: { ...prev.examLockQuiz, status: 'grading' } }
          : prev.activeQuiz
            ? { ...prev, activeQuiz: { ...prev.activeQuiz, status: 'grading' } }
            : prev
      );

      try {
        const normalizedInputs: Record<
          string,
          { userAnswer: string | string[]; imageDataUrl?: string }
        > = {};
        for (const question of targetSession.questions) {
          const override = answersInput?.[question.id];
          const draft = targetSession.answers[question.id];
          normalizedInputs[question.id] = {
            userAnswer: override?.userAnswer ?? draft?.userAnswer ?? '',
            imageDataUrl: override?.imageDataUrl ?? draft?.imageDataUrl,
          };
        }

        const gradingSummary = await gradeQuizWithAi(
          targetSession.questions,
          normalizedInputs,
          current.aiConfig,
          targetSession.passThreshold
        );
        const gradedAnswers = gradingSummary.answers;
        const records = Object.values(gradedAnswers);
        const totalQuestions = Math.max(1, targetSession.questions.length);
        const totalScore = gradingSummary.totalScore;
        const correctCount = records.filter((r) => r.isCorrect).length;
        const passed = gradingSummary.passed;
        const durationSeconds = Math.max(
          0,
          Math.round(
            (new Date(submittedAt).getTime() -
              new Date(targetSession.startedAt).getTime()) /
              1000
          )
        );

        let finalAttribution: AiRuntimeAttribution | undefined =
          gradingSummary.attribution;

        const nodeScores = new Map<string, number[]>();
        for (const q of targetSession.questions) {
          const rec = gradedAnswers[q.id];
          if (!rec) continue;
          const arr = nodeScores.get(q.nodeId) ?? [];
          arr.push(rec.score);
          nodeScores.set(q.nodeId, arr);
        }

        const weakNodeIds: string[] = [];
        const updatedNodes = current.nodes.map((node) => {
          const scores = nodeScores.get(node.id);
          if (!scores || scores.length === 0) return node;
          const avg = Math.round(
            scores.reduce((a, b) => a + b, 0) / scores.length
          );
          if (avg < targetSession.passThreshold) {
            weakNodeIds.push(node.id);
          }
          const rating = scoreToFSRSRating(avg);
          return {
            ...node,
            mastery: updateNodeMastery(node.mastery, avg, rating),
            fsrs: updateFSRSState(node.fsrs, rating),
          };
        });

        const nextMistakes = [...current.mistakes];
        for (const q of targetSession.questions) {
          const rec = gradedAnswers[q.id];
          if (!rec) continue;
          const existingIdx = nextMistakes.findIndex((m) => m.questionId === q.id);

          if (!rec.isCorrect) {
            const nextReview = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
            const resolvedTag =
              rec.errorTag || errorReasonToTag(rec.errorReason, q.subjectKind);
            const inferredReason = inferMistakeReasonTag(
              {
                errorTag: resolvedTag,
                aiDiagnosis: rec.aiFeedback,
                wrongAnswer: rec.userAnswer,
                courseId: q.courseId,
              },
              q
            );
            if (existingIdx >= 0) {
              nextMistakes[existingIdx] = {
                ...nextMistakes[existingIdx],
                wrongAnswer: rec.userAnswer,
                errorTag: resolvedTag,
                reasonTag: nextMistakes[existingIdx].reasonTag ?? inferredReason,
                aiDiagnosis: rec.aiFeedback,
                wrongCount: nextMistakes[existingIdx].wrongCount + 1,
                resolved: false,
                lastWrongAt: submittedAt,
                nextReviewAt: nextReview,
              };
            } else {
              nextMistakes.unshift({
                id: makeId('mistake'),
                questionId: q.id,
                courseId: q.courseId,
                nodeId: q.nodeId,
                wrongAnswer: rec.userAnswer,
                errorTag: resolvedTag,
                reasonTag: inferredReason,
                aiDiagnosis: rec.aiFeedback,
                wrongCount: 1,
                resolved: false,
                lastWrongAt: submittedAt,
                nextReviewAt: nextReview,
              });
            }
          } else if (existingIdx >= 0 && rec.score >= 85) {
            nextMistakes[existingIdx] = {
              ...nextMistakes[existingIdx],
              resolved: true,
            };
          }
        }

        let generatedReport: ExamReport | null = null;
        if (!isExamLock) {
          const courseBreakdown: CourseBreakdownItem[] = [];
          const courseGroup = new Map<
            string,
            { total: number; correct: number; scoreSum: number }
          >();
          for (const q of targetSession.questions) {
            const rec = gradedAnswers[q.id];
            const entry = courseGroup.get(q.courseId) ?? {
              total: 0,
              correct: 0,
              scoreSum: 0,
            };
            entry.total += 1;
            if (rec?.isCorrect) entry.correct += 1;
            entry.scoreSum += rec?.score ?? 0;
            courseGroup.set(q.courseId, entry);
          }

          for (const [cId, agg] of courseGroup.entries()) {
            const course = current.courses.find((c) => c.id === cId);
            courseBreakdown.push({
              courseId: cId,
              courseName: course?.shortName || '自选课程',
              score: Math.round(agg.scoreSum / Math.max(1, agg.total)),
              total: agg.total,
              correct: agg.correct,
            });
          }

          const draftReport: Omit<ExamReport, 'aiSummary' | 'planAdjustments'> = {
            id: makeId('report'),
            mode: targetSession.mode,
            title: targetSession.title,
            date: formatDateKey(),
            createdAt: submittedAt,
            totalQuestions,
            correctCount,
            score: totalScore,
            passed,
            passThreshold: targetSession.passThreshold,
            durationSeconds,
            courseBreakdown,
            weakNodeIds: Array.from(new Set(weakNodeIds)),
          };

          const summaryRes = await generateExamSummaryWithAttribution(
            draftReport,
            updatedNodes,
            current.courses,
            current.aiConfig
          );

          if (!finalAttribution?.isLiveExternal && summaryRes.attribution.isLiveExternal) {
            finalAttribution = summaryRes.attribution;
          } else if (
            !finalAttribution?.isLiveExternal &&
            !finalAttribution?.fallbackReason &&
            summaryRes.attribution.fallbackReason
          ) {
            finalAttribution = summaryRes.attribution;
          }

          generatedReport = {
            ...draftReport,
            aiSummary: summaryRes.summary,
            planAdjustments: [],
            attribution: finalAttribution,
          };
        }

        const completedSession: QuizSession = {
          ...targetSession,
          answers: gradedAnswers,
          submittedAt,
          totalScore,
          passed,
          status: 'completed',
          attribution: finalAttribution,
        };

        const tKey = formatDateKey();

        setState((prev) => {
          const nextTasks = targetSession.taskId
            ? prev.tasks.map((t) =>
                t.id === targetSession.taskId
                  ? {
                      ...t,
                      status: passed ? ('completed' as const) : t.status,
                      completedAt: passed ? submittedAt : t.completedAt,
                      quizPassed: passed,
                      quizScore: totalScore,
                      actualMinutes: passed
                        ? Math.max(t.actualMinutes, t.plannedMinutes)
                        : t.actualMinutes,
                    }
                  : t
              )
            : prev.tasks;

          const completedTodayCount = nextTasks.filter(
            (t) => t.date === tKey && t.status === 'completed'
          ).length;

          const nextStats = upsertDailyStat(
            prev.dailyStats,
            tKey,
            {
              targetMinutes: prev.supervision.dailyBudgetMinutes,
              tasksPlanned: nextTasks.filter((t) => t.date === tKey).length,
            },
            (d) => ({
              ...d,
              tasksCompleted: completedTodayCount,
              quizAvgScore:
                d.quizAvgScore !== null
                  ? Math.round((d.quizAvgScore + totalScore) / 2)
                  : totalScore,
              masteryDelta: d.masteryDelta + (passed ? 2 : 0),
            })
          );

          const nextHeatmap = patchHeatmapDay(prev.heatmapHistory, tKey, {
            quizzesDone: 1,
            setTasksDone: completedTodayCount,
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
            nodes: updatedNodes,
            mistakes: nextMistakes,
            tasks: nextTasks,
            dailyStats: nextStats,
            heatmapHistory: nextHeatmap,
            dailyContract:
              prev.dailyContract.lastEveningCompletedDate === tKey
                ? prev.dailyContract
                : {
                    ...prev.dailyContract,
                    lastEveningCompletedDate: tKey,
                  },
            examReports: generatedReport
              ? [generatedReport, ...prev.examReports].slice(0, 30)
              : prev.examReports,
            activeQuiz: isExamLock ? prev.activeQuiz : completedSession,
            examLockQuiz: isExamLock ? completedSession : prev.examLockQuiz,
            aiConfig: applyAiAttributionToConfig(prev.aiConfig, finalAttribution),
            lastAiAttribution: finalAttribution ?? prev.lastAiAttribution,
          };
        });

        if (!isExamLock) {
          pushToast({
            kind: passed ? 'success' : 'warning',
            title: passed
              ? `测评达标 · ${totalScore} 分！`
              : `测评完成 · ${totalScore} 分（未达 ${targetSession.passThreshold} 分线）`,
            detail: passed
              ? 'FSRS 记忆稳定度与 28 考研掌握度已自动更新。'
              : '错题已打标归档至错题本，建议一键根据薄弱点重排复习计划。',
          });
        }

        return { session: completedSession, report: generatedReport };
      } finally {
        setIsGrading(false);
      }
    },
    [pushToast]
  );

  const closeActiveQuiz = useCallback((id: string) => {
    setState((prev) => prev.activeQuiz?.id === id ? { ...prev, activeQuiz: null } : prev);
  }, [setState]);

  // ============================================================================
  // v2.4.0 Full 3-Hour Kaoyan Mock Exam Actions
  // ============================================================================

  const updateFullMockDraft = useCallback((
    id: string, update: (draft: FullMockDraft) => FullMockDraft
  ) => {
    const now = Date.now();
    setState((prev) => {
      const draft = prev.fullMockDraft;
      if (!draft || draft.paper.id !== id || !remainingMockMs(draft, now)) return prev;
      return { ...prev, fullMockDraft: update(draft) };
    });
  }, [setState]);

  const startFullMockExam = useCallback(
    (subject: FullMockSubject): FullMockExamPaper | null => {
      const current = stateRef.current;
      const draft = current.fullMockDraft;
      if (isGrading) return null;
      if (draft?.paper.subject === subject) {
        setActiveFullMock(draft.paper);
        setExamSubTab('full_mock');
        return draft.paper;
      }
      if (draft && !window.confirm(
        `《${draft.paper.title}》还没交卷。确定放弃该模考及全部答案，重新开考吗？取消可保留原卷。`
      )) return null;
      const paper = assembleFullMockExam(subject, current.questions, current.nodes);
      const fullMockDraft = createMockDraft(paper, current.profileMode);
      setState((prev) => ({ ...prev, fullMockDraft }));
      setActiveFullMock(paper);
      setLastFullMockGradedAnswers({});
      pushToast({
        kind: 'info',
        title: `已开启 ${paper.examWindowLabel} 全真模拟考场`,
        detail: `${paper.title} · 共 ${paper.questions.length} 题（南大复试线 ${paper.passLine} / 稳进线 ${paper.safeLine}）`,
      });
      return paper;
    },
    [isGrading, pushToast, setExamSubTab, setState, stateRef]
  );

  const closeFullMockExam = useCallback(() => {
    const draft = stateRef.current.fullMockDraft;
    if (draft && 'deadline' in draft.clock) {
      const now = Date.now();
      updateFullMockDraft(draft.paper.id, (d) => toggleMockClock(d, now));
    }
    clearMockState();
  }, [clearMockState, stateRef, updateFullMockDraft]);

  const discardFullMockDraft = useCallback(() => {
    const draft = stateRef.current.fullMockDraft;
    if (!draft || isGrading || !window.confirm(
      `确定放弃《${draft.paper.title}》吗？全部答案、图片和标记将被清除，不计成绩。`
    )) return;
    setState((prev) => prev.fullMockDraft?.paper.id === draft.paper.id
      ? { ...prev, fullMockDraft: undefined } : prev);
    clearMockState();
  }, [clearMockState, isGrading, setState, stateRef]);

  const submitFullMockExam = useCallback(
    async (
      answersInput: QuizSubmissionInput,
      durationUsedMinutes: number
    ): Promise<FullMockExamReport> => {
      const paper = activeFullMockRef.current;
      if (!paper || stateRef.current.fullMockDraft?.paper.id !== paper.id) {
        throw new Error('当前没有进行中的 3 小时全真模拟考试');
      }

      const current = stateRef.current;
      setIsGrading(true);

      try {
        const normalizedInputs: Record<
          string,
          { userAnswer: string | string[]; imageDataUrl?: string }
        > = {};
        for (const question of paper.questions) {
          const entry = answersInput?.[question.id];
          if (entry && typeof entry === 'object' && 'userAnswer' in entry) {
            normalizedInputs[question.id] = {
              userAnswer: entry.userAnswer ?? '',
              imageDataUrl: entry.imageDataUrl,
            };
          } else {
            normalizedInputs[question.id] = {
              userAnswer: '',
            };
          }
        }

        const passPct = Math.round(
          (paper.passLine / Math.max(1, paper.maxScore)) * 100
        );
        const gradingSummary = await gradeQuizWithAi(
          paper.questions,
          normalizedInputs,
          current.aiConfig,
          passPct
        );
        const gradedAnswers = gradingSummary.answers;
        const finalAttribution = gradingSummary.attribution;
        const submittedAt = new Date().toISOString();

        if (stateRef.current.fullMockDraft?.paper.id !== paper.id) {
          throw new Error('考卷已切换，本次批改未写入当前档案');
        }
        setLastFullMockGradedAnswers(gradedAnswers);

        const nodeScores = new Map<string, number[]>();
        for (const q of paper.questions) {
          const rec = gradedAnswers[q.id];
          if (!rec) continue;
          const arr = nodeScores.get(q.nodeId) ?? [];
          arr.push(rec.score);
          nodeScores.set(q.nodeId, arr);
        }

        const updatedNodes = current.nodes.map((node) => {
          const scores = nodeScores.get(node.id);
          if (!scores || scores.length === 0) return node;
          const avg = Math.round(
            scores.reduce((a, b) => a + b, 0) / scores.length
          );
          const rating = scoreToFSRSRating(avg);
          return {
            ...node,
            mastery: updateNodeMastery(node.mastery, avg, rating),
            fsrs: updateFSRSState(node.fsrs, rating),
          };
        });

        const nextMistakes = [...current.mistakes];
        for (const q of paper.questions) {
          const rec = gradedAnswers[q.id];
          if (!rec) continue;
          const existingIdx = nextMistakes.findIndex((m) => m.questionId === q.id);

          if (!rec.isCorrect) {
            const nextReview = new Date(
              Date.now() + 24 * 60 * 60 * 1000
            ).toISOString();
            const resolvedTag =
              rec.errorTag || errorReasonToTag(rec.errorReason, q.subjectKind);
            const inferredReason = inferMistakeReasonTag(
              {
                errorTag: resolvedTag,
                aiDiagnosis: rec.aiFeedback,
                wrongAnswer: rec.userAnswer,
                courseId: q.courseId,
              },
              q
            );
            if (existingIdx >= 0) {
              nextMistakes[existingIdx] = {
                ...nextMistakes[existingIdx],
                wrongAnswer: rec.userAnswer,
                errorTag: resolvedTag,
                reasonTag: nextMistakes[existingIdx].reasonTag ?? inferredReason,
                aiDiagnosis: rec.aiFeedback,
                wrongCount: nextMistakes[existingIdx].wrongCount + 1,
                resolved: false,
                lastWrongAt: submittedAt,
                nextReviewAt: nextReview,
              };
            } else {
              nextMistakes.unshift({
                id: makeId('mistake'),
                questionId: q.id,
                courseId: q.courseId,
                nodeId: q.nodeId,
                wrongAnswer: rec.userAnswer,
                errorTag: resolvedTag,
                reasonTag: inferredReason,
                aiDiagnosis: rec.aiFeedback,
                wrongCount: 1,
                resolved: false,
                lastWrongAt: submittedAt,
                nextReviewAt: nextReview,
              });
            }
          } else if (existingIdx >= 0 && rec.score >= 85) {
            nextMistakes[existingIdx] = {
              ...nextMistakes[existingIdx],
              resolved: true,
            };
          }
        }

        const safeDurationMinutes = Math.max(
          1,
          Math.min(paper.durationMinutes, Math.round(durationUsedMinutes || 1))
        );
        const report = buildFullMockExamReport(
          paper,
          gradedAnswers,
          updatedNodes,
          safeDurationMinutes
        );

        const tKey = formatDateKey();
        const scaledPct = Math.round(
          (report.scaledScore / Math.max(1, report.maxScore)) * 100
        );
        const passedNju = report.scaledScore >= report.passLine;

        setState((prev) => {
          if (prev.fullMockDraft?.paper.id !== paper.id) return prev;
          const nextHeatmap = patchHeatmapDay(prev.heatmapHistory, tKey, {
            quizzesDone: 1,
            focusMinutes: safeDurationMinutes,
          });
          const nextStats = upsertDailyStat(
            prev.dailyStats,
            tKey,
            {
              targetMinutes: prev.supervision.dailyBudgetMinutes,
              tasksPlanned: prev.tasks.filter((t) => t.date === tKey).length,
            },
            (d) => ({
              ...d,
              focusMinutes: d.focusMinutes + safeDurationMinutes,
              quizAvgScore:
                d.quizAvgScore !== null
                  ? Math.round((d.quizAvgScore + scaledPct) / 2)
                  : scaledPct,
              masteryDelta: d.masteryDelta + (passedNju ? 3 : 1),
            })
          );
          const nextProfile = updateStreakOnActivity(
            prev.studentProfile,
            prev.heatmapHistory,
            nextHeatmap,
            tKey
          );

          return {
            ...prev,
            studentProfile: nextProfile,
            nodes: updatedNodes,
            mistakes: nextMistakes,
            dailyStats: nextStats,
            heatmapHistory: nextHeatmap,
            fullMockReports: [report, ...prev.fullMockReports].slice(0, 30),
            fullMockDraft: undefined,
            dailyContract:
              prev.dailyContract.lastEveningCompletedDate === tKey
                ? prev.dailyContract
                : {
                    ...prev.dailyContract,
                    lastEveningCompletedDate: tKey,
                  },
            aiConfig: applyAiAttributionToConfig(prev.aiConfig, finalAttribution),
            lastAiAttribution: finalAttribution ?? prev.lastAiAttribution,
          };
        });

        pushToast({
          kind:
            report.scaledScore >= report.safeLine
              ? 'success'
              : passedNju
                ? 'info'
                : 'warning',
          title: `全真模拟折算得分：${report.scaledScore} / ${report.maxScore}`,
          detail:
            report.scaledScore >= report.safeLine
              ? `已突破南京大学生物学稳进线（${report.safeLine} 分）！错题与热力图已同步归档。`
              : passedNju
                ? `已过南大复试线（${report.passLine} 分），距稳进线（${report.safeLine} 分）差 ${(report.safeLine - report.scaledScore).toFixed(1)} 分。`
                : `距南大复试线（${report.passLine} 分）差 ${(report.passLine - report.scaledScore).toFixed(1)} 分，已生成 Top-3 提分专题与错题记录。`,
        });

        return report;
      } finally {
        setIsGrading(false);
      }
    },
    [pushToast]
  );

  const markMistakeResolved = useCallback((mistakeId: string, resolved = true) => {
    setState((prev) => ({
      ...prev,
      mistakes: prev.mistakes.map((m) =>
        m.id === mistakeId ? { ...m, resolved } : m
      ),
    }));
  }, []);

  const updateMistakeReasonTag = useCallback(
    (mistakeId: string, reasonTag: MistakeReasonTag) => {
      setState((prev) => ({
        ...prev,
        mistakes: prev.mistakes.map((m) =>
          m.id === mistakeId ? { ...m, reasonTag } : m
        ),
      }));
      const meta = MISTAKE_REASON_META[reasonTag];
      pushToast({
        kind: 'info',
        title: `错题基因已归类为「${meta.label}」`,
        detail: meta.prescription,
      });
    },
    [pushToast]
  );

  const reviewMistakeFsrs = useCallback(
    (mistakeId: string, rating: FSRSRating) => {
      const target = stateRef.current.mistakes.find((m) => m.id === mistakeId);
      if (!target) return;
      const schedule = computeNextMistakeSchedule(target, rating);

      setState((prev) => ({
        ...prev,
        mistakes: prev.mistakes.map((m) =>
          m.id === mistakeId
            ? {
                ...m,
                fsrsStage: schedule.fsrsStage,
                nextReviewAt: schedule.nextReviewAt,
                lastReviewedAt: schedule.lastReviewedAt,
                resolved: rating === 1 ? false : m.resolved,
              }
            : m
        ),
      }));

      pushToast({
        kind: rating >= 3 ? 'success' : 'info',
        title: `错题 FSRS 复刷已排期（${schedule.label} · ${schedule.intervalDays} 天后）`,
        detail: `已推进至 FSRS 第 ${schedule.fsrsStage} 阶，到期后将在「今日到期复刷错题」中自动提醒。`,
      });
    },
    [pushToast, setState, stateRef]
  );

  const recordMistakeVariantPass = useCallback(
    (mistakeId: string, passedDelta = 1) => {
      const target = stateRef.current.mistakes.find((m) => m.id === mistakeId);
      if (!target) return;
      const increment = Math.max(1, Math.round(Number(passedDelta) || 1));
      const prevCount =
        typeof target.variantPassedCount === 'number' &&
        Number.isFinite(target.variantPassedCount) &&
        target.variantPassedCount >= 0
          ? Math.floor(target.variantPassedCount)
          : 0;
      const nextPassedCount = prevCount + increment;
      const reachedClear = nextPassedCount >= MISTAKE_VARIANT_CLEAR_THRESHOLD;
      const schedule = computeNextMistakeSchedule(
        target,
        reachedClear ? 4 : 3
      );
      const tKey = formatDateKey();

      setState((prev) => ({
        ...prev,
        ...(reachedClear ? recordQuizActivity(prev, tKey) : {}),
        mistakes: prev.mistakes.map((m) =>
          m.id === mistakeId
            ? {
                ...m,
                variantPassedCount: nextPassedCount,
                fsrsStage: schedule.fsrsStage,
                nextReviewAt: schedule.nextReviewAt,
                lastReviewedAt: schedule.lastReviewedAt,
                resolved: reachedClear ? true : m.resolved,
              }
            : m
        ),
      }));

      pushToast({
        kind: 'success',
        title: reachedClear
          ? `变式通关 · 错题已真清零归档（累计通过 ${nextPassedCount} 题）`
          : `已记录变式通关进度（${nextPassedCount}/${MISTAKE_VARIANT_CLEAR_THRESHOLD}）`,
        detail: reachedClear
          ? `FSRS 已推进至第 ${schedule.fsrsStage} 阶（21 天长效检验），举一反三验收完成。`
          : `再攻克 ${MISTAKE_VARIANT_CLEAR_THRESHOLD - nextPassedCount} 道同考点变式题即可彻底清零该错题。`,
      });
    },
    [pushToast, setState, stateRef]
  );

  // ============================================================================
  // v3.2.0 NJU Biology AI Voice Re-Exam Interview Simulator Records
  // ============================================================================

  const saveInterviewRecord = useCallback(
    (record: InterviewSessionRecord) => {
      if (!record || !record.id) return;
      const tKey = formatDateKey();
      setState((prev) => {
        const existing = Array.isArray(prev.interviewRecords)
          ? prev.interviewRecords
          : [];
        const deduped = existing.filter((item) => item.id !== record.id);
        const nextRecords = [record, ...deduped].slice(0, 50);
        return {
          ...prev,
          ...recordQuizActivity(prev, tKey),
          interviewRecords: nextRecords,
          aiConfig: applyAiAttributionToConfig(
            prev.aiConfig,
            record.scorecard?.attribution
          ),
          lastAiAttribution:
            record.scorecard?.attribution ?? prev.lastAiAttribution,
        };
      });
      pushToast({
        kind: 'success',
        title: `已归档南大复试模拟记录（${record.scorecard.grade} · ${record.scorecard.overallScore} 分）`,
        detail: `${record.trackTitle} · 可随时在历史复试复盘中查看评分单与逐句润色建议。`,
      });
    },
    [pushToast, setState]
  );

  const deleteInterviewRecord = useCallback(
    (id: string) => {
      if (!id) return;
      setState((prev) => ({
        ...prev,
        interviewRecords: (prev.interviewRecords || []).filter(
          (item) => item.id !== id
        ),
      }));
      pushToast({
        kind: 'info',
        title: '已删除该条复试模拟记录',
      });
    },
    [pushToast, setState]
  );

  return useMemo(
    () => ({
      isGrading,
      isIngestingPaperMistake,
      activeFullMock,
      lastFullMockGradedAnswers,
      clearMockState,
      prepareQuizLaunch,
      startReviewQuiz,
      startAfterClassQuiz,
      completeTaskAndStartQuiz,
      startExam,
      startMistakeDrill,
      startMistakeSurgeryQuiz,
      ingestPaperMistake,
      startVariantQuestionsQuiz,
      importQuestionsBatch,
      startSourceTagQuiz,
      startCustomPaperQuiz,
      lookupReadingWord,
      saveWordLookupToFlashcards,
      saveDraftAnswer,
      submitQuiz,
      closeActiveQuiz,
      startFullMockExam,
      updateFullMockDraft,
      discardFullMockDraft,
      closeFullMockExam,
      submitFullMockExam,
      markMistakeResolved,
      updateMistakeReasonTag,
      reviewMistakeFsrs,
      recordMistakeVariantPass,
      saveInterviewRecord,
      deleteInterviewRecord,
    }),
    [
      isGrading,
      isIngestingPaperMistake,
      activeFullMock,
      lastFullMockGradedAnswers,
      clearMockState,
      prepareQuizLaunch,
      startReviewQuiz,
      startAfterClassQuiz,
      completeTaskAndStartQuiz,
      startExam,
      startMistakeDrill,
      startMistakeSurgeryQuiz,
      ingestPaperMistake,
      startVariantQuestionsQuiz,
      importQuestionsBatch,
      startSourceTagQuiz,
      startCustomPaperQuiz,
      lookupReadingWord,
      saveWordLookupToFlashcards,
      saveDraftAnswer,
      submitQuiz,
      closeActiveQuiz,
      startFullMockExam,
      updateFullMockDraft,
      discardFullMockDraft,
      closeFullMockExam,
      submitFullMockExam,
      markMistakeResolved,
      updateMistakeReasonTag,
      reviewMistakeFsrs,
      recordMistakeVariantPass,
      saveInterviewRecord,
      deleteInterviewRecord,
    ]
  );
}
