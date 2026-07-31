import React from 'react';

const COLORS = [
  { name: 'Yellow', value: 'rgba(255, 235, 59, 0.45)' },
  { name: 'Green', value: 'rgba(76, 217, 100, 0.45)' },
  { name: 'Pink', value: 'rgba(255, 105, 180, 0.4)' },
  { name: 'Blue', value: 'rgba(64, 156, 255, 0.4)' },
];

const THICKNESS = [
  { name: 'Thin', value: 0.007 },
  { name: 'Medium', value: 0.013 },
  { name: 'Thick', value: 0.022 },
];

export default function Toolbar({
  mode,
  setMode,
  color,
  setColor,
  strokeWidth,
  setStrokeWidth,
  onClearPage,
  saving,
}) {
  return (
    <div className="toolbar">
      <div className="toolbar-group">
        <button
          className={`btn toolbar-btn ${mode === 'draw' ? 'toolbar-btn-active' : ''}`}
          onClick={() => setMode('draw')}
          title="Highlight"
        >
          🖊 Highlight
        </button>
        <button
          className={`btn toolbar-btn ${mode === 'erase' ? 'toolbar-btn-active' : ''}`}
          onClick={() => setMode('erase')}
          title="Eraser"
        >
          🧽 Eraser
        </button>
      </div>

      {mode === 'draw' && (
        <>
          <div className="toolbar-group">
            {COLORS.map((c) => (
              <button
                key={c.value}
                className={`color-swatch ${color === c.value ? 'color-swatch-active' : ''}`}
                style={{ background: c.value }}
                title={c.name}
                onClick={() => setColor(c.value)}
              />
            ))}
          </div>

          <div className="toolbar-group">
            {THICKNESS.map((t) => (
              <button
                key={t.value}
                className={`btn toolbar-btn-sm ${strokeWidth === t.value ? 'toolbar-btn-active' : ''}`}
                onClick={() => setStrokeWidth(t.value)}
              >
                {t.name}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="toolbar-group toolbar-group-right">
        {saving && <span className="saving-indicator">Saving…</span>}
        <button className="btn btn-ghost toolbar-btn-sm" onClick={onClearPage}>
          Clear page
        </button>
      </div>
    </div>
  );
}
