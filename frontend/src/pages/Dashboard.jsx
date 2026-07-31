import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios.js';
import PdfCard from '../components/PdfCard.jsx';

export default function Dashboard() {
  const navigate = useNavigate();
  const [link, setLink] = useState('');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const [pdfs, setPdfs] = useState([]);
  const [loadingList, setLoadingList] = useState(true);

  const loadPdfs = async () => {
    setLoadingList(true);
    try {
      const res = await api.get('/pdfs');
      setPdfs(res.data.pdfs);
    } catch {
      setError('Could not load your PDF history.');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadPdfs();
  }, []);

  const handleAddLink = async (e) => {
    e.preventDefault();
    if (!link.trim()) return;
    setError('');
    setAdding(true);
    try {
      const res = await api.post('/pdfs/link', { url: link.trim() });
      setLink('');
      navigate(`/pdf/${res.data.pdf._id}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not add that PDF link.');
    } finally {
      setAdding(false);
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setAdding(true);
    try {
      const formData = new FormData();
      formData.append('pdf', file);
      formData.append('title', file.name);
      const res = await api.post('/pdfs/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      navigate(`/pdf/${res.data.pdf._id}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not upload that PDF.');
    } finally {
      setAdding(false);
      e.target.value = '';
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this PDF and all its highlights?')) return;
    try {
      await api.delete(`/pdfs/${id}`);
      setPdfs((prev) => prev.filter((p) => p._id !== id));
    } catch {
      setError('Could not delete that PDF.');
    }
  };

  return (
    <div className="dashboard">
      <section className="add-pdf-section">
        <h1>Add a PDF</h1>
        <p className="section-subtitle">Paste a link to any PDF, or upload a file from your device.</p>

        {error && <div className="alert alert-error">{error}</div>}

        <form className="link-form" onSubmit={handleAddLink}>
          <input
            type="url"
            placeholder="https://example.com/document.pdf"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            disabled={adding}
          />
          <button className="btn btn-primary" type="submit" disabled={adding || !link.trim()}>
            {adding ? 'Adding...' : 'Open PDF'}
          </button>
        </form>

        <div className="upload-row">
          <span className="or-divider">or</span>
          <label className="btn btn-secondary upload-btn">
            Upload PDF from device
            <input type="file" accept="application/pdf" hidden onChange={handleUpload} disabled={adding} />
          </label>
        </div>
      </section>

      <section className="my-pdfs-section">
        <h2>My PDFs</h2>
        {loadingList ? (
          <p className="section-subtitle">Loading your history...</p>
        ) : pdfs.length === 0 ? (
          <p className="empty-state">No PDFs yet. Add one above to get started.</p>
        ) : (
          <div className="pdf-grid">
            {pdfs.map((pdf) => (
              <PdfCard key={pdf._id} pdf={pdf} onDelete={handleDelete} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
