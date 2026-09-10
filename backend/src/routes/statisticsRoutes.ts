import { Router } from 'express';
import { statisticsController } from '../controllers/statisticsController';

const router = Router();

router.get('/overview', statisticsController.overview);
router.get('/history', statisticsController.history);

export default router;
