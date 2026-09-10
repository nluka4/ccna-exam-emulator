import { Router } from 'express';
import multer from 'multer';
import { importController } from '../controllers/importController';
<<<<<<< HEAD

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype !== 'text/csv' && !file.originalname.toLowerCase().endsWith('.csv')) {
      return cb(new Error('Only .csv files are accepted'));
    }
    cb(null, true);
  },
});

const router = Router();

router.post('/questions', upload.single('file'), importController.importQuestions);

=======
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
>>>>>>> origin/main
export default router;
