import { Router } from 'express';
import { examController } from '../controllers/examController';

const router = Router();
<<<<<<< HEAD

router.post('/', examController.start);
router.get('/', examController.list);
router.get('/:id', examController.getById);
router.put('/:examId/answers/:attemptQuestionId', examController.submitAnswer);
router.post('/:id/finish', examController.finish);

=======
router.post('/', examController.start);
router.get('/', examController.list);
router.get('/active', examController.active);
router.get('/:id', examController.getById);
router.put('/:examId/answers/:attemptQuestionId', examController.submitAnswer);
router.post('/:id/finish', examController.finish);
>>>>>>> origin/main
export default router;
