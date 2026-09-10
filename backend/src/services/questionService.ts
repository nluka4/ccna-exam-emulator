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
  };
}

export const questionService = {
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