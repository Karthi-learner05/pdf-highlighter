import React from 'react';
import { useNavigate } from 'react-router-dom';

function formatDate(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatSize(bytes) {
  if (!bytes) return '';
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

export default function PdfCard({ pdf, onDelete }) {
  const navigate = useNavigate();

  return (
    <div className="pdf-card" onClick={() => navigate(`/pdf/${pdf._id}`)}>
      <div className="pdf-card-icon">PDF</div>
      <div className="pdf-card-body">
        <h3 title={pdf.title}>{pdf.title}</h3>
        <p className="pdf-card-meta">
          {pdf.sourceType === 'link' ? 'Added from link' : 'Uploaded'} · {formatDate(pdf.lastOpenedAt)}
          {pdf.pageCount ? ` · ${pdf.pageCount} pages` : ''}
          {pdf.fileSizeBytes ? ` · ${formatSize(pdf.fileSizeBytes)}` : ''}
        </p>
      </div>
      <button
        className="btn btn-icon-danger"
        title="Delete"
        onClick={(e) => {
          e.stopPropagation();
          onDelete(pdf._id);
        }}
      >
        ✕
      </button>
    </div>
  );
}
