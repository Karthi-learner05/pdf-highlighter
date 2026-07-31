const Highlight = require('../models/Highlight');
const Pdf = require('../models/Pdf');

async function assertOwnership(pdfId, userId) {
  const pdf = await Pdf.findOne({ _id: pdfId, user: userId });
  return pdf;
}

// GET /api/pdfs/:pdfId/highlights  -> all highlights for the pdf, grouped isn't
// necessary server-side; frontend groups by pageNumber.
exports.list = async (req, res, next) => {
  try {
    const pdf = await assertOwnership(req.params.pdfId, req.userId);
    if (!pdf) return res.status(404).json({ message: 'PDF not found.' });

    const highlights = await Highlight.find({ pdf: pdf._id, user: req.userId }).sort({ pageNumber: 1, createdAt: 1 });
    res.json({ highlights });
  } catch (err) {
    next(err);
  }
};

// POST /api/pdfs/:pdfId/highlights  { pageNumber, points, color, strokeWidth }
// Creates one new freehand stroke.
exports.create = async (req, res, next) => {
  try {
    const pdf = await assertOwnership(req.params.pdfId, req.userId);
    if (!pdf) return res.status(404).json({ message: 'PDF not found.' });

    const { pageNumber, points, color, strokeWidth } = req.body;
    if (!pageNumber || !Array.isArray(points) || points.length < 2) {
      return res.status(400).json({ message: 'pageNumber and at least 2 points are required.' });
    }

    const highlight = await Highlight.create({
      pdf: pdf._id,
      user: req.userId,
      pageNumber,
      points,
      color: color || undefined,
      strokeWidth: strokeWidth || undefined,
    });

    res.status(201).json({ highlight });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/pdfs/:pdfId/highlights/:highlightId  -> used by the eraser
exports.remove = async (req, res, next) => {
  try {
    const pdf = await assertOwnership(req.params.pdfId, req.userId);
    if (!pdf) return res.status(404).json({ message: 'PDF not found.' });

    const highlight = await Highlight.findOneAndDelete({
      _id: req.params.highlightId,
      pdf: pdf._id,
      user: req.userId,
    });
    if (!highlight) return res.status(404).json({ message: 'Highlight not found.' });

    res.json({ message: 'Highlight removed.' });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/pdfs/:pdfId/highlights?page=3  -> clear all highlights on a page (optional bulk erase)
exports.clearPage = async (req, res, next) => {
  try {
    const pdf = await assertOwnership(req.params.pdfId, req.userId);
    if (!pdf) return res.status(404).json({ message: 'PDF not found.' });

    const page = Number(req.query.page);
    if (!page) return res.status(400).json({ message: 'page query param is required.' });

    await Highlight.deleteMany({ pdf: pdf._id, user: req.userId, pageNumber: page });
    res.json({ message: 'Page highlights cleared.' });
  } catch (err) {
    next(err);
  }
};
