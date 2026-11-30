import { Router } from 'express';
import multer from 'multer';
import { questionController } from '../controllers/questionController';

const router = Router();
const exhibitUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
router.get('/', questionController.list);
router.get('/summary', questionController.summary);
router.post('/assign-topics', questionController.assignTopics);
router.get('/:id', questionController.getById);
router.patch('/:id', questionController.update);
router.get('/:id/images/:kind', questionController.image);
router.post('/:id/exhibit', exhibitUpload.single('file'), questionController.approveExhibit);
router.delete('/:id/exhibit', questionController.revokeExhibit);
export default router;
