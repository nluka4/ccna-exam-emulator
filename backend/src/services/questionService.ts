import fs from 'fs';
import path from 'path';
import { CcnaDomain, Prisma, QuestionType } from '@prisma/client';
import { dataPaths, resolveAssetPath } from '../config/dataPaths';
import { sniffImageExtension } from '../utils/sendImage';
import { cleanPicturePath, ensureCleanPicture } from './pictures/questionPicture';
import { questionRepository, QuestionListFilters, QuestionWithRelations } from '../repositories/questionRepository';
import { topicRepository } from '../repositories/topicRepository';
import { AppError, NotFoundError, ValidationError } from '../types/api';
import { prisma } from '../config/prisma';
import { CCNA_DOMAIN_LABELS, CCNA_DOMAINS, CcnaDomainKey, domainForCourseDay } from '../utils/ccnaDomains';
import { assignTopicsToImportedQuestions } from './topics/topicAssignment';
import {
  decodeLiteralLineBreaks,
  parseChoiceAnswer,
  parseChoiceOptions,
  parseDragDrop,
} from './convertedExam/questionParsing';
import {
  EligibilityInput,
  IneligibilityReason,
  mockIneligibility,
  readDragDropSpec,
  readReviewFlags,
  scoringIssues,
} from './questionEligibility';

export function toEligibilityInput(question: QuestionWithRelations): EligibilityInput {
  const imported = question.rawOptions !== null || question.rawCorrectAnswer !== null;
  const browseOnly = question.questionType === 'LAB' || question.questionType === 'OTHER';
  return {
    questionType: question.questionType,
    questionText: question.questionText,
    domain: question.domain,
    answerKnown: question.answerKnown,
    rawOptions: imported && !browseOnly ? question.rawOptions ?? '' : null,
    rawCorrectAnswer: imported && !browseOnly ? question.rawCorrectAnswer ?? '' : null,
    options: question.options.map((option) => ({ label: option.label, isCorrect: option.isCorrect })),
    dragDrop: question.dragDrop,
    exhibitRequired: question.exhibitRequired,
    exhibitApprovedAt: question.exhibitApprovedAt,
    exhibitImagePath: question.exhibitImagePath,
    questionImagePath: question.questionImagePath,
    reviewFlags: question.reviewFlags,
    reviewResolvedAt: question.reviewResolvedAt,
  };
}

export function mockReasonsFor(question: QuestionWithRelations): IneligibilityReason[] {
  return mockIneligibility(toEligibilityInput(question));
}

function imageUrl(question: QuestionWithRelations, kind: QuestionImageKind): string | null {
  const stored = kind === 'question' || kind === 'picture' ? question.questionImagePath : kind === 'answer' ? question.answerImagePath : question.exhibitImagePath;
  return stored ? `/api/questions/${question.id}/images/${kind}` : null;
}

/**
 * Question bank DTO. While a question belongs to an exam attempt that is still running,
 * its answer key, explanation and images are withheld so the bank cannot leak answers.
 */
