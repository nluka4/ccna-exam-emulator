import { Router } from 'express';
import { topicController } from '../controllers/topicController';
import { questionController } from '../controllers/questionController';

const router = Router();
<<<<<<< HEAD

router.get('/', topicController.list);
router.get('/:id', topicController.getById);
router.get('/:id/questions', questionController.listByTopic);

export default router;
=======
router.get('/', topicController.list);
router.get('/:id/questions', questionController.listByTopic);
router.get('/:id', topicController.getById);
export default router;
>>>>>>> origin/main
