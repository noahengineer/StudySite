// ---- Sticky Notes ----

const SNOTE_W = 210;
const SNOTE_H = 185;
const SNOTE_COLORS = ["#fef08a", "#bbf7d0", "#bae6fd", "#fde8d8", "#f5d0fe"];

function snuid() { return "sn-" + Math.random().toString(36).slice(2, 9); }

// ---- Layer ----
// Notes render as direct children of .reading (position:absolute within it).
// Ghost uses position:fixed so it tracks the cursor exactly with no container math.
function StickyNotesLayer({ subject, store, containerRef, fnRef }) {
  const notes = subject.stickyNotes || [];

  // --- Ghost state ---
  const ghostRef   = React.useRef(null);
  const physRef    = React.useRef(null);
  const rafRef     = React.useRef(null);
  const [ghostPos, setGhostPos] = React.useState(null); // {cx, cy} fixed coords

  // Physics loop — updates ghost DOM directly each frame
  React.useEffect(() => {
    if (!ghostPos) return;
    let alive = true;
    function tick() {
      if (!alive) return;
      const p = physRef.current;
      if (p && ghostRef.current) {
        p.velX *= 0.78;
        const accel = (p.velX - p.prevVelX) * 0.28;
        p.prevVelX = p.velX;
        p.angVel = (p.angVel + accel - p.angle * 0.10) * 0.83;
        p.angle = Math.max(-38, Math.min(38, p.angle + p.angVel));
        const el = ghostRef.current;
        el.style.left      = (p.cx - SNOTE_W / 2) + "px";
        el.style.top       = p.cy + "px";
        el.style.transform = `rotate(${p.angle}deg)`;
      }
      rafRef.current = requestAnimationFrame(tick);
    }
    rafRef.current = requestAnimationFrame(tick);
    return () => { alive = false; cancelAnimationFrame(rafRef.current); };
  }, [!!ghostPos]);

  // Convert fixed/client coordinates to reading-relative coordinates
  function toContainerCoords(clientX, clientY) {
    const rect = containerRef.current.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  function startCreate(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    physRef.current = { cx: e.clientX, cy: e.clientY, angle: 0, angVel: 0, velX: 0, prevVelX: 0, prevCX: e.clientX };
    setGhostPos({ cx: e.clientX, cy: e.clientY });

    function onMove(ev) {
      const p = physRef.current;
      p.prevVelX = p.velX;
      p.velX = (ev.clientX - p.prevCX) * 0.85;
      p.prevCX = ev.clientX;
      p.cx = ev.clientX;
      p.cy = ev.clientY;
    }
    function onUp(ev) {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      const angle = physRef.current ? physRef.current.angle : 0;
      const pos = toContainerCoords(ev.clientX, ev.clientY);
      setGhostPos(null);
      store.addStickyNote(subject.id, {
        id: snuid(), x: pos.x, y: pos.y,
        rotation: angle, text: "", color: SNOTE_COLORS[0],
      });
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  // Always keep fnRef pointing at the latest startCreate
  React.useLayoutEffect(() => { if (fnRef) fnRef.current = startCreate; });

  return (
    <>
      {notes.map(note => (
        <StickyNote
          key={note.id}
          note={note}
          store={store}
          subjectId={subject.id}
          containerRef={containerRef}
        />
      ))}

      {ghostPos && (
        <div
          ref={ghostRef}
          style={{
            position: "fixed",
            left: ghostPos.cx - SNOTE_W / 2,
            top: ghostPos.cy,
            width: SNOTE_W,
            transformOrigin: "50% 0px",
            pointerEvents: "none",
            zIndex: 9999,
          }}
        >
          <div className="sticky-pin-dot" />
          <div className="sticky-body" style={{ background: SNOTE_COLORS[0], height: SNOTE_H }}>
            <span className="sticky-drop-hint">Drop to place…</span>
          </div>
        </div>
      )}
    </>
  );
}

// ---- Individual note ----
function StickyNote({ note, store, subjectId, containerRef }) {
  const [editing, setEditing]     = React.useState(false);
  const [showColors, setShowColors] = React.useState(false);
  const [text, setText] = React.useState(note.text || "");
  const wrapRef = React.useRef(null);

  // -- Move: drag from pin dot or body background, with pendulum physics --
  function startMove(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const origX = note.x, origY = note.y;
    const startCX = e.clientX, startCY = e.clientY;
    const baseRotation = note.rotation || 0;

    const phys = { velX: 0, prevVelX: 0, prevCX: e.clientX, sway: 0, angVel: 0, deltaX: 0, deltaY: 0 };
    let rafId = null;
    let alive = true;
    let dragging = true;
    let dropX = origX, dropY = origY;

    function tick() {
      if (!alive) return;
      if (dragging) {
        phys.velX *= 0.78;
        const accel = (phys.velX - phys.prevVelX) * 0.28;
        phys.prevVelX = phys.velX;
        phys.angVel = (phys.angVel + accel - phys.sway * 0.10) * 0.83;
      } else {
        phys.angVel = (phys.angVel - phys.sway * 0.10) * 0.83;
      }
      phys.sway = Math.max(-38, Math.min(38, phys.sway + phys.angVel));

      const el = wrapRef.current;
      if (el) {
        if (dragging) {
          el.style.left      = (origX - SNOTE_W / 2 + phys.deltaX) + "px";
          el.style.top       = (origY + phys.deltaY) + "px";
        }
        el.style.transform = `rotate(${baseRotation + phys.sway}deg)`;
      }

      if (!dragging && Math.abs(phys.sway) < 0.3 && Math.abs(phys.angVel) < 0.05) {
        alive = false;
        return;
      }
      rafId = requestAnimationFrame(tick);
    }
    rafId = requestAnimationFrame(tick);

    function onMove(ev) {
      phys.prevVelX = phys.velX;
      phys.velX = (ev.clientX - phys.prevCX) * 0.85;
      phys.prevCX = ev.clientX;
      phys.deltaX = ev.clientX - startCX;
      phys.deltaY = ev.clientY - startCY;
    }
    function onUp(ev) {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      dropX = origX + (ev.clientX - startCX);
      dropY = origY + (ev.clientY - startCY);
      dragging = false;
      // Save immediately on release so data isn't lost if user refreshes during the settle animation.
      store.updateStickyNote(subjectId, note.id, { x: dropX, y: dropY });
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  // -- Rotate: drag the corner handle; pivot = pin centre --
  function startRotate(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const pinX = note.x, pinY = note.y;

    function pinScreen() {
      const rect = containerRef.current.getBoundingClientRect();
      return { sx: rect.left + pinX, sy: rect.top + pinY };
    }
    function rawAngle(ev) {
      const { sx, sy } = pinScreen();
      return Math.atan2(ev.clientY - sy, ev.clientX - sx) * 180 / Math.PI - 90;
    }
    // Offset = difference between current rotation and cursor angle at mousedown,
    // so the note never snaps when drag starts.
    const offset = (note.rotation || 0) - rawAngle(e);
    function calcAngle(ev) { return rawAngle(ev) + offset; }

    function onMove(ev) {
      const el = wrapRef.current;
      if (el) el.style.transform = `rotate(${calcAngle(ev)}deg)`;
    }
    function onUp(ev) {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      store.updateStickyNote(subjectId, note.id, { rotation: calcAngle(ev) });
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  function handleBodyDown(e) {
    const t = e.target;
    if (t.tagName === "TEXTAREA" || t.tagName === "BUTTON" || t.classList.contains("sticky-rot-handle")) return;
    startMove(e);
  }

  return (
    <div
      ref={wrapRef}
      className={"sticky-wrap" + (editing ? " sticky-editing" : "")}
      style={{
        position: "absolute",
        left: note.x - SNOTE_W / 2,
        top: note.y,
        width: SNOTE_W,
        transform: `rotate(${note.rotation || 0}deg)`,
        transformOrigin: "50% 0px",
        zIndex: editing ? 200 : 10,
        pointerEvents: "auto",
      }}
    >
      {/* Pin — drag to reposition */}
      <div className="sticky-pin-dot" onMouseDown={startMove} style={{ cursor: "grab" }} />

      {/* Paper */}
      <div
        className="sticky-body"
        style={{ background: note.color || SNOTE_COLORS[0], height: SNOTE_H }}
        onMouseDown={handleBodyDown}
      >
        <div className="sticky-toolbar">
          <button className="sticky-color-btn" title="Change color"
            onMouseDown={e => e.stopPropagation()}
            onClick={() => setShowColors(s => !s)}>
            🎨
          </button>
          <button className="sticky-del-btn" title="Delete"
            onMouseDown={e => e.stopPropagation()}
            onClick={() => store.deleteStickyNote(subjectId, note.id)}>✕</button>
        </div>

        <textarea
          className="sticky-text"
          value={text}
          placeholder="Type a note…"
          onMouseDown={e => e.stopPropagation()}
          onFocus={() => setEditing(true)}
          onBlur={() => { setEditing(false); setShowColors(false); }}
          onChange={e => {
            const val = e.target.value;
            setText(val);
            store.updateStickyNote(subjectId, note.id, { text: val });
          }}
        />

        {showColors && (
          <div className="sticky-palette" onMouseDown={e => e.stopPropagation()}>
            {SNOTE_COLORS.map(c => (
              <button key={c}
                className={"sticky-pal-dot" + (c === (note.color || SNOTE_COLORS[0]) ? " active" : "")}
                style={{ background: c }}
                onClick={() => { store.updateStickyNote(subjectId, note.id, { color: c }); setShowColors(false); }}
              />
            ))}
          </div>
        )}

        <div className="sticky-rot-handle" title="Drag to rotate" onMouseDown={startRotate}>↻</div>
      </div>
    </div>
  );
}

window.StickyNotesLayer = StickyNotesLayer;
