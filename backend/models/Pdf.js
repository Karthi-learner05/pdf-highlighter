const mongoose = require('mongoose');

const PdfSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true },
    sourceType: { type: String, enum: ['link', 'upload'], required: true },
    originalUrl: { type: String }, // original link, if added via link
    storedFileName: { type: String, required: true }, // filename on disk under /uploads
    fileSizeBytes: { type: Number },
    pageCount: { type: Number, default: 0 },
    lastOpenedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Pdf', PdfSchema);
