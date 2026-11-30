import { Router } from 'express';
import { questionController } from '../controllers/questionController';

const router = Router();
router.get('/', questionController.list);
router.get('/summary', questionController.summary);
router.get('/:id', questionController.getById);
router.patch('/:id', questionController.update);
export default router;
