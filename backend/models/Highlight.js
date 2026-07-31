const mongoose = require('mongoose');

// A single freehand stroke is an array of normalized {x, y} points (0..1 relative
// to the PDF page's unscaled viewport width/height), so it stays correct at any
// zoom level or screen size.
const PointSchema = new mongoose.Schema(
  { x: { type: Number, required: true }, y: { type: Number, required: true } },
  { _id: false }
);

const HighlightSchema = new mongoose.Schema(
  {
    pdf: { type: mongoose.Schema.Types.ObjectId, ref: 'Pdf', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    pageNumber: { type: Number, required: true, index: true },
    points: { type: [PointSchema], required: true },
    color: { type: String, default: 'rgba(255, 235, 59, 0.45)' },
    strokeWidth: { type: Number, default: 18 },
  },
  { timestamps: true }
);

HighlightSchema.index({ pdf: 1, pageNumber: 1 });

module.exports = mongoose.model('Highlight', HighlightSchema);
