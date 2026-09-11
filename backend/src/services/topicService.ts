import { topicRepository } from '../repositories/topicRepository';
import { NotFoundError } from '../types/api';

function toTopicDto(topic: Awaited<ReturnType<typeof topicRepository.findAll>>[number]) {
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
}

export const topicService = {
  async listTopics() {
    const topics = await topicRepository.findAll();
    return topics.map(toTopicDto);
  },

  async getTopic(id: string) {
    const topic = await topicRepository.findById(id);
    if (!topic) throw new NotFoundError(`Topic ${id} was not found`);
    return toTopicDto(topic);
  },
};
