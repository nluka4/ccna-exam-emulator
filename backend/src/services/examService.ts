<<<<<<< HEAD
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
=======
import { questionRepository } from '../repositories/questionRepository';
import { examRepository } from '../repositories/examRepository';
import { topicRepository } from '../repositories/topicRepository';
import { env } from '../config/env';
import { AppError, NotFoundError, ValidationError } from '../types/api';
import { ExamQuestionDTO, ExamReviewQuestionDTO, QuestionSnapshot, SnapshotOption } from '../types/domain';
import { calculateExamScore, evaluateAnswer } from '../utils/scoring';
import { optionLabel, shuffle } from '../utils/shuffle';

type StoredAttempt = NonNullable<Awaited<ReturnType<typeof examRepository.findById>>>;
type StoredAttemptQuestion = StoredAttempt['questions'][number];

function readSnapshot(value: unknown): QuestionSnapshot {
  return value as QuestionSnapshot;
}

function readOptions(value: unknown): SnapshotOption[] {
  if (!Array.isArray(value)) return [];
  return (value as unknown as SnapshotOption[]).slice().sort((a, b) => a.order - b.order);
}

function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function toInProgressDto(question: StoredAttemptQuestion): ExamQuestionDTO {
  const snapshot = readSnapshot(question.questionSnapshot);
  const options = readOptions(question.optionsSnapshot);
  return {
    attemptQuestionId: question.id,
    position: question.position,
    questionText: snapshot.questionText,
    questionType: snapshot.questionType,
    topicId: snapshot.topicId,
    topicName: snapshot.topicName,
    dayNumber: snapshot.dayNumber,
    options: options.map(({ label, text }) => ({ label, text })),
    selectedOptionLabels: readStringArray(question.selectedOptionLabels),
  };
}

function toReviewDto(question: StoredAttemptQuestion): ExamReviewQuestionDTO {
  return {
    ...toInProgressDto(question),
    correctOptionLabels: readStringArray(question.correctAnswersSnapshot),
    explanation: question.explanationSnapshot,
    isCorrect: question.isCorrect === true,
  };
}

function toAttemptDto(attempt: StoredAttempt) {
  const completed = attempt.status === 'COMPLETED';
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
    questions: attempt.questions.map((question) => completed ? toReviewDto(question) : toInProgressDto(question)),
>>>>>>> origin/main
  };
}

