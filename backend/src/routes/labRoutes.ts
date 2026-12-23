import { Router } from 'express';
import { labController } from '../controllers/labController';

const router = Router();
router.get('/', labController.catalog);
router.get('/sessions/:id', labController.get);
router.post('/sessions/:id/commands', labController.run);
router.post('/sessions/:id/assist', labController.assist);
router.post('/sessions/:id/check', labController.check);
router.post('/sessions/:id/hint', labController.hint);
router.post('/sessions/:id/reset', labController.reset);
router.post('/sessions/:id/submit', labController.submit);
router.get('/:labId/history', labController.history);
router.post('/:labId/sessions', labController.start);
export default router;
