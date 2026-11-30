import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { domainForCourseDay } from '../../utils/ccnaDomains';
import { suggestTopicDay } from './topicClassifier';

export interface TopicAssignmentResult {
  examined: number;
  assigned: number;
  unmatched: number;
  domainsFilled: number;
}

/**
 * Sorts imported questions into course days with the topic classifier. Only questions
 * without a course day are touched, so manual choices are never overwritten. A question
 * without a blueprint domain gets the domain of its course day.
 */
export async function assignTopicsToImportedQuestions(where: Prisma.QuestionWhereInput = {}): Promise<TopicAssignmentResult> {
  const topics = await prisma.topic.findMany({ select: { id: true, dayNumber: true } });
  const topicByDay = new Map(topics.map((topic) => [topic.dayNumber, topic.id]));
  const questions = await prisma.question.findMany({
    where: { AND: [where, { topicId: null }, { OR: [{ sourceExam: { not: null } }, { rawOptions: { not: null } }] }] },
    select: { id: true, questionText: true, codeBlock: true, sourceCategory: true, rawOptions: true, explanation: true, domain: true },
  });

  const result: TopicAssignmentResult = { examined: questions.length, assigned: 0, unmatched: 0, domainsFilled: 0 };
  for (const question of questions) {
    const suggestion = suggestTopicDay(question);
    const topicId = suggestion ? topicByDay.get(suggestion.day) : undefined;
    if (!suggestion || !topicId) {
      result.unmatched += 1;
      continue;
    }
    const domain = question.domain ? null : domainForCourseDay(suggestion.day);
    await prisma.question.update({ where: { id: question.id }, data: { topicId, ...(domain ? { domain } : {}) } });
    result.assigned += 1;
    if (domain) result.domainsFilled += 1;
  }
  return result;
}
