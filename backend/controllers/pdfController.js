const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const Pdf = require('../models/Pdf');
const Highlight = require('../models/Highlight');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');

function guessTitleFromUrl(url) {
  try {
    const clean = url.split('?')[0].split('#')[0];
    const last = clean.substring(clean.lastIndexOf('/') + 1);
    return decodeURIComponent(last || 'document.pdf');
  } catch {
    return 'document.pdf';
  }
}

// POST /api/pdfs/link  { url, title? }
// Downloads the remote PDF server-side (avoids browser CORS issues) and stores
// a local copy so viewing/highlighting works reliably even if the source link
// later goes offline or blocks embedding.
exports.addFromLink = async (req, res, next) => {
  try {
    const { url, title } = req.body;
    if (!url || !/^https?:\/\//i.test(url)) {
      return res.status(400).json({ message: 'Please provide a valid http(s) PDF URL.' });
    }

    const maxBytes = (Number(process.env.MAX_PDF_SIZE_MB) || 50) * 1024 * 1024;

    const response = await axios.get(url, {
      responseType: 'arraybuffer',
      maxContentLength: maxBytes,
      maxBodyLength: maxBytes,
      timeout: 20000,
      headers: { Accept: 'application/pdf,*/*' },
      validateStatus: (s) => s >= 200 && s < 300,
    });

    const contentType = (response.headers['content-type'] || '').toLowerCase();
    const looksLikePdf =
      contentType.includes('pdf') ||
      url.toLowerCase().endsWith('.pdf') ||
      Buffer.from(response.data.slice(0, 5)).toString('ascii') === '%PDF-';

    if (!looksLikePdf) {
      return res.status(400).json({ message: 'That link does not appear to point to a PDF file.' });
    }

    if (response.data.byteLength > maxBytes) {
      return res.status(413).json({ message: `PDF exceeds the ${process.env.MAX_PDF_SIZE_MB || 50}MB limit.` });
    }

    const storedFileName = `${uuidv4()}.pdf`;
    fs.writeFileSync(path.join(UPLOAD_DIR, storedFileName), response.data);

    const pdf = await Pdf.create({
      user: req.userId,
      title: title?.trim() || guessTitleFromUrl(url),
      sourceType: 'link',
      originalUrl: url,
      storedFileName,
      fileSizeBytes: response.data.byteLength,
    });

    res.status(201).json({ pdf });
  } catch (err) {
    if (err.code === 'ERR_FR_MAX_CONTENT_LENGTH_EXCEEDED') {
      return res.status(413).json({ message: 'PDF file is too large.' });
    }
    if (err.response) {
      return res.status(400).json({ message: `Could not fetch that link (server responded ${err.response.status}).` });
    }
    if (err.request) {
      return res.status(400).json({ message: 'Could not reach that link. Check the URL and try again.' });
    }
    next(err);
  }
};

// POST /api/pdfs/upload  (multipart/form-data, field name "pdf")
exports.addFromUpload = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No PDF file was uploaded.' });
    }

    const pdf = await Pdf.create({
      user: req.userId,
      title: req.body.title?.trim() || req.file.originalname || 'document.pdf',
      sourceType: 'upload',
      storedFileName: req.file.filename,
      fileSizeBytes: req.file.size,
    });

    res.status(201).json({ pdf });
  } catch (err) {
    next(err);
  }
};

// GET /api/pdfs  -> the logged-in user's PDF history ("MyPdf")
exports.listMine = async (req, res, next) => {
  try {
    const pdfs = await Pdf.find({ user: req.userId }).sort({ lastOpenedAt: -1 });
    res.json({ pdfs });
  } catch (err) {
    next(err);
  }
};

// GET /api/pdfs/:id  -> metadata, also bumps lastOpenedAt
exports.getOne = async (req, res, next) => {
  try {
    const pdf = await Pdf.findOne({ _id: req.params.id, user: req.userId });
    if (!pdf) return res.status(404).json({ message: 'PDF not found.' });
    pdf.lastOpenedAt = new Date();
    await pdf.save();
    res.json({ pdf });
  } catch (err) {
    next(err);
  }
};

// GET /api/pdfs/:id/file -> streams the actual PDF binary
exports.getFile = async (req, res, next) => {
  try {
    const pdf = await Pdf.findOne({ _id: req.params.id, user: req.userId });
    if (!pdf) return res.status(404).json({ message: 'PDF not found.' });

    const filePath = path.join(UPLOAD_DIR, pdf.storedFileName);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'Stored file is missing on the server.' });
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${pdf.title.replace(/"/g, '')}"`);
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    next(err);
  }
};

// PATCH /api/pdfs/:id  { pageCount, title }
exports.update = async (req, res, next) => {
  try {
    const pdf = await Pdf.findOne({ _id: req.params.id, user: req.userId });
    if (!pdf) return res.status(404).json({ message: 'PDF not found.' });

    if (typeof req.body.pageCount === 'number') pdf.pageCount = req.body.pageCount;
    if (typeof req.body.title === 'string' && req.body.title.trim()) pdf.title = req.body.title.trim();
    await pdf.save();
    res.json({ pdf });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/pdfs/:id -> removes pdf, its file, and its highlights
exports.remove = async (req, res, next) => {
  try {
    const pdf = await Pdf.findOne({ _id: req.params.id, user: req.userId });
    if (!pdf) return res.status(404).json({ message: 'PDF not found.' });

    const filePath = path.join(UPLOAD_DIR, pdf.storedFileName);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    await Highlight.deleteMany({ pdf: pdf._id });
    await pdf.deleteOne();

    res.json({ message: 'PDF deleted.' });
  } catch (err) {
    next(err);
  }
};
