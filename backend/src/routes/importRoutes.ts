import { Router } from 'express';
import multer from 'multer';
import { importController } from '../controllers/importController';
import { dataPaths, ensureDataDirs } from '../config/dataPaths';
import { env } from '../config/env';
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

ensureDataDirs();
const archiveUpload = multer({
  storage: multer.diskStorage({ destination: dataPaths.uploads() }),
  limits: { fileSize: env.MAX_ARCHIVE_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const isZip = file.originalname.toLowerCase().endsWith('.zip');
    if (!isZip) return callback(new AppError('INVALID_FILE_TYPE', 'Only .zip archives are accepted', 415));
    callback(null, true);
  },
});

router.post('/questions', upload.single('file'), importController.importQuestions);
router.post('/archive', archiveUpload.single('file'), importController.previewArchive);
router.get('/archive/:token', importController.getArchivePreview);
router.post('/archive/:token/commit', importController.commitArchive);
router.delete('/archive/:token', importController.discardArchive);
export default router;
