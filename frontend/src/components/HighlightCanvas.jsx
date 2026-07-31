import React, { useEffect, useRef, useState, useCallback } from 'react';

// Distance from a point to a polyline segment set, used for eraser hit-testing.
function distanceToStroke(px, py, points) {
  let min = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const { x: x1, y: y1 } = points[i];
    const { x: x2, y: y2 } = points[i + 1];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const cx = x1 + t * dx;
    const cy = y1 + t * dy;
    const d = Math.hypot(px - cx, py - cy);
    if (d < min) min = d;
  }
  return min;
}

export default function HighlightCanvas({
  pdfDoc,
  pageNumber,
  mode,
  color,
  strokeWidth,
  highlights,
  onAddHighlight,
  onRemoveHighlight,
}) {
  const wrapperRef = useRef(null);
  const pdfCanvasRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  const [pageSize, setPageSize] = useState({ width: 0, height: 0 });
  const drawingRef = useRef(false);
  const currentStrokeRef = useRef([]);
  const renderTaskRef = useRef(null);

  // Render the PDF page into pdfCanvasRef, scaled to fill the wrapper's width.
  const renderPage = useCallback(async () => {
    if (!pdfDoc || !wrapperRef.current) return;
    const page = await pdfDoc.getPage(pageNumber);
    const containerWidth = wrapperRef.current.clientWidth;
    const unscaledViewport = page.getViewport({ scale: 1 });
    const scale = containerWidth / unscaledViewport.width;
    const viewport = page.getViewport({ scale });

    const canvas = pdfCanvasRef.current;
    const context = canvas.getContext('2d');
    canvas.width = viewport.width;
    canvas.height = viewport.height;

    const overlay = overlayCanvasRef.current;
    overlay.width = viewport.width;
    overlay.height = viewport.height;

    setPageSize({ width: viewport.width, height: viewport.height });

    if (renderTaskRef.current) {
      try {
        renderTaskRef.current.cancel();
      } catch {
        /* ignore */
      }
    }
    const task = page.render({ canvasContext: context, viewport });
    renderTaskRef.current = task;
    try {
      await task.promise;
    } catch (err) {
      if (err?.name !== 'RenderingCancelledException') throw err;
    }
  }, [pdfDoc, pageNumber]);

  useEffect(() => {
    renderPage();
  }, [renderPage]);

  // Re-render on container resize so it stays responsive.
  useEffect(() => {
    if (!wrapperRef.current) return;
    const ro = new ResizeObserver(() => renderPage());
    ro.observe(wrapperRef.current);
    return () => ro.disconnect();
  }, [renderPage]);

  // Redraw highlight overlay whenever highlights or page size change.
  useEffect(() => {
    const overlay = overlayCanvasRef.current;
    if (!overlay || pageSize.width === 0) return;
    const ctx = overlay.getContext('2d');
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    ctx.globalCompositeOperation = 'multiply';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    highlights.forEach((h) => {
      if (!h.points || h.points.length < 2) return;
      ctx.strokeStyle = h.color;
      ctx.lineWidth = Math.max(2, h.strokeWidth * overlay.width);
      ctx.beginPath();
      h.points.forEach((p, i) => {
        const x = p.x * overlay.width;
        const y = p.y * overlay.height;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
    ctx.globalCompositeOperation = 'source-over';
  }, [highlights, pageSize]);

  const getNormalizedPoint = (e) => {
    const overlay = overlayCanvasRef.current;
    const rect = overlay.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (clientY - rect.top) / rect.height)),
    };
  };

  const drawLivePreview = () => {
    const overlay = overlayCanvasRef.current;
    const ctx = overlay.getContext('2d');
    // Redraw saved highlights first, then the in-progress stroke on top.
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    ctx.globalCompositeOperation = 'multiply';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    highlights.forEach((h) => {
      if (!h.points || h.points.length < 2) return;
      ctx.strokeStyle = h.color;
      ctx.lineWidth = Math.max(2, h.strokeWidth * overlay.width);
      ctx.beginPath();
      h.points.forEach((p, i) => {
        const x = p.x * overlay.width;
        const y = p.y * overlay.height;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });

    const pts = currentStrokeRef.current;
    if (pts.length >= 2) {
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, strokeWidth * overlay.width);
      ctx.beginPath();
      pts.forEach((p, i) => {
        const x = p.x * overlay.width;
        const y = p.y * overlay.height;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  const eraseNear = (point) => {
    const overlay = overlayCanvasRef.current;
    const radius = 0.02 * overlay.width; // px, roughly a touch-friendly radius
    const hit = highlights.find((h) => distanceToStroke(point.x * overlay.width, point.y * overlay.height, h.points.map((p) => ({ x: p.x * overlay.width, y: p.y * overlay.height }))) < radius);
    if (hit) onRemoveHighlight(hit._id);
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    const point = getNormalizedPoint(e);
    if (mode === 'erase') {
      drawingRef.current = true;
      eraseNear(point);
      return;
    }
    drawingRef.current = true;
    currentStrokeRef.current = [point];
  };

  const handlePointerMove = (e) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    const point = getNormalizedPoint(e);
    if (mode === 'erase') {
      eraseNear(point);
      return;
    }
    currentStrokeRef.current.push(point);
    drawLivePreview();
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (mode === 'draw' && currentStrokeRef.current.length >= 2) {
      onAddHighlight(pageNumber, currentStrokeRef.current, color, strokeWidth);
    }
    currentStrokeRef.current = [];
  };

  return (
    <div className="pdf-page-wrapper" ref={wrapperRef}>
      <div className="pdf-page-number">Page {pageNumber}</div>
      <div className="pdf-canvas-stack" style={{ height: pageSize.height || undefined }}>
        <canvas ref={pdfCanvasRef} className="pdf-canvas" />
        <canvas
          ref={overlayCanvasRef}
          className={`highlight-canvas ${mode === 'erase' ? 'highlight-canvas-erase' : 'highlight-canvas-draw'}`}
          onMouseDown={handlePointerDown}
          onMouseMove={handlePointerMove}
          onMouseUp={handlePointerUp}
          onMouseLeave={handlePointerUp}
          onTouchStart={handlePointerDown}
          onTouchMove={handlePointerMove}
          onTouchEnd={handlePointerUp}
        />
      </div>
    </div>
  );
}
