import { describe, expect, it, vi } from 'vitest';
import { createFreshFormalStudyState } from '../data/seedData';
import * as providers from '../services/ai/providers';
import { gradeAnswer, gradeQuizWithAi } from '../services/ai/studyTasks';
import { assembleAfterClassQuiz } from '../services/fsrs';

const { aiConfig, nodes, questions } = createFreshFormalStudyState();
const subjective = questions.filter((q) => q.type === 'short_answer' || q.type === 'feynman');
const math = subjective.find((q) => q.id === 'q-m2-4')!;
const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';

describe('Offline quiz grading', () => {
  it('awards full credit for each formal reference answer without suggesting missing steps', async () => {
    expect(subjective.length).toBeGreaterThan(0);
    for (const q of subjective) {
      const answer = await gradeAnswer(q, q.correctAnswer, aiConfig);
      expect(answer, q.id).toMatchObject({ isCorrect: true, score: 100 });
      expect(answer.stepBreakdown?.join(' ') ?? '', q.id).not.toContain('△');
    }
  });

  it('never treats blank text or different mathematical symbols as a reference match', async () => {
    const blank = await gradeAnswer({ ...math, correctAnswer: ' ' }, '  ', aiConfig);
    expect(blank).toMatchObject({ isCorrect: false, score: 0 });
    const q = { ...math, correctAnswer: 'A - B' };
    expect((await gradeAnswer(q, ' A - B\n', aiConfig)).score).toBe(100);
    for (const alternative of ['a - b', 'A + B', 'A - B²']) {
      expect((await gradeAnswer(q, alternative, aiConfig)).isCorrect).toBe(false);
    }
  });

  it('keeps unrecognized attachments without awarding points or inventing steps', async () => {
    for (const q of subjective) {
      const photoOnly = await gradeAnswer(q, ' ', aiConfig, photo);
      expect(photoOnly, q.id).toMatchObject({
        score: 0, isCorrect: false, errorReason: 'incomplete', imageDataUrl: photo,
      });
      expect(photoOnly.aiFeedback, q.id).toContain('未识别');
      expect(photoOnly.stepBreakdown, q.id).toBeUndefined();
      const text = '完全不知道答案是什么';
      const plain = await gradeAnswer(q, text, aiConfig);
      const attached = await gradeAnswer(q, text, aiConfig, photo);
      expect(attached.score, q.id).toBe(plain.score);
      expect(attached.stepBreakdown, q.id).toEqual(plain.stepBreakdown);
      expect(attached.errorReason, q.id).toBe(plain.errorReason);
    }
  });

  it('cannot turn a failed after-class quiz into a pass with a photo alone', async () => {
    const node = nodes.find((n) => n.id === math.nodeId)!;
    const quiz = assembleAfterClassQuiz(node, questions, 80);
    const input = Object.fromEntries(quiz.questions.map((q) => [
      q.id, q.id === math.id ? { userAnswer: '', imageDataUrl: photo } : { userAnswer: q.correctAnswer },
    ]));
    const result = await gradeQuizWithAi(quiz.questions, input, aiConfig, quiz.passThreshold);
    expect(result).toMatchObject({ totalScore: 67, passed: false });
  });

  it('applies the same rules after a provider error and keeps fallback attribution', async () => {
    const config = { ...aiConfig, provider: 'openai_compatible' as const, openaiApiKey: '' };
    const blank = await gradeAnswer(math, '', config, photo);
    expect(blank).toMatchObject({ score: 0, isCorrect: false, attribution: { isLiveExternal: false } });
    expect(blank.attribution?.fallbackReason).toBeTruthy();
    const correct = await gradeAnswer(math, math.correctAnswer, config, photo);
    expect(correct).toMatchObject({ score: 100, isCorrect: true, imageDataUrl: photo });
  });

  it('never asks a text-only provider to grade an invisible photo', async () => {
    using invoke = vi.spyOn(providers, 'invokeConfiguredProvider').mockResolvedValue({
      text: '{"score":91,"isCorrect":true,"feedback":"文字推导正确"}',
      model: 'test', provider: 'openai_compatible', latencyMs: 1,
    });
    const config = { ...aiConfig, provider: 'openai_compatible' as const, enableMultimodalGrading: false };
    const blank = await gradeAnswer(math, '', config, photo);
    expect(blank.score).toBe(0);
    expect(invoke).not.toHaveBeenCalled();
    await gradeAnswer(math, '用泰勒展开', config);
    const mixed = await gradeAnswer(math, '用泰勒展开', config, photo);
    expect(invoke.mock.calls[1]).toEqual(invoke.mock.calls[0]);
    expect(invoke.mock.calls[1][2]).toBeUndefined();
    expect(mixed).toMatchObject({ score: 91, imageDataUrl: photo, attribution: { isLiveExternal: true } });
    expect(mixed.aiFeedback).toContain('未识别');
    const enabled = await gradeAnswer(math, '', { ...config, enableMultimodalGrading: true }, photo);
    expect(invoke.mock.calls[2][2]).toBe(photo);
    expect(enabled.aiFeedback).toBe('文字推导正确');
  });
});