export const examService = {
<<<<<<< HEAD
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
=======
  async startExam(params: {
    topicIds: string[];
    questionCount: number | 'ALL';
    randomizeQuestions: boolean;
    randomizeAnswers: boolean;
  }) {
    const uniqueTopicIds = [...new Set(params.topicIds)];
    if (uniqueTopicIds.length === 0) throw new ValidationError('Select at least one topic');

    const topics = await topicRepository.findByIds(uniqueTopicIds);
    if (topics.length !== uniqueTopicIds.length) {
      const found = new Set(topics.map((topic) => topic.id));
      throw new NotFoundError('One or more selected topics do not exist', {
        missingTopicIds: uniqueTopicIds.filter((id) => !found.has(id)),
      });
    }

    const availableQuestions = await questionRepository.findByTopicIds(uniqueTopicIds);
    const available = availableQuestions.length;
    if (available === 0) {
      throw new ValidationError('The selected topics do not contain any questions', { available: 0 });
    }

    const requested = params.questionCount === 'ALL' ? available : params.questionCount;
    if (requested > available) {
      throw new ValidationError(`Only ${available} question(s) are available for the selected topics`, {
        available,
        requested,
      });
    }

    const source = params.randomizeQuestions ? shuffle(availableQuestions) : [...availableQuestions];
    const selectedQuestions = source.slice(0, requested);
    const snapshots = selectedQuestions.map((question, index) => {
      const orderedOptions = params.randomizeAnswers ? shuffle(question.options) : [...question.options];
      const optionSnapshots = orderedOptions.map((option, optionIndex) => ({
        label: optionLabel(optionIndex),
        text: option.text,
        order: optionIndex,
        sourceIsCorrect: option.isCorrect,
      }));

      return {
        questionId: question.id,
        position: index + 1,
        questionSnapshot: {
          questionId: question.id,
          topicId: question.topic.id,
          topicName: question.topic.name,
          dayNumber: question.topic.dayNumber,
          questionText: question.questionText,
          questionType: question.questionType,
        } satisfies QuestionSnapshot,
        optionsSnapshot: optionSnapshots.map(({ label, text, order }) => ({ label, text, order })),
        correctAnswersSnapshot: optionSnapshots.filter((option) => option.sourceIsCorrect).map((option) => option.label),
        explanationSnapshot: question.explanation,
>>>>>>> origin/main
      };
    });

    const attempt = await examRepository.createAttempt({
<<<<<<< HEAD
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
=======
      totalQuestions: snapshots.length,
      randomizeQuestions: params.randomizeQuestions,
      randomizeAnswers: params.randomizeAnswers,
      questions: snapshots,
    });
    return toAttemptDto(attempt);
>>>>>>> origin/main
  },

  async getAttempt(id: string) {
    const attempt = await examRepository.findById(id);
<<<<<<< HEAD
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
=======
    if (!attempt) throw new NotFoundError(`Exam attempt ${id} was not found`);
    return toAttemptDto(attempt);
  },

  async getActiveAttempt() {
    const attempt = await examRepository.findLatestInProgress();
    return attempt ? toAttemptDto(attempt) : null;
  },

  async listHistory() {
    return examRepository.listCompleted();
>>>>>>> origin/main
  },

  async submitAnswer(attemptId: string, attemptQuestionId: string, selectedOptionLabels: string[]) {
    const attempt = await examRepository.findById(attemptId);
<<<<<<< HEAD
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
=======
    if (!attempt) throw new NotFoundError(`Exam attempt ${attemptId} was not found`);
    if (attempt.status !== 'IN_PROGRESS') {
      throw new AppError('EXAM_COMPLETED', 'Completed exam attempts cannot be modified', 409);
    }

    const question = attempt.questions.find((item) => item.id === attemptQuestionId);
    if (!question) throw new NotFoundError('The requested question does not belong to this exam');

    const normalized = selectedOptionLabels.map((label) => label.trim().toUpperCase()).filter(Boolean);
    if (new Set(normalized).size !== normalized.length) {
      throw new ValidationError('selectedOptionLabels must not contain duplicates');
    }

    const snapshot = readSnapshot(question.questionSnapshot);
    const validLabels = new Set(readOptions(question.optionsSnapshot).map((option) => option.label));
    const invalid = normalized.filter((label) => !validLabels.has(label));
    if (invalid.length > 0) {
      throw new ValidationError(`Invalid answer option(s): ${invalid.join(', ')}`);
    }
    if (snapshot.questionType === 'SINGLE_CHOICE' && normalized.length > 1) {
      throw new ValidationError('SINGLE_CHOICE questions accept at most one selected option');
    }

    const updated = await examRepository.updateAnswer(attemptQuestionId, normalized);
    return toInProgressDto(updated as StoredAttemptQuestion);
>>>>>>> origin/main
  },

  async finishExam(attemptId: string) {
    const attempt = await examRepository.findById(attemptId);
<<<<<<< HEAD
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
=======
    if (!attempt) throw new NotFoundError(`Exam attempt ${attemptId} was not found`);
    if (attempt.status === 'COMPLETED') return toAttemptDto(attempt);

    const questionUpdates = attempt.questions.map((question) => ({
      id: question.id,
      isCorrect: evaluateAnswer(
        readStringArray(question.selectedOptionLabels),
        readStringArray(question.correctAnswersSnapshot),
      ),
    }));
    const correctAnswers = questionUpdates.filter((question) => question.isCorrect).length;
    const score = calculateExamScore(correctAnswers, attempt.totalQuestions, env.PASSING_SCORE);

    const completed = await examRepository.completeAttempt(attemptId, {
      ...score,
      questionUpdates,
    });
    if (!completed) throw new NotFoundError(`Exam attempt ${attemptId} was not found`);
    return toAttemptDto(completed);
  },
};
>>>>>>> origin/main
