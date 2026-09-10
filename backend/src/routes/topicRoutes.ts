import { Router } from 'express';
import { topicController } from '../controllers/topicController';
import { questionController } from '../controllers/questionController';

const router = Router();

router.get('/', topicController.list);
router.get('/:id', topicController.getById);
router.get('/:id/questions', questionController.listByTopic);

export default router;