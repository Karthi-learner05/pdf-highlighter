const express = require('express');
const multer = require('multer');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const router = express.Router();
const auth = require('../middleware/auth');
const pdfController = require('../controllers/pdfController');
const highlightController = require('../controllers/highlightController');

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, '..', 'uploads')),
  filename: (req, file, cb) => cb(null, `${uuidv4()}.pdf`),
});

const upload = multer({
  storage,
  limits: { fileSize: (Number(process.env.MAX_PDF_SIZE_MB) || 50) * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed.'));
    }
  },
});

router.use(auth);

router.get('/', pdfController.listMine);
router.post('/link', pdfController.addFromLink);
router.post('/upload', upload.single('pdf'), pdfController.addFromUpload);
router.get('/:id', pdfController.getOne);
router.get('/:id/file', pdfController.getFile);
router.patch('/:id', pdfController.update);
router.delete('/:id', pdfController.remove);

router.get('/:pdfId/highlights', highlightController.list);
router.post('/:pdfId/highlights', highlightController.create);
router.delete('/:pdfId/highlights/:highlightId', highlightController.remove);
router.delete('/:pdfId/highlights', highlightController.clearPage);

module.exports = router;
