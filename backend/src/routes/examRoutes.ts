import { Router } from 'express';
import { examController } from '../controllers/examController';

const router = Router();
router.post('/', examController.start);
router.get('/', examController.list);
router.get('/active', examController.active);
router.get('/:id', examController.getById);
router.put('/:examId/answers/:attemptQuestionId', examController.submitAnswer);
router.post('/:id/finish', examController.finish);
router.get('/:examId/questions/:attemptQuestionId/:kind', examController.image);
export default router;