export function toQuestionDto(question: QuestionWithRelations, lockedByActiveAttempt = false) {
  const dragDrop = readDragDropSpec(question.dragDrop);
  const reasons = mockReasonsFor(question);
  const hide = lockedByActiveAttempt;
  return {
    id: question.id,
    externalId: question.externalId,
    questionText: question.questionText,
    questionType: question.questionType,
    explanation: hide ? '' : question.explanation,
    domain: question.domain,
    domainLabel: question.domain ? CCNA_DOMAIN_LABELS[question.domain as CcnaDomainKey] : null,
    topic: question.topic
      ? {
        id: question.topic.id,
        dayNumber: question.topic.dayNumber,
        name: question.topic.name,
        slug: question.topic.slug,
      }
      : null,
    source: question.sourceExam
      ? {
        exam: question.sourceExam,
        questionNumber: question.sourceQuestionNumber,
        category: question.sourceCategory,
        pages: question.sourcePages,
        importBatchId: question.importBatchId,
      }
      : null,
    codeBlock: question.codeBlock,
    referencesText: hide ? null : question.referencesText,
    rawOptions: hide ? null : question.rawOptions,
    rawCorrectAnswer: hide ? null : question.rawCorrectAnswer,
    answerKnown: question.answerKnown,
    dragDrop: dragDrop
      ? { mode: dragDrop.mode, items: dragDrop.items, targets: dragDrop.targets, key: hide ? [] : dragDrop.key, validated: dragDrop.validated, issues: dragDrop.issues }
      : null,
    options: question.options.map((option) => ({
      id: option.id,
      label: option.label,
      text: option.text,
      isCorrect: hide ? false : option.isCorrect,
      order: option.order,
    })),
    images: {
      question: hide ? null : imageUrl(question, 'question'),
      answer: hide ? null : imageUrl(question, 'answer'),
      exhibit: imageUrl(question, 'exhibit'),
      /** The question page without its "N/74 title" header: safe to show at any time. */
      picture: hide && question.questionType === 'LAB' ? null : imageUrl(question, 'picture'),
    },
    exhibitRequired: question.exhibitRequired,
    exhibitApprovedAt: question.exhibitApprovedAt,
    reviewFlags: readReviewFlags(question.reviewFlags),
    reviewResolvedAt: question.reviewResolvedAt,
    scoringIssues: scoringIssues(toEligibilityInput(question)),
    mockEligible: reasons.length === 0,
    ineligibleReasons: reasons,
    lockedByActiveAttempt: hide,
    updatedAt: question.updatedAt,
  };
}

export interface QuestionUpdateInput {
  domain?: CcnaDomain | null;
  questionType?: QuestionType;
  questionText?: string;
  codeBlock?: string | null;
  explanation?: string;
  referencesText?: string | null;
  rawOptions?: string;
  rawCorrectAnswer?: string;
  exhibitRequired?: boolean;
  reviewResolved?: boolean;
  topicDay?: number | null;
}

export type QuestionImageKind = 'question' | 'answer' | 'exhibit' | 'picture';

