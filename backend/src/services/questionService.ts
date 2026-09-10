<<<<<<< HEAD
import { questionRepository } from '../repositories/questionRepository';
import { NotFoundError } from '../types/api';

function toDTO(q: Awaited<ReturnType<typeof questionRepository.findById>>) {
  if (!q) return null;
  return {
    id: q.id,
    externalId: q.externalId,
    topicId: q.topicId,
    topicName: q.topic.name,
    dayNumber: q.topic.dayNumber,
    questionText: q.questionText,
    questionType: q.questionType,
    explanation: q.explanation,
    options: q.options
      .sort((a, b) => a.order - b.order)
      .map((o) => ({ id: o.id, label: o.label, text: o.text, isCorrect: o.isCorrect })),
=======
import { QuestionType } from '@prisma/client';
import { questionRepository } from '../repositories/questionRepository';
import { topicRepository } from '../repositories/topicRepository';
import { NotFoundError } from '../types/api';

function toQuestionDto(question: Awaited<ReturnType<typeof questionRepository.findAll>>[number]) {
  return {
    id: question.id,
    externalId: question.externalId,
    questionText: question.questionText,
    questionType: question.questionType,
    explanation: question.explanation,
    topic: {
      id: question.topic.id,
      dayNumber: question.topic.dayNumber,
      name: question.topic.name,
      slug: question.topic.slug,
    },
    options: question.options.map((option) => ({
      id: option.id,
      label: option.label,
      text: option.text,
      isCorrect: option.isCorrect,
      order: option.order,
    })),
>>>>>>> origin/main
  };
}

export const questionService = {
<<<<<<< HEAD
  async listQuestions(params: { search?: string; topicId?: string; questionType?: string }) {
    const questions = await questionRepository.findAll(params);
    return questions.map((q) => toDTO(q));
  },

  async getQuestion(id: string) {
    const q = await questionRepository.findById(id);
    if (!q) throw new NotFoundError(`Question ${id} not found`);
    return toDTO(q);
  },

  async listQuestionsByTopic(topicId: string) {
    const questions = await questionRepository.findByTopicId(topicId);
    return questions.map((q) => toDTO(q));
  },
};
=======
  async listQuestions(filters: {
    search?: string;
    topicId?: string;
    questionType?: QuestionType;
    dayMin?: number;
    dayMax?: number;
  }) {
    const questions = await questionRepository.findAll(filters);
    return questions.map(toQuestionDto);
  },

  async getQuestion(id: string) {
    const question = await questionRepository.findById(id);
    if (!question) throw new NotFoundError(`Question ${id} was not found`);
    return toQuestionDto(question);
  },

  async listQuestionsByTopic(topicId: string) {
    const topic = await topicRepository.findById(topicId);
    if (!topic) throw new NotFoundError(`Topic ${topicId} was not found`);
    const questions = await questionRepository.findByTopicId(topicId);
    return questions.map(toQuestionDto);
  },
};
>>>>>>> origin/main
