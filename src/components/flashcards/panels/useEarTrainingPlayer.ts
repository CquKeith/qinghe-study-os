import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FlashcardItem } from '../../../types';
import {
  cleanTextForSpeech,
  parseMathPrompt,
  splitMathBack,
} from './flashcardHelpers';
import type { EarPlaySpeed, SpeechAccent } from './types';

export interface UseEarTrainingPlayerOptions {
  accent: SpeechAccent;
  activeDeckCards: FlashcardItem[];
  cardById: Map<string, FlashcardItem>;
  validQueueIds: string[];
  pinnedCardId: string | null;
  pushToast: (toast: {
    kind: 'info' | 'warning' | 'success' | 'danger';
    title: string;
    detail?: string;
  }) => void;
  flashFeedback: (message: string) => void;
  onInitPracticePlaylist: (playlistIds: string[]) => void;
  onPrepareEarStart: () => void;
  onFocusPlaylistCard: (reorderedQueue: string[]) => void;
  onSetFlipped: (flipped: boolean) => void;
}

export function useEarTrainingPlayer({
  accent,
  activeDeckCards,
  cardById,
  validQueueIds,
  pinnedCardId,
  pushToast,
  flashFeedback,
  onInitPracticePlaylist,
  onPrepareEarStart,
  onFocusPlaylistCard,
  onSetFlipped,
}: UseEarTrainingPlayerOptions) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [earModeActive, setEarModeActive] = useState(false);
  const [earPaused, setEarPaused] = useState(false);
  const [earSpeed, setEarSpeed] = useState<EarPlaySpeed>(1.0);
  const [earLoop, setEarLoop] = useState(true);
  const [earPhaseLabel, setEarPhaseLabel] = useState('');
  const [earProgressText, setEarProgressText] = useState('');

  const earRunIdRef = useRef(0);
  const earTimersRef = useRef<Set<number>>(new Set());
  const earPausedRef = useRef(false);
  const earSpeedRef = useRef<EarPlaySpeed>(1.0);
  const earLoopRef = useRef(true);
  const earAccentRef = useRef<SpeechAccent>('en-GB');
  const earResumeWaitersRef = useRef<Array<() => void>>([]);

  earPausedRef.current = earPaused;
  earSpeedRef.current = earSpeed;
  earLoopRef.current = earLoop;
  earAccentRef.current = accent;

  const speechSupported = useMemo(
    () =>
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined',
    []
  );

  const stopSpeaking = useCallback(() => {
    if (speechSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser speech synthesis cancel exceptions
      }
    }
    setIsSpeaking(false);
  }, [speechSupported]);

  const stopEarMode = useCallback(() => {
    earRunIdRef.current += 1;
    earTimersRef.current.forEach((timerId) => {
      window.clearTimeout(timerId);
    });
    earTimersRef.current.clear();

    const waiters = earResumeWaitersRef.current.splice(0);
    waiters.forEach((resolve) => resolve());

    stopSpeaking();
    setEarModeActive(false);
    setEarPaused(false);
    setEarPhaseLabel('');
    setEarProgressText('');
  }, [stopSpeaking]);

  useEffect(() => {
    return () => {
      stopEarMode();
    };
  }, [stopEarMode]);

  const speakText = useCallback(
    (text: string, customAccent?: SpeechAccent | 'zh-CN') => {
      const cleaned = text.trim();
      if (!cleaned) return;
      if (!speechSupported) {
        pushToast({
          kind: 'warning',
          title: '当前环境不支持浏览器语音朗读',
          detail: '请使用 Chrome / Edge / Electron 桌面版以启用 Web Speech 真人发音。',
        });
        return;
      }

      if (earModeActive) {
        stopEarMode();
      }

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(cleaned);
        const targetLang = customAccent ?? accent;
        utterance.lang = targetLang;
        utterance.rate = targetLang === 'zh-CN' ? 1.0 : cleaned.includes(' ') ? 0.96 : 0.9;
        utterance.pitch = 1.0;

        const voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
          const exactVoice =
            voices.find(
              (v) => v.lang.toLowerCase() === targetLang.toLowerCase() && v.localService
            ) ??
            voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ??
            voices.find((v) =>
              v.lang.toLowerCase().startsWith(targetLang.slice(0, 2).toLowerCase())
            );
          if (exactVoice) {
            utterance.voice = exactVoice;
          }
        }

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);

        setIsSpeaking(true);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
        pushToast({
          kind: 'warning',
          title: '语音朗读启动失败',
          detail: '系统语音引擎暂时不可用，请稍后重试。',
        });
      }
    },
    [accent, earModeActive, pushToast, speechSupported, stopEarMode]
  );

  const waitIfEarPaused = useCallback((runId: number): Promise<boolean> => {
    if (earRunIdRef.current !== runId) return Promise.resolve(false);
    if (!earPausedRef.current) return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      earResumeWaitersRef.current.push(() => {
        resolve(earRunIdRef.current === runId);
      });
    });
  }, []);

  const waitEarDuration = useCallback(
    async (runId: number, totalMs: number): Promise<boolean> => {
      let remaining = totalMs;
      while (remaining > 0) {
        const alive = await waitIfEarPaused(runId);
        if (!alive || earRunIdRef.current !== runId) return false;
        const slice = Math.min(200, remaining);
        await new Promise<void>((resolve) => {
          const timerId = window.setTimeout(() => {
            earTimersRef.current.delete(timerId);
            resolve();
          }, slice);
          earTimersRef.current.add(timerId);
        });
        if (earRunIdRef.current !== runId) return false;
        if (!earPausedRef.current) {
          remaining -= slice;
        }
      }
      return earRunIdRef.current === runId;
    },
    [waitIfEarPaused]
  );

  const speakEarUtterance = useCallback(
    async (
      runId: number,
      rawText: string,
      targetLang: 'en-GB' | 'en-US' | 'zh-CN'
    ): Promise<boolean> => {
      const cleaned = cleanTextForSpeech(rawText);
      if (!cleaned) return earRunIdRef.current === runId;

      const aliveBefore = await waitIfEarPaused(runId);
      if (!aliveBefore || earRunIdRef.current !== runId) return false;
      if (!speechSupported) return false;

      return new Promise<boolean>((resolve) => {
        let settled = false;
        let fallbackTimer: number | null = null;

        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          if (fallbackTimer !== null) {
            window.clearTimeout(fallbackTimer);
            earTimersRef.current.delete(fallbackTimer);
          }
          setIsSpeaking(false);
          resolve(ok && earRunIdRef.current === runId);
        };

        try {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(cleaned);
          utterance.lang = targetLang;
          utterance.rate = earSpeedRef.current;
          utterance.pitch = 1.0;

          const voices = window.speechSynthesis.getVoices();
          if (voices.length > 0) {
            const lowerTarget = targetLang.toLowerCase();
            const langPrefix = lowerTarget.slice(0, 2);
            const matchedVoice =
              voices.find(
                (v) => v.lang.toLowerCase() === lowerTarget && v.localService
              ) ??
              voices.find((v) => v.lang.toLowerCase() === lowerTarget) ??
              voices.find(
                (v) =>
                  v.lang.toLowerCase().startsWith(langPrefix) && v.localService
              ) ??
              voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
            if (matchedVoice) {
              utterance.voice = matchedVoice;
            }
          }

          utterance.onstart = () => {
            if (earRunIdRef.current === runId) {
              setIsSpeaking(true);
            }
          };
          utterance.onend = () => finish(true);
          utterance.onerror = () => finish(true);

          const maxWaitMs = Math.max(
            4500,
            Math.min(26000, Math.round((cleaned.length * 420) / earSpeedRef.current))
          );
          fallbackTimer = window.setTimeout(() => {
            finish(true);
          }, maxWaitMs);
          earTimersRef.current.add(fallbackTimer);

          setIsSpeaking(true);
          window.speechSynthesis.speak(utterance);
        } catch {
          finish(false);
        }
      });
    },
    [speechSupported, waitIfEarPaused]
  );

  const toggleEarPause = useCallback(() => {
    if (!earModeActive) return;
    if (earPausedRef.current) {
      earPausedRef.current = false;
      setEarPaused(false);
      const waiters = earResumeWaitersRef.current.splice(0);
      waiters.forEach((resolve) => resolve());
    } else {
      earPausedRef.current = true;
      setEarPaused(true);
      stopSpeaking();
    }
  }, [earModeActive, stopSpeaking]);

  const startEarMode = useCallback(() => {
    if (!speechSupported) {
      pushToast({
        kind: 'warning',
        title: '当前环境不支持语音合成',
        detail: '请在 Chrome / Edge / Electron 桌面版中使用磨耳朵自动连播模式。',
      });
      return;
    }

    let playlistIds: string[] = [];
    if (validQueueIds.length > 0) {
      playlistIds = [...validQueueIds];
      if (
        pinnedCardId &&
        cardById.has(pinnedCardId) &&
        !playlistIds.includes(pinnedCardId)
      ) {
        playlistIds.unshift(pinnedCardId);
      }
    } else if (activeDeckCards.length > 0) {
      playlistIds = activeDeckCards.map((c) => c.id);
      onInitPracticePlaylist(playlistIds);
    }

    if (playlistIds.length === 0) {
      pushToast({
        kind: 'info',
        title: '当前卡组暂无可连播闪卡',
        detail: '请切换到含词卡的卡组，或先新建自定义闪卡。',
      });
      return;
    }

    stopEarMode();
    onPrepareEarStart();
    const runId = earRunIdRef.current + 1;
    earRunIdRef.current = runId;
    earPausedRef.current = false;
    setEarModeActive(true);
    setEarPaused(false);

    void (async () => {
      let cursor = 0;

      while (earRunIdRef.current === runId) {
        const cardId = playlistIds[cursor];
        const card = cardById.get(cardId);
        if (!card) {
          cursor += 1;
          if (cursor >= playlistIds.length) {
            if (earLoopRef.current) {
              cursor = 0;
              continue;
            }
            break;
          }
          continue;
        }

        onFocusPlaylistCard([
          ...playlistIds.slice(cursor),
          ...playlistIds.slice(0, cursor),
        ]);
        onSetFlipped(false);
        setEarProgressText(`第 ${cursor + 1} / ${playlistIds.length} 张`);

        if (!(await waitEarDuration(runId, 220))) break;

        if (card.deck === 'english_vocab') {
          setEarPhaseLabel('英文领读 (1/2)');
          if (!(await speakEarUtterance(runId, card.front, earAccentRef.current))) {
            break;
          }
          if (!(await waitEarDuration(runId, 380))) break;

          setEarPhaseLabel('英文复读 (2/2)');
          if (!(await speakEarUtterance(runId, card.front, earAccentRef.current))) {
            break;
          }

          setEarPhaseLabel('脑中检索释义 (1.6s)…');
          if (!(await waitEarDuration(runId, 1600))) break;

          onSetFlipped(true);
          if (!(await waitEarDuration(runId, 260))) break;

          const zhMeaning = card.secondaryMeaning
            ? `${card.back}。熟词僻义：${card.secondaryMeaning}`
            : card.back;
          setEarPhaseLabel('中文释义 & 熟词僻义');
          if (!(await speakEarUtterance(runId, zhMeaning, 'zh-CN'))) {
            break;
          }

          setEarPhaseLabel('记忆沉淀，准备切下一张…');
          if (!(await waitEarDuration(runId, 1800))) break;
        } else if (card.deck === 'bio_term') {
          setEarPhaseLabel('朗读生物学术语');
          if (!(await speakEarUtterance(runId, card.front, 'zh-CN'))) break;

          setEarPhaseLabel('脑中回忆定义 (1.6s)…');
          if (!(await waitEarDuration(runId, 1600))) break;

          onSetFlipped(true);
          if (!(await waitEarDuration(runId, 260))) break;

          setEarPhaseLabel('朗读核心定义与原理');
          if (!(await speakEarUtterance(runId, card.back, 'zh-CN'))) break;

          setEarPhaseLabel('记忆沉淀，准备切下一张…');
          if (!(await waitEarDuration(runId, 1800))) break;
        } else {
          const frontSpeech =
            card.deck === 'math_formula'
              ? parseMathPrompt(card.front).title
              : card.front;
          const isPureEnglishFront = /^[A-Za-z0-9\s,'"-]+$/.test(
            frontSpeech.trim()
          );

          setEarPhaseLabel(
            card.deck === 'math_formula' ? '朗读公式定理名称' : '朗读闪卡正面'
          );
          if (
            !(await speakEarUtterance(
              runId,
              frontSpeech,
              isPureEnglishFront ? earAccentRef.current : 'zh-CN'
            ))
          ) {
            break;
          }

          setEarPhaseLabel('脑中默写条件 (1.6s)…');
          if (!(await waitEarDuration(runId, 1600))) break;

          onSetFlipped(true);
          if (!(await waitEarDuration(runId, 260))) break;

          const backSpeech =
            card.deck === 'math_formula'
              ? splitMathBack(card.back).core
              : card.back;
          setEarPhaseLabel('朗读背面核心解析');
          if (!(await speakEarUtterance(runId, backSpeech, 'zh-CN'))) break;

          setEarPhaseLabel('记忆沉淀，准备切下一张…');
          if (!(await waitEarDuration(runId, 1800))) break;
        }

        cursor += 1;
        if (cursor >= playlistIds.length) {
          if (earLoopRef.current) {
            cursor = 0;
          } else {
            break;
          }
        }
      }

      if (earRunIdRef.current === runId) {
        setEarModeActive(false);
        setEarPaused(false);
        setEarPhaseLabel('');
        setEarProgressText('');
        setIsSpeaking(false);
        flashFeedback('磨耳朵自动连播已完成本轮听背');
      }
    })();
  }, [
    activeDeckCards,
    cardById,
    flashFeedback,
    onFocusPlaylistCard,
    onInitPracticePlaylist,
    onPrepareEarStart,
    onSetFlipped,
    pinnedCardId,
    pushToast,
    speakEarUtterance,
    speechSupported,
    stopEarMode,
    validQueueIds,
    waitEarDuration,
  ]);

  return {
    speechSupported,
    isSpeaking,
    earModeActive,
    earPaused,
    earSpeed,
    setEarSpeed,
    earLoop,
    setEarLoop,
    earPhaseLabel,
    earProgressText,
    speakText,
    stopSpeaking,
    startEarMode,
    stopEarMode,
    toggleEarPause,
  };
}