export const questionService = {
  /**
   * The untouched original (its header can name the answer) and the answer picture are
   * refused while the question is part of an exam in progress. Approved exhibits and the
   * header-free question picture are always available, except for labs: their page holds
   * the whole imported task.
   */
  async getQuestionImage(id: string, kind: QuestionImageKind) {
    const question = await questionRepository.findById(id);
    if (!question) throw new NotFoundError(`Question ${id} was not found`);
    if (kind === 'question' || kind === 'answer' || question.questionType === 'LAB') {
      const locked = await questionRepository.findIdsInActiveAttempts([id]);
      if (locked.has(id)) throw new AppError('ANSWER_LOCKED', 'This question is part of an exam in progress; its images are hidden until the exam ends', 403);
    }
    const absolute = kind === 'picture'
      ? ensureCleanPicture(question.questionImagePath)
      : resolveAssetPath(kind === 'question' ? question.questionImagePath : kind === 'answer' ? question.answerImagePath : question.exhibitImagePath);
    if (!absolute) throw new NotFoundError('No image is stored for this question');
    return absolute;
  },

  /**
   * Approves a spoiler-free exhibit: either an uploaded image (for example a crop of the
   * topology) or, after inspection, the original question screenshot itself.
   */
  async approveExhibit(id: string, input: { file?: Buffer; useQuestionImage?: boolean }) {
    const question = await questionRepository.findById(id);
    if (!question) throw new NotFoundError(`Question ${id} was not found`);
    let exhibitPath: string;
    if (input.file) {
      const extension = sniffImageExtension(input.file);
      if (!extension) throw new ValidationError('The exhibit must be a PNG, JPEG, GIF or WebP image');
      exhibitPath = `exhibits/${question.id}-${Date.now()}${extension}`;
      const absolute = resolveAssetPath(exhibitPath);
      if (!absolute) throw new AppError('INVALID_ASSET_PATH', 'Could not store the exhibit', 500);
      fs.mkdirSync(path.join(dataPaths.assets(), 'exhibits'), { recursive: true });
      fs.writeFileSync(absolute, input.file, { flag: 'wx' });
    } else if (input.useQuestionImage) {
      if (!question.questionImagePath) throw new ValidationError('This question has no original image to approve');
      // Approve the cleaned version: the header can name the answer and the original page
      // can highlight the correct choice.
      if (!ensureCleanPicture(question.questionImagePath)) throw new ValidationError('The original image could not be prepared; upload an exhibit instead');
      exhibitPath = cleanPicturePath(question.questionImagePath);
    } else {
      throw new ValidationError('Upload an exhibit image or set useQuestionImage to true');
    }
    const updated = await questionRepository.update(id, { exhibitImagePath: exhibitPath, exhibitApprovedAt: new Date() });
    const locked = await questionRepository.findIdsInActiveAttempts([id]);
    return toQuestionDto(updated, locked.has(id));
  },

  async revokeExhibit(id: string) {
    const question = await questionRepository.findById(id);
    if (!question) throw new NotFoundError(`Question ${id} was not found`);
    const updated = await questionRepository.update(id, { exhibitApprovedAt: null });
    const locked = await questionRepository.findIdsInActiveAttempts([id]);
    return toQuestionDto(updated, locked.has(id));
  },

  async listQuestions(filters: QuestionListFilters & { mockEligible?: boolean; ineligibleReason?: string }) {
    const { mockEligible, ineligibleReason, ...repositoryFilters } = filters;
    const questions = await questionRepository.findAll(repositoryFilters);
    const locked = await questionRepository.findIdsInActiveAttempts(questions.map((question) => question.id));
    return questions
      .map((question) => toQuestionDto(question, locked.has(question.id)))
      .filter((question) => mockEligible === undefined || question.mockEligible === mockEligible)
      .filter((question) => !ineligibleReason || question.ineligibleReasons.some((reason) => reason.code === ineligibleReason));
  },

  async getQuestion(id: string) {
    const question = await questionRepository.findById(id);
    if (!question) throw new NotFoundError(`Question ${id} was not found`);
    const locked = await questionRepository.findIdsInActiveAttempts([id]);
    return toQuestionDto(question, locked.has(id));
  },

  async listQuestionsByTopic(topicId: string) {
    const topic = await topicRepository.findById(topicId);
    if (!topic) throw new NotFoundError(`Topic ${topicId} was not found`);
    const questions = await questionRepository.findByTopicId(topicId);
    const locked = await questionRepository.findIdsInActiveAttempts(questions.map((question) => question.id));
    return questions.map((question) => toQuestionDto(question, locked.has(question.id)));
  },

  /** Sorts imported questions that have no course day yet into one (see topicClassifier). */
  assignTopics() {
    return assignTopicsToImportedQuestions();
  },

  /** Counts for the question bank: by source exam, domain, type, eligibility and reason. */
  async summary() {
    const questions = await questionRepository.findAllForSummary();
    const bySourceExam: Record<string, { total: number; mockEligible: number; withWarnings: number }> = {};
    const byDomain: Record<string, number> = Object.fromEntries([...CCNA_DOMAINS, 'UNASSIGNED'].map((domain) => [domain, 0]));
    const eligibleByDomain: Record<string, number> = Object.fromEntries(CCNA_DOMAINS.map((domain) => [domain, 0]));
    const byType: Record<string, number> = {};
    const ineligibleByReason: Record<string, number> = {};
    let mockEligible = 0;
    let withWarnings = 0;
    for (const question of questions) {
      const reasons = mockReasonsFor(question);
      const flagged = readReviewFlags(question.reviewFlags).length > 0 && !question.reviewResolvedAt;
      if (reasons.length === 0) {
        mockEligible += 1;
        if (question.domain) eligibleByDomain[question.domain] = (eligibleByDomain[question.domain] ?? 0) + 1;
      }
      if (flagged) withWarnings += 1;
      for (const reason of reasons) ineligibleByReason[reason.code] = (ineligibleByReason[reason.code] ?? 0) + 1;
      byDomain[question.domain ?? 'UNASSIGNED'] = (byDomain[question.domain ?? 'UNASSIGNED'] ?? 0) + 1;
      byType[question.questionType] = (byType[question.questionType] ?? 0) + 1;
      if (question.sourceExam) {
        const entry = bySourceExam[question.sourceExam] ?? { total: 0, mockEligible: 0, withWarnings: 0 };
        entry.total += 1;
        if (reasons.length === 0) entry.mockEligible += 1;
        if (flagged) entry.withWarnings += 1;
        bySourceExam[question.sourceExam] = entry;
      }
    }
    return {
      total: questions.length,
      imported: questions.filter((question) => question.sourceExam).length,
      importedWithoutTopic: questions.filter((question) => question.sourceExam && !question.topicId).length,
      mockEligible,
      withWarnings,
      byDomain,
      eligibleByDomain,
      byType,
      ineligibleByReason,
      sourceExams: Object.entries(bySourceExam).sort(([a], [b]) => a.localeCompare(b)).map(([exam, counts]) => ({ exam, ...counts })),
    };
  },

  /**
   * Corrects a question in the bank. For imported questions the raw option/answer text
   * stays the source of truth and is re-parsed, so fixes go through the same validation
   * as the importer. Course (legacy) questions keep their stored options.
   */
  async updateQuestion(id: string, input: QuestionUpdateInput) {
    const question = await questionRepository.findById(id);
    if (!question) throw new NotFoundError(`Question ${id} was not found`);
    const imported = question.sourceExam !== null || question.rawOptions !== null;
    const data: Prisma.QuestionUpdateInput = {};

    if (input.domain !== undefined) data.domain = input.domain;
    if (input.questionText !== undefined) {
      if (!input.questionText.trim() && question.questionType !== 'LAB') throw new ValidationError('Question text cannot be empty');
      data.questionText = decodeLiteralLineBreaks(input.questionText);
    }
    if (input.explanation !== undefined) data.explanation = decodeLiteralLineBreaks(input.explanation);
    if (input.codeBlock !== undefined) data.codeBlock = input.codeBlock ? decodeLiteralLineBreaks(input.codeBlock) : null;
    if (input.referencesText !== undefined) data.referencesText = input.referencesText || null;
    if (input.exhibitRequired !== undefined) data.exhibitRequired = input.exhibitRequired;
    if (input.reviewResolved !== undefined) data.reviewResolvedAt = input.reviewResolved ? new Date() : null;
    if (input.topicDay !== undefined) {
      if (input.topicDay === null) {
        data.topic = { disconnect: true };
      } else {
        const topic = await prisma.topic.findUnique({ where: { dayNumber: input.topicDay } });
        if (!topic) throw new ValidationError(`Course day ${input.topicDay} does not exist`);
        data.topic = { connect: { id: topic.id } };
        // A question without a blueprint domain takes the domain of its course day.
        if (input.domain === undefined && !question.domain) {
          const domain = domainForCourseDay(input.topicDay);
          if (domain) data.domain = domain;
        }
      }
    }

    const touchesKey = input.rawOptions !== undefined || input.rawCorrectAnswer !== undefined || input.questionType !== undefined;
    let options: Array<{ label: string; text: string; isCorrect: boolean; order: number }> | undefined;
    if (touchesKey) {
      if (!imported) {
        throw new AppError('NOT_SUPPORTED', 'Options, answers and type of course questions are managed through the CSV import', 409);
      }
      const type = input.questionType ?? question.questionType;
      const rawOptions = input.rawOptions ?? question.rawOptions ?? '';
      const rawCorrectAnswer = input.rawCorrectAnswer ?? question.rawCorrectAnswer ?? '';
      data.questionType = type;
      data.rawOptions = rawOptions;
      data.rawCorrectAnswer = rawCorrectAnswer;
      if (type === 'SINGLE_CHOICE' || type === 'MULTIPLE_CHOICE') {
        const parsedOptions = parseChoiceOptions(rawOptions);
        const answer = parseChoiceAnswer(rawCorrectAnswer);
        data.answerKnown = answer.known;
        data.dragDrop = Prisma.JsonNull;
        options = parsedOptions.options.map((option, order) => ({ ...option, isCorrect: answer.known && answer.labels.includes(option.label), order }));
      } else if (type === 'DRAG_AND_DROP') {
        const spec = parseDragDrop(rawOptions, rawCorrectAnswer);
        data.answerKnown = spec.answerKnown;
        data.dragDrop = spec as unknown as Prisma.InputJsonValue;
        options = [];
      } else {
        data.answerKnown = rawCorrectAnswer !== '' && !/^unknown$/i.test(rawCorrectAnswer);
        data.dragDrop = Prisma.JsonNull;
        options = [];
      }
    }

    const updated = await questionRepository.update(id, data, options);
    const locked = await questionRepository.findIdsInActiveAttempts([id]);
    return toQuestionDto(updated, locked.has(id));
  },
};
