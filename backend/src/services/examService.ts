import { topicRepository } from '../repositories/topicRepository';
import { questionRepository } from '../repositories/questionRepository';
import { examRepository } from '../repositories/examRepository';
import { importRepository } from '../repositories/importRepository';
import { AppError, NotFoundError, ValidationError } from '../types/api';
import { env } from '../config/env';
import { ExamQuestionDTO, ExamReviewQuestionDTO } from '../types/domain';
import { Prisma } from '@prisma/client';

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** In-progress view: never expose isCorrect / correct labels / explanation. */
function toInProgressDTO(aq: any): ExamQuestionDTO {
  const snapshot = aq.questionSnapshot as { questionText: string; questionType: string; topicName: string; dayNumber: number };
  const options = (aq.optionsSnapshot as { label: string; text: string; order: number }[]).sort(
    (a, b) => a.order - b.order
  );
  return {
    attemptQuestionId: aq.id,
    position: aq.position,
    questionText: snapshot.questionText,
    questionType: snapshot.questionType as any,
    topicName: snapshot.topicName,
    dayNumber: snapshot.dayNumber,
    options: options.map((o) => ({ label: o.label, text: o.text })),
    selectedOptionLabels: (aq.selectedOptionLabels as string[] | null) ?? null,
  };
}

function toReviewDTO(aq: any): ExamReviewQuestionDTO {
  const base = toInProgressDTO(aq);
  return {
    ...base,
    correctOptionLabels: aq.correctAnswersSnapshot as string[],
    explanation: aq.explanationSnapshot as string,
    isCorrect: Boolean(aq.isCorrect),
  };
}

export const examService = {
  async startExam(params: { topicIds: string[]; questionCount: number | 'ALL'; randomizeQuestions: boolean; randomizeAnswers: boolean }) {
    if (!params.topicIds || params.topicIds.length === 0) {
      throw new ValidationError('At least one topic must be selected');
    }

    const topics = await topicRepository.findByIds(params.topicIds);
    if (topics.length === 0) {
      throw new NotFoundError('None of the selected topics were found');
    }
    const topicById = new Map(topics.map((t) => [t.id, t]));

    const requested = params.questionCount === 'ALL' ? Number.MAX_SAFE_INTEGER : params.questionCount;
    const { total, questions } = await questionRepository.findRandomByTopicIds(params.topicIds, requested);

    if (total === 0) {
      throw new ValidationError('The selected topics contain no questions', { available: 0, requested: params.questionCount });
    }
    if (params.questionCount !== 'ALL' && total < params.questionCount) {
      throw new ValidationError(
        `Only ${total} question(s) are available for the selected topics, but ${params.questionCount} were requested`,
        { available: total, requested: params.questionCount }
      );
    }

    const ordered = params.randomizeQuestions ? shuffle(questions) : questions;

    const examQuestions = ordered.map((q, idx) => {
      const options = params.randomizeAnswers ? shuffle(q.options) : [...q.options].sort((a, b) => a.order - b.order);
      const topic = topicById.get(q.topicId)!;
      return {
        questionId: q.id,
        position: idx + 1,
        questionSnapshot: {
          questionText: q.questionText,
          questionType: q.questionType,
          topicName: topic.name,
          dayNumber: topic.dayNumber,
        } satisfies Prisma.InputJsonValue,
        optionsSnapshot: options.map((o, oIdx) => ({ label: o.label, text: o.text, order: oIdx })) as unknown as Prisma.InputJsonValue,
        correctAnswersSnapshot: options.filter((o) => o.isCorrect).map((o) => o.label) as unknown as Prisma.InputJsonValue,
        explanationSnapshot: q.explanation,
      };
    });

    const attempt = await examRepository.createAttempt({
      totalQuestions: examQuestions.length,
      randomizeQuestions: params.randomizeQuestions,
      randomizeAnswers: params.randomizeAnswers,
      questions: examQuestions,
    });

    return {
      id: attempt.id,
      status: attempt.status,
      totalQuestions: attempt.totalQuestions,
      startedAt: attempt.startedAt,
      questions: attempt.questions.map(toInProgressDTO),
    };
  },

  async getAttempt(id: string) {
    const attempt = await examRepository.findById(id);
    if (!attempt) throw new NotFoundError(`Exam attempt ${id} not found`);

    const questions = attempt.questions.map((aq) =>
      attempt.status === 'IN_PROGRESS' ? toInProgressDTO(aq) : toReviewDTO(aq)
    );

    return {
      id: attempt.id,
      status: attempt.status,
      totalQuestions: attempt.totalQuestions,
      correctAnswers: attempt.correctAnswers,
      missedAnswers: attempt.missedAnswers,
      percentage: attempt.percentage,
      score: attempt.score,
      passed: attempt.passed,
      startedAt: attempt.startedAt,
      completedAt: attempt.completedAt,
      questions,
    };
  },

  async submitAnswer(attemptId: string, attemptQuestionId: string, selectedOptionLabels: string[]) {
    const attempt = await examRepository.findById(attemptId);
    if (!attempt) throw new NotFoundError(`Exam attempt ${attemptId} not found`);
    if (attempt.status !== 'IN_PROGRESS') {
      throw new AppError('EXAM_ALREADY_COMPLETED', 'This exam has already been completed and cannot be modified', 409);
    }
    const aq = attempt.questions.find((q) => q.id === attemptQuestionId);
    if (!aq) throw new NotFoundError(`Question ${attemptQuestionId} not found in this exam`);

    const validLabels = new Set((aq.optionsSnapshot as { label: string }[]).map((o) => o.label));
    for (const label of selectedOptionLabels) {
      if (!validLabels.has(label)) {
        throw new ValidationError(`"${label}" is not a valid option for this question`);
      }
    }

    const updated = await examRepository.updateAnswer(attemptQuestionId, selectedOptionLabels);
    return toInProgressDTO(updated);
  },

  async finishExam(attemptId: string) {
    const attempt = await examRepository.findById(attemptId);
    if (!attempt) throw new NotFoundError(`Exam attempt ${attemptId} not found`);
    if (attempt.status !== 'IN_PROGRESS') {
      throw new AppError('EXAM_ALREADY_COMPLETED', 'This exam has already been completed', 409);
    }

    let correctCount = 0;
    const questionUpdates = attempt.questions.map((aq) => {
      const correctLabels = new Set(aq.correctAnswersSnapshot as string[]);
      const selected = new Set((aq.selectedOptionLabels as string[] | null) ?? []);
      const isCorrect =
        selected.size === correctLabels.size && [...selected].every((l) => correctLabels.has(l)) && selected.size > 0;
      if (isCorrect) correctCount++;
      return { id: aq.id, isCorrect };
    });

    const total = attempt.totalQuestions;
    const missed = total - correctCount;
    const percentage = total > 0 ? Math.round((correctCount / total) * 10000) / 100 : 0;
    const score = Math.round(percentage * 10);
    const passed = score >= env.PASSING_SCORE;

    await importRepository.runInTransaction((tx) =>
      examRepository.completeAttempt(
        attemptId,
        { correctAnswers: correctCount, missedAnswers: missed, percentage, score, passed, questionUpdates },
        tx
      )
    );

    return this.getAttempt(attemptId);
  },

  async listHistory() {
    const attempts = await examRepository.findAll();
    return attempts.map((a) => ({
      id: a.id,
      completedAt: a.completedAt,
      totalQuestions: a.totalQuestions,
      correctAnswers: a.correctAnswers,
      missedAnswers: a.missedAnswers,
      percentage: a.percentage,
      score: a.score,
      passed: a.passed,
    }));
  },
};