import { Router } from 'express';
import multer from 'multer';
import { importController } from '../controllers/importController';
import { AppError } from '../types/api';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    const isCsv = file.originalname.toLowerCase().endsWith('.csv') || ['text/csv', 'application/vnd.ms-excel'].includes(file.mimetype);
    if (!isCsv) return callback(new AppError('INVALID_FILE_TYPE', 'Only CSV files are accepted', 415));
    callback(null, true);
  },
});

router.post('/questions', upload.single('file'), importController.importQuestions);
export default router;
