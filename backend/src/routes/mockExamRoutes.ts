import { Router } from 'express';
import { mockExamController } from '../controllers/mockExamController';

const router = Router();
router.get('/availability', mockExamController.availability);
export default router;
