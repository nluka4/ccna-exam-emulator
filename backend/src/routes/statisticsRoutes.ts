import { Router } from 'express';
import { statisticsController } from '../controllers/statisticsController';

const router = Router();
<<<<<<< HEAD

router.get('/overview', statisticsController.overview);
router.get('/history', statisticsController.history);

=======
router.get('/overview', statisticsController.overview);
router.get('/history', statisticsController.history);
>>>>>>> origin/main
export default router;
