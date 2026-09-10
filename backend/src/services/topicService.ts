import { topicRepository } from '../repositories/topicRepository';
import { NotFoundError } from '../types/api';

export const topicService = {
  async listTopics() {
    const topics = await topicRepository.findAll();
    return topics.map((t) => ({
      id: t.id,
      dayNumber: t.dayNumber,
      name: t.name,
      slug: t.slug,
      description: t.description,
      category: t.category,
      order: t.order,
      questionCount: t._count.questions,
    }));
  },

  async getTopic(id: string) {
    const topic = await topicRepository.findById(id);
    if (!topic) throw new NotFoundError(`Topic ${id} not found`);
    return {
      id: topic.id,
      dayNumber: topic.dayNumber,
      name: topic.name,
      slug: topic.slug,
      description: topic.description,
      category: topic.category,
      order: topic.order,
      questionCount: topic._count.questions,
    };
  },
};