import { Router } from 'express';
import { questionController } from '../controllers/questionController';

const router = Router();
<<<<<<< HEAD

router.get('/', questionController.list);
router.get('/:id', questionController.getById);

=======
router.get('/', questionController.list);
router.get('/:id', questionController.getById);
>>>>>>> origin/main
export default router;
