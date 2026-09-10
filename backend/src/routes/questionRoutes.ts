import { Router } from 'express';
import { questionController } from '../controllers/questionController';

const router = Router();

router.get('/', questionController.list);
router.get('/:id', questionController.getById);

export default router;
