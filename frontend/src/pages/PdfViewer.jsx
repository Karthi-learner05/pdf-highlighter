import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.js?url';
import api from '../api/axios.js';
import Toolbar from '../components/Toolbar.jsx';
import HighlightCanvas from '../components/HighlightCanvas.jsx';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export default function PdfViewer() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [mode, setMode] = useState('draw');
  const [color, setColor] = useState('rgba(255, 235, 59, 0.45)');
  const [strokeWidth, setStrokeWidth] = useState(0.013);
  const [highlightsByPage, setHighlightsByPage] = useState({});
  const [saving, setSaving] = useState(false);

  const pdfIdRef = useRef(id);
  pdfIdRef.current = id;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError('');
      try {
        const metaRes = await api.get(`/pdfs/${id}`);
        if (cancelled) return;
        setTitle(metaRes.data.pdf.title);

        const fileRes = await api.get(`/pdfs/${id}/file`, { responseType: 'arraybuffer' });
        if (cancelled) return;

        const loadingTask = pdfjsLib.getDocument({ data: fileRes.data });
        const doc = await loadingTask.promise;
        if (cancelled) return;

        setPdfDoc(doc);
        setNumPages(doc.numPages);
        api.patch(`/pdfs/${id}`, { pageCount: doc.numPages }).catch(() => {});

        const hlRes = await api.get(`/pdfs/${id}/highlights`);
        if (cancelled) return;
        const grouped = {};
        hlRes.data.highlights.forEach((h) => {
          grouped[h.pageNumber] = grouped[h.pageNumber] || [];
          grouped[h.pageNumber].push(h);
        });
        setHighlightsByPage(grouped);
      } catch (err) {
        if (!cancelled) setError(err.response?.data?.message || 'Could not load this PDF.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const handleAddHighlight = async (pageNumber, points, hColor, hStrokeWidth) => {
    setSaving(true);
    // Optimistic local id so it renders immediately; replaced once saved.
    const tempId = `temp-${Date.now()}`;
    const optimistic = { _id: tempId, pageNumber, points, color: hColor, strokeWidth: hStrokeWidth };
    setHighlightsByPage((prev) => ({
      ...prev,
      [pageNumber]: [...(prev[pageNumber] || []), optimistic],
    }));

    try {
      const res = await api.post(`/pdfs/${pdfIdRef.current}/highlights`, {
        pageNumber,
        points,
        color: hColor,
        strokeWidth: hStrokeWidth,
      });
      setHighlightsByPage((prev) => ({
        ...prev,
        [pageNumber]: (prev[pageNumber] || []).map((h) => (h._id === tempId ? res.data.highlight : h)),
      }));
    } catch {
      setHighlightsByPage((prev) => ({
        ...prev,
        [pageNumber]: (prev[pageNumber] || []).filter((h) => h._id !== tempId),
      }));
      setError('Could not save that highlight. Check your connection.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveHighlight = async (highlightId) => {
    let pageOfHighlight = null;
    setHighlightsByPage((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((page) => {
        if (next[page].some((h) => h._id === highlightId)) {
          pageOfHighlight = page;
          next[page] = next[page].filter((h) => h._id !== highlightId);
        }
      });
      return next;
    });
    if (String(highlightId).startsWith('temp-')) return;
    try {
      await api.delete(`/pdfs/${pdfIdRef.current}/highlights/${highlightId}`);
    } catch {
      setError('Could not remove that highlight on the server.');
    }
  };

  const handleClearPage = async (pageNumber) => {
    if (!window.confirm(`Clear all highlights on page ${pageNumber}?`)) return;
    setHighlightsByPage((prev) => ({ ...prev, [pageNumber]: [] }));
    try {
      await api.delete(`/pdfs/${pdfIdRef.current}/highlights?page=${pageNumber}`);
    } catch {
      setError('Could not clear that page on the server.');
    }
  };

  const [activePage, setActivePage] = useState(1);

  if (loading) return <div className="page-loading">Loading PDF…</div>;
  if (error && !pdfDoc) {
    return (
      <div className="viewer-error">
        <p>{error}</p>
        <button className="btn btn-secondary" onClick={() => navigate('/')}>
          Back to My PDFs
        </button>
      </div>
    );
  }

  return (
    <div className="pdf-viewer">
      <div className="pdf-viewer-header">
        <button className="btn btn-ghost" onClick={() => navigate('/')}>
          ← My PDFs
        </button>
        <h1 title={title}>{title}</h1>
      </div>

      <Toolbar
        mode={mode}
        setMode={setMode}
        color={color}
        setColor={setColor}
        strokeWidth={strokeWidth}
        setStrokeWidth={setStrokeWidth}
        onClearPage={() => handleClearPage(activePage)}
        saving={saving}
      />

      {error && <div className="alert alert-error viewer-inline-error">{error}</div>}

      <div className="pdf-pages">
        {Array.from({ length: numPages }, (_, i) => i + 1).map((pageNumber) => (
          <div key={pageNumber} onMouseEnter={() => setActivePage(pageNumber)}>
            <HighlightCanvas
              pdfDoc={pdfDoc}
              pageNumber={pageNumber}
              mode={mode}
              color={color}
              strokeWidth={strokeWidth}
              highlights={highlightsByPage[pageNumber] || []}
              onAddHighlight={handleAddHighlight}
              onRemoveHighlight={handleRemoveHighlight}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
