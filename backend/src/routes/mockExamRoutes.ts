import { Router } from 'express';
import { mockExamController } from '../controllers/mockExamController';

const router = Router();
router.get('/availability', mockExamController.availability);
router.get('/active', mockExamController.active);
router.post('/', mockExamController.start);
router.get('/:id', mockExamController.state);
router.put('/:id/questions/:position/answer', mockExamController.answer);
router.post('/:id/advance', mockExamController.advance);
router.post('/:id/submit', mockExamController.submit);
export default router;
