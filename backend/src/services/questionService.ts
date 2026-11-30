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
    domain: question.domain,
    topic: question.topic
      ? {
        id: question.topic.id,
        dayNumber: question.topic.dayNumber,
        name: question.topic.name,
        slug: question.topic.slug,
      }
      : null,
    options: question.options.map((option) => ({
      id: option.id,
      label: option.label,
      text: option.text,
      isCorrect: option.isCorrect,
      order: option.order,
    })),
  };
}

export const questionService = {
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
