// ---- Drawing / Annotation Layer ----

const DRAW_COLORS = ["#1a1a1a", "#e63946", "#2a9d8f", "#3b82f6", "#f59e0b", "#7c3aed"];
const DRAW_WIDTHS  = [2, 4, 7];

function duid() { return "dr-" + Math.random().toString(36).slice(2, 9); }

function smoothPath(pts) {
  if (!pts.length) return "";
  if (pts.length === 1) return `M${pts[0][0]},${pts[0][1]}`;
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += ` Q${pts[i][0]},${pts[i][1]} ${mx},${my}`;
  }
  const l = pts[pts.length - 1];
  return d + ` L${l[0]},${l[1]}`;
}

function arrowGeom(x1, y1, x2, y2, w) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 6) return null;
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hs = Math.min(18, len * 0.35) + w;
  return {
    line: [x1, y1, x2, y2],
    head: [
      x2, y2,
      x2 + hs * Math.cos(a + 2.356), y2 + hs * Math.sin(a + 2.356),
      x2 + hs * Math.cos(a - 2.356), y2 + hs * Math.sin(a - 2.356),
    ],
  };
}

function hexAlpha(hex, a) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${a})`;
}

function textSize(width) { return width * 3 + 8; }

function DrawingLayer({ subject, store, containerRef, toolState, actionsRef }) {
  const { active, tool, color, width, sectionId } = toolState;
  const drawings = (subject.drawings || []).filter(d => d.sectionId === sectionId);

  const [live, setLive]             = React.useState(null);
  const [liveText, setLiveText]     = React.useState(null);
  const [selectedId, setSelectedId] = React.useState(null);
  const [dragOffset, setDragOffset] = React.useState(null); // { id, dx, dy } during drag

  const rafRef   = React.useRef(null);
  const ptsRef   = React.useRef([]);
  const startRef = React.useRef(null);
  const endRef   = React.useRef(null);

  // Always-current refs — long-lived handlers read these instead of capturing stale values
  const toolStateRef      = React.useRef(toolState); toolStateRef.current = toolState;
  const storeRef          = React.useRef(store);     storeRef.current = store;
  const subjectRef        = React.useRef(subject);   subjectRef.current = subject;
  const setLiveRef        = React.useRef(setLive);   setLiveRef.current = setLive;
  const setLiveTextRef    = React.useRef(setLiveText); setLiveTextRef.current = setLiveText;
  const setSelectedIdRef  = React.useRef(setSelectedId); setSelectedIdRef.current = setSelectedId;
  const setDragOffsetRef  = React.useRef(setDragOffset); setDragOffsetRef.current = setDragOffset;
  const liveTextRef       = React.useRef(null);
  const selectedIdRef     = React.useRef(null);
  const undoStackRef      = React.useRef([]);
  const redoStackRef      = React.useRef([]);
  const clipboardRef      = React.useRef(null);

  // Re-assigned every render so handlers always get the freshest logic + data
  const pushUndoRef = React.useRef(null);
  pushUndoRef.current = () => {
    const cur = (subjectRef.current.drawings || []).filter(d => d.sectionId === toolStateRef.current.sectionId);
    undoStackRef.current = [...undoStackRef.current, cur].slice(-30);
    redoStackRef.current = [];
  };

  const doUndoRef = React.useRef(null);
  doUndoRef.current = () => {
    if (!undoStackRef.current.length) return;
    const prev = undoStackRef.current[undoStackRef.current.length - 1];
    const cur  = (subjectRef.current.drawings || []).filter(d => d.sectionId === toolStateRef.current.sectionId);
    undoStackRef.current = undoStackRef.current.slice(0, -1);
    redoStackRef.current = [...redoStackRef.current, cur];
    storeRef.current.replaceDrawings(subjectRef.current.id, toolStateRef.current.sectionId, prev);
  };

  const doRedoRef = React.useRef(null);
  doRedoRef.current = () => {
    if (!redoStackRef.current.length) return;
    const next = redoStackRef.current[redoStackRef.current.length - 1];
    const cur  = (subjectRef.current.drawings || []).filter(d => d.sectionId === toolStateRef.current.sectionId);
    redoStackRef.current = redoStackRef.current.slice(0, -1);
    undoStackRef.current = [...undoStackRef.current, cur];
    storeRef.current.replaceDrawings(subjectRef.current.id, toolStateRef.current.sectionId, next);
  };

  // Expose undo/redo to the toolbar via actionsRef (runs every render so counts stay fresh)
  React.useEffect(() => {
    if (actionsRef) actionsRef.current = {
      undo: () => doUndoRef.current(),
      redo: () => doRedoRef.current(),
    };
  });

  // Reset all transient state when section changes or draw mode exits
  React.useEffect(() => {
    setLive(null); setLiveText(null); liveTextRef.current = null;
    setSelectedId(null); selectedIdRef.current = null;
    setDragOffset(null);
    undoStackRef.current = []; redoStackRef.current = [];
  }, [active, sectionId]);

  // Keyboard shortcuts (active while draw mode is on)
  React.useEffect(() => {
    function onKeyDown(e) {
      if (!toolStateRef.current.active) return;
      const mod = e.ctrlKey || e.metaKey;
      const inText = document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA';

      if (mod && !e.shiftKey && e.key === 'z') { e.preventDefault(); doUndoRef.current(); return; }
      if (mod && (e.key === 'y' || (e.shiftKey && e.key === 'z'))) { e.preventDefault(); doRedoRef.current(); return; }

      if (mod && e.key === 'c' && selectedIdRef.current) {
        const d = (subjectRef.current.drawings || []).find(d => d.id === selectedIdRef.current);
        if (d) clipboardRef.current = d;
        return;
      }
      if (mod && e.key === 'v' && clipboardRef.current) {
        e.preventDefault();
        const orig = clipboardRef.current;
        pushUndoRef.current();
        storeRef.current.addDrawing(subjectRef.current.id, {
          ...orig, id: duid(),
          tx: (orig.tx || 0) + 20, ty: (orig.ty || 0) + 20,
        });
        return;
      }
      if (!inText && (e.key === 'Delete' || e.key === 'Backspace') && selectedIdRef.current) {
        e.preventDefault();
        pushUndoRef.current();
        storeRef.current.deleteDrawing(subjectRef.current.id, selectedIdRef.current);
        selectedIdRef.current = null; setSelectedIdRef.current(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Single long-lived mousedown listener — SVG stays pointer-events: none
  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    function cpt(e) {
      const r = el.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    }

    function onMouseDown(e) {
      const ts = toolStateRef.current;
      if (!ts.active || e.button !== 0) return;
      if (ts.tool === "eraser") return;
      if (e.target.closest("button, input, select, textarea, a, [tabindex]")) return;

      const { tool, color, width, sectionId } = ts;
      const p = cpt(e);

      // ── SELECT ──────────────────────────────────────────────
      if (tool === "select") {
        const drawingEl = e.target.closest('[data-drawing-id]');
        const drawingId = drawingEl?.getAttribute('data-drawing-id') || null;

        if (drawingId) {
          e.preventDefault();
          selectedIdRef.current = drawingId;
          setSelectedIdRef.current(drawingId);

          const drawing = (subjectRef.current.drawings || []).find(d => d.id === drawingId);
          if (!drawing) return;

          const origTx = drawing.tx || 0, origTy = drawing.ty || 0;
          const startX = e.clientX,       startY = e.clientY;
          let dx = 0, dy = 0, moved = false;

          function onMove(ev) {
            dx = ev.clientX - startX; dy = ev.clientY - startY;
            if (dx || dy) moved = true;
            if (rafRef.current) return;
            rafRef.current = requestAnimationFrame(() => {
              rafRef.current = null;
              setDragOffsetRef.current({ id: drawingId, dx, dy });
            });
          }
          function onUp() {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
            if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
            setDragOffsetRef.current(null);
            if (moved) {
              pushUndoRef.current();
              storeRef.current.updateDrawing(subjectRef.current.id, drawingId, { tx: origTx + dx, ty: origTy + dy });
            }
          }
          window.addEventListener('mousemove', onMove);
          window.addEventListener('mouseup', onUp);
        } else {
          selectedIdRef.current = null; setSelectedIdRef.current(null);
        }
        return;
      }

      e.preventDefault();

      // ── TEXT ────────────────────────────────────────────────
      if (tool === "text") {
        if (liveTextRef.current) return;
        const lt = { x: p[0], y: p[1], color, fontSize: textSize(width), sectionId };
        liveTextRef.current = lt;
        setLiveTextRef.current(lt);
        return;
      }

      // ── PEN / HIGHLIGHT ─────────────────────────────────────
      if (tool === "pen" || tool === "highlight") {
        const col = tool === "highlight" ? hexAlpha(color, 0.35) : color;
        const w   = tool === "highlight" ? width * 5 : width;
        ptsRef.current = [p];
        setLiveRef.current({ type: tool, pts: [p], color: col, width: w });

        function onMove(ev) {
          ptsRef.current = [...ptsRef.current, cpt(ev)];
          if (rafRef.current) return;
          rafRef.current = requestAnimationFrame(() => {
            rafRef.current = null;
            setLiveRef.current(l => l ? { ...l, pts: ptsRef.current } : null);
          });
        }
        function onUp() {
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
          if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
          setLiveRef.current(null);
          if (ptsRef.current.length >= 2) {
            pushUndoRef.current();
            storeRef.current.addDrawing(subjectRef.current.id, {
              id: duid(), sectionId, type: tool,
              d: smoothPath(ptsRef.current), color: col, width: w,
            });
          }
        }
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
        return;
      }

      // ── ARROW ───────────────────────────────────────────────
      if (tool === "arrow") {
        startRef.current = p; endRef.current = p;
        setLiveRef.current({ type: "arrow", x1: p[0], y1: p[1], x2: p[0], y2: p[1], color, width });

        function onMove(ev) {
          endRef.current = cpt(ev);
          if (rafRef.current) return;
          rafRef.current = requestAnimationFrame(() => {
            rafRef.current = null;
            const ep = endRef.current;
            setLiveRef.current(l => l ? { ...l, x2: ep[0], y2: ep[1] } : null);
          });
        }
        function onUp(ev) {
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
          if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
          setLiveRef.current(null);
          const ep = cpt(ev);
          if (Math.hypot(ep[0] - startRef.current[0], ep[1] - startRef.current[1]) >= 10) {
            pushUndoRef.current();
            storeRef.current.addDrawing(subjectRef.current.id, {
              id: duid(), sectionId, type: "arrow",
              x1: startRef.current[0], y1: startRef.current[1],
              x2: ep[0], y2: ep[1], color, width,
            });
          }
        }
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
      }
    }

    el.addEventListener("mousedown", onMouseDown);
    return () => el.removeEventListener("mousedown", onMouseDown);
  }, []);

  // Cursor
  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (active) {
      el.style.cursor = tool === "eraser" ? "cell" : tool === "text" ? "text" : tool === "select" ? "default" : "crosshair";
    } else {
      el.style.cursor = "";
    }
  }, [active, tool]);

  function commitText(text) {
    const lt = liveTextRef.current;
    liveTextRef.current = null; setLiveText(null);
    if (lt && text.trim()) {
      pushUndoRef.current();
      storeRef.current.addDrawing(subjectRef.current.id, {
        id: duid(), sectionId: lt.sectionId, type: "text",
        x: lt.x, y: lt.y, text: text.trim(), color: lt.color, fontSize: lt.fontSize,
      });
    }
  }

  return (
    <>
      <svg style={{
        position: "absolute", left: 0, top: 0, width: "100%", height: "100%",
        overflow: "visible", pointerEvents: "none", zIndex: 20,
      }}>
        {drawings.map(d => (
          <DrawnEl key={d.id} d={d}
            erasing={active && tool === "eraser"}
            selecting={active && tool === "select"}
            selected={d.id === selectedId}
            dragOffset={dragOffset?.id === d.id ? dragOffset : null}
            onErase={() => { pushUndoRef.current(); store.deleteDrawing(subject.id, d.id); }}
          />
        ))}
        {live && <LiveEl live={live} />}
      </svg>
      {liveText && (
        <LiveTextInput
          liveText={liveText}
          onCommit={commitText}
          onCancel={() => { liveTextRef.current = null; setLiveText(null); }}
        />
      )}
    </>
  );
}

function LiveTextInput({ liveText, onCommit, onCancel }) {
  const [val, setVal] = React.useState("");
  const inputRef = React.useRef(null);

  React.useEffect(() => {
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <input
      ref={inputRef}
      value={val}
      onChange={e => setVal(e.target.value)}
      onKeyDown={e => {
        if (e.key === "Enter") { e.preventDefault(); onCommit(val); }
        if (e.key === "Escape") { e.preventDefault(); onCancel(); }
      }}
      onBlur={() => onCommit(val)}
      placeholder="Type, then Enter…"
      style={{
        position: "absolute", left: liveText.x, top: liveText.y, zIndex: 21,
        background: "rgba(255,255,255,0.9)", border: "none",
        borderBottom: `2px solid ${liveText.color}`, outline: "none",
        color: liveText.color, fontSize: liveText.fontSize,
        fontFamily: "var(--serif)", padding: "0 4px 2px",
        minWidth: 120, maxWidth: 480, borderRadius: "2px 2px 0 0",
      }}
    />
  );
}

function DrawnEl({ d, erasing, selecting, selected, dragOffset, onErase }) {
  const tx = (d.tx || 0) + (dragOffset ? dragOffset.dx : 0);
  const ty = (d.ty || 0) + (dragOffset ? dragOffset.dy : 0);
  const xlate = (tx || ty) ? `translate(${tx},${ty})` : undefined;

  // Interaction props vary by mode
  let iProps = {};
  if (erasing) {
    iProps = { onClick: onErase, className: "draw-erasable", style: { pointerEvents: "all" } };
  } else if (selecting) {
    iProps = {
      "data-drawing-id": d.id,
      style: { pointerEvents: "all", cursor: dragOffset ? "grabbing" : "grab" },
    };
  }

  // Selection highlight via filter
  const selFilter = selected ? { filter: "drop-shadow(0 0 0 3px #3b82f6)" } : {};
  const combinedStyle = { ...selFilter, ...(iProps.style || {}) };

  if (d.type === "pen" || d.type === "highlight") {
    return <path
      d={d.d} stroke={d.color} strokeWidth={selected ? d.width + 2 : d.width}
      fill="none" strokeLinecap="round" strokeLinejoin="round"
      transform={xlate} style={combinedStyle}
      className={iProps.className} onClick={iProps.onClick}
      data-drawing-id={iProps["data-drawing-id"]}
    />;
  }

  if (d.type === "arrow") {
    const g = arrowGeom(d.x1, d.y1, d.x2, d.y2, d.width);
    if (!g) return null;
    return (
      <g transform={xlate} style={combinedStyle}
        className={iProps.className} onClick={iProps.onClick}
        data-drawing-id={iProps["data-drawing-id"]}>
        <line x1={g.line[0]} y1={g.line[1]} x2={g.line[2]} y2={g.line[3]}
          stroke={d.color} strokeWidth={selected ? d.width + 2 : d.width} strokeLinecap="round" />
        <polygon points={g.head.join(" ")} fill={d.color} />
        {/* Wide invisible hit area for easier interaction */}
        <line x1={g.line[0]} y1={g.line[1]} x2={g.line[2]} y2={g.line[3]}
          stroke="transparent" strokeWidth={Math.max(d.width + 16, 20)} strokeLinecap="round" />
      </g>
    );
  }

  if (d.type === "text") {
    return <text
      x={d.x} y={d.y} fill={d.color} fontSize={d.fontSize}
      fontFamily="var(--serif)" dominantBaseline="hanging"
      transform={xlate} style={combinedStyle}
      className={iProps.className} onClick={iProps.onClick}
      data-drawing-id={iProps["data-drawing-id"]}
    >{d.text}</text>;
  }

  return null;
}

function LiveEl({ live }) {
  if (!live) return null;
  if (live.type === "pen" || live.type === "highlight") {
    return <path d={smoothPath(live.pts)} stroke={live.color} strokeWidth={live.width}
      fill="none" strokeLinecap="round" strokeLinejoin="round" />;
  }
  if (live.type === "arrow") {
    const g = arrowGeom(live.x1, live.y1, live.x2, live.y2, live.width);
    if (!g) return null;
    return (
      <g>
        <line x1={g.line[0]} y1={g.line[1]} x2={g.line[2]} y2={g.line[3]}
          stroke={live.color} strokeWidth={live.width} strokeLinecap="round" />
        <polygon points={g.head.join(" ")} fill={live.color} />
      </g>
    );
  }
  return null;
}

Object.assign(window, { DrawingLayer, DRAW_COLORS, DRAW_WIDTHS });
