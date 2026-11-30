import { questionRepository } from '../repositories/questionRepository';
import { examRepository } from '../repositories/examRepository';
import { topicRepository } from '../repositories/topicRepository';
import { env } from '../config/env';
import { AppError, NotFoundError, ValidationError } from '../types/api';
import { AppQuestionType, ExamQuestionDTO, ExamReviewQuestionDTO, QuestionSnapshot, SnapshotOption } from '../types/domain';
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
  };
}

export const examService = {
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
          topicId: question.topic?.id ?? '',
          topicName: question.topic?.name ?? '',
          dayNumber: question.topic?.dayNumber ?? 0,
          questionText: question.questionText,
          questionType: question.questionType as AppQuestionType,
        } satisfies QuestionSnapshot,
        optionsSnapshot: optionSnapshots.map(({ label, text, order }) => ({ label, text, order })),
        correctAnswersSnapshot: optionSnapshots.filter((option) => option.sourceIsCorrect).map((option) => option.label),
        explanationSnapshot: question.explanation,
      };
    });

    const attempt = await examRepository.createAttempt({
      totalQuestions: snapshots.length,
      randomizeQuestions: params.randomizeQuestions,
      randomizeAnswers: params.randomizeAnswers,
      questions: snapshots,
    });
    return toAttemptDto(attempt);
  },

  async getAttempt(id: string) {
    const attempt = await examRepository.findById(id);
    if (!attempt) throw new NotFoundError(`Exam attempt ${id} was not found`);
    return toAttemptDto(attempt);
  },

  async getActiveAttempt() {
    const attempt = await examRepository.findLatestInProgress();
    return attempt ? toAttemptDto(attempt) : null;
  },

  async listHistory() {
    return examRepository.listCompleted();
  },

  async submitAnswer(attemptId: string, attemptQuestionId: string, selectedOptionLabels: string[]) {
    const attempt = await examRepository.findById(attemptId);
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
  },

  async finishExam(attemptId: string) {
    const attempt = await examRepository.findById(attemptId);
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
