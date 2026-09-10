import { Router } from 'express';
import multer from 'multer';
import { importController } from '../controllers/importController';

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

export default router;
