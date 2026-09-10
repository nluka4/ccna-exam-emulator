import { topicRepository } from '../repositories/topicRepository';
import { NotFoundError } from '../types/api';

<<<<<<< HEAD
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
=======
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
>>>>>>> origin/main
  },

  async getTopic(id: string) {
    const topic = await topicRepository.findById(id);
<<<<<<< HEAD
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
=======
    if (!topic) throw new NotFoundError(`Topic ${id} was not found`);
    return toTopicDto(topic);
  },
};
>>>>>>> origin/main
