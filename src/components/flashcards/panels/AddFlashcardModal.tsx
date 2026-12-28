import React, { useCallback, useEffect, useState } from 'react';
import { Check, Plus, X } from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import type { FlashcardDeckKind } from '../../../types';
import { MathText } from '../../common/MathText';
import { DECK_LIST, EMPTY_FORM } from './flashcardHelpers';
import type { CustomCardFormState } from './types';

export interface AddFlashcardModalProps {
  open: boolean;
  initialDeck: FlashcardDeckKind;
  onClose: () => void;
  onCreateCard: (form: CustomCardFormState) => void;
}

export const AddFlashcardModal: React.FC<AddFlashcardModalProps> = ({
  open,
  initialDeck,
  onClose,
  onCreateCard,
}) => {
  const [formState, setFormState] = useState<CustomCardFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setFormState({
        ...EMPTY_FORM,
        deck: initialDeck === 'custom' ? 'custom' : initialDeck,
      });
      setFormError(null);
    }
  }, [initialDeck, open]);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const front = formState.front.trim();
      const back = formState.back.trim();

      if (!front) {
        setFormError('请填写闪卡正面内容（单词、公式名称或生物学术语）。');
        return;
      }
      if (!back) {
        setFormError('请填写闪卡背面核心释义或解析。');
        return;
      }

      onCreateCard(formState);
      setFormError(null);
      setFormState(EMPTY_FORM);
    },
    [formState, onCreateCard]
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-2.5 sm:p-4 backdrop-blur-[2px]"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-flashcard-title"
            className="qh-float-shadow flex max-h-[92vh] sm:max-h-[90vh] w-full max-w-[580px] flex-col overflow-hidden rounded-[16px] border border-[var(--qh-border)] bg-[var(--qh-surface)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="shrink-0 flex items-center justify-between gap-3 border-b border-[var(--qh-border)] px-4 sm:px-5 py-3.5 sm:py-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]">
                  <Plus size={16} weight="bold" />
                </span>
                <div className="min-w-0">
                  <h3
                    id="create-flashcard-title"
                    className="text-sm font-bold text-[var(--qh-ink)]"
                  >
                    新建自定义 FSRS 闪卡
                  </h3>
                  <p className="text-[11px] text-[var(--qh-ink-muted)]">
                    支持 KaTeX 数学公式、音标与考研熟词僻义高亮卡片
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭弹窗"
                className="rounded-[8px] p-1.5 text-[var(--qh-ink-muted)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)]"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <form
              onSubmit={handleSubmit}
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 sm:px-5 py-4">
                {/* Deck Selection */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[var(--qh-ink)]">
                    归属卡组
                  </label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {DECK_LIST.map((d) => {
                      const active = formState.deck === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() =>
                            setFormState((prev) => ({ ...prev, deck: d.id }))
                          }
                          className={`rounded-[9px] border px-2.5 py-2 text-xs font-medium transition ${
                            active
                              ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] font-semibold text-[var(--qh-accent-ink)]'
                              : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                          }`}
                        >
                          {d.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Front */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="fc-front"
                    className="block text-xs font-semibold text-[var(--qh-ink)]"
                  >
                    正面内容（词条 / 公式名 / 术语）
                    <span className="text-[var(--qh-danger)]">*</span>
                  </label>
                  <input
                    id="fc-front"
                    type="text"
                    required
                    value={formState.front}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        front: e.target.value,
                      }))
                    }
                    placeholder={
                      formState.deck === 'english_vocab'
                        ? '例如：compromise'
                        : formState.deck === 'math_formula'
                          ? '例如：泰勒公式带佩亚诺余项展开'
                          : '例如：变构酶（Allosteric Enzyme）或 $K_m$'
                    }
                    className="w-full rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                  />
                </div>

                {/* Optional Phonetic / POS */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="fc-phonetic"
                      className="block text-xs font-semibold text-[var(--qh-ink)]"
                    >
                      音标 / 副标注（选填）
                    </label>
                    <input
                      id="fc-phonetic"
                      type="text"
                      value={formState.phonetic}
                      onChange={(e) =>
                        setFormState((prev) => ({
                          ...prev,
                          phonetic: e.target.value,
                        }))
                      }
                      placeholder="例如：/ˈkɒmprəmaɪz/"
                      className="w-full rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="fc-pos"
                      className="block text-xs font-semibold text-[var(--qh-ink)]"
                    >
                      词性 / 分类标签（选填）
                    </label>
                    <input
                      id="fc-pos"
                      type="text"
                      value={formState.pos}
                      onChange={(e) =>
                        setFormState((prev) => ({
                          ...prev,
                          pos: e.target.value,
                        }))
                      }
                      placeholder="例如：v. / n. 或 生物化学"
                      className="w-full rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Optional Raw LaTeX with Live KaTeX Preview */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="fc-latex"
                    className="block text-xs font-semibold text-[var(--qh-ink)]"
                  >
                    LaTeX 核心公式（选填，无需输入 $$）
                  </label>
                  <input
                    id="fc-latex"
                    type="text"
                    value={formState.latex}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        latex: e.target.value,
                      }))
                    }
                    placeholder="例如：\int_a^b f(x)\,dx = F(b) - F(a)"
                    className="font-mono-num w-full rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                  />
                  {formState.latex.trim() && (
                    <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-3 py-2 text-xs">
                      <span className="text-[10.5px] text-[var(--qh-ink-muted)]">
                        KaTeX 实时预览：
                      </span>
                      <MathText text={`$$${formState.latex.trim()}$$`} />
                    </div>
                  )}
                </div>

                {/* Back (Core Meaning) */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="fc-back"
                    className="block text-xs font-semibold text-[var(--qh-ink)]"
                  >
                    背面核心释义 / 解析
                    <span className="text-[var(--qh-danger)]">*</span>
                  </label>
                  <textarea
                    id="fc-back"
                    rows={3}
                    required
                    value={formState.back}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        back: e.target.value,
                      }))
                    }
                    placeholder="填写核心含义、定理适用条件或名词定义（支持行内 $LaTeX$ 公式）"
                    className="w-full resize-none rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs leading-relaxed text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                  />
                </div>

                {/* Secondary Meaning */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="fc-secondary"
                    className="block text-xs font-semibold text-[var(--qh-warn)]"
                  >
                    真题熟词僻义 / 深度延展（选填，翻面将以琥珀色高亮）
                  </label>
                  <input
                    id="fc-secondary"
                    type="text"
                    value={formState.secondaryMeaning}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        secondaryMeaning: e.target.value,
                      }))
                    }
                    placeholder="例如：真题熟词僻义：v. 损害，危及（系统安全/免疫功能）"
                    className="w-full rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                  />
                </div>

                {/* Mnemonic */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="fc-mnemonic"
                    className="block text-xs font-semibold text-[var(--qh-ink)]"
                  >
                    助记 / 词根词缀 / 易错口诀（选填）
                  </label>
                  <input
                    id="fc-mnemonic"
                    type="text"
                    value={formState.mnemonic}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        mnemonic: e.target.value,
                      }))
                    }
                    placeholder="例如：com-(共同) + promise(承诺) → 互相妥协；过度妥协即损害底线"
                    className="w-full rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                  />
                </div>

                {/* Example + ExampleZh */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="fc-example"
                      className="block text-xs font-semibold text-[var(--qh-ink)]"
                    >
                      例句 / 应用案例（选填）
                    </label>
                    <textarea
                      id="fc-example"
                      rows={2}
                      value={formState.example}
                      onChange={(e) =>
                        setFormState((prev) => ({
                          ...prev,
                          example: e.target.value,
                        }))
                      }
                      placeholder="英文真题例句或具体题目场景"
                      className="w-full resize-none rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="fc-example-zh"
                      className="block text-xs font-semibold text-[var(--qh-ink)]"
                    >
                      例句中文参考（选填）
                    </label>
                    <textarea
                      id="fc-example-zh"
                      rows={2}
                      value={formState.exampleZh}
                      onChange={(e) =>
                        setFormState((prev) => ({
                          ...prev,
                          exampleZh: e.target.value,
                        }))
                      }
                      placeholder="对应中文翻译或思路点拨"
                      className="w-full resize-none rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                    />
                  </div>
                </div>

                {formError && (
                  <div className="rounded-[10px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-3 py-2 text-xs font-medium text-[var(--qh-danger)]">
                    {formError}
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="shrink-0 flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-4 sm:px-5 py-3 sm:py-3.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-4 py-2 text-xs font-semibold text-[var(--qh-ink-secondary)] transition hover:text-[var(--qh-ink)]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-[9px] bg-[var(--qh-accent)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)]"
                >
                  <Check size={14} weight="bold" />
                  保存并加入 FSRS 队列
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
