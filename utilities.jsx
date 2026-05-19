// ---- Utilities: Pomodoro, Notes, To-do, Stopwatch — server-backed ----
// State is loaded once on mount, then PUT-debounced to /utilities.

function utilUid(p) { return p + "-" + Math.random().toString(36).slice(2, 9); }

const GUEST_UTIL_KEY = "studydesk.guest.util.v1";

function useUtilStore(user) {
  const isGuest = !user;
  const [data, setData] = React.useState({
    pomodoro: { workMin: 25, breakMin: 5, longBreakMin: 15, longEvery: 4 },
    notes: [],
    todos: [],
  });
  const [loaded, setLoaded] = React.useState(false);
  const queueRef = React.useRef(null);

  React.useEffect(() => {
    (async () => {
      if (isGuest) {
        try {
          const raw = localStorage.getItem(GUEST_UTIL_KEY);
          if (raw) setData(d => ({ ...d, ...JSON.parse(raw) }));
        } catch {}
        setLoaded(true);
        return;
      }
      try {
        const remote = await StudyApi.getUtilities();
        setData(d => ({ ...d, ...(remote || {}) }));
      } catch (e) {
        console.warn("Could not load utilities", e);
      } finally {
        setLoaded(true);
      }
    })();
  }, [isGuest]);

  // debounced save
  React.useEffect(() => {
    if (!loaded) return;
    if (queueRef.current) clearTimeout(queueRef.current);
    queueRef.current = setTimeout(async () => {
      if (isGuest) {
        try { localStorage.setItem(GUEST_UTIL_KEY, JSON.stringify(data)); } catch {}
        return;
      }
      try {
        SyncBus.set({ status: "saving" });
        await StudyApi.putUtilities(data);
        SyncBus.set({ status: "saved", at: Date.now(), err: null });
      } catch (e) {
        SyncBus.set({ status: "error", err: e.message });
      }
    }, 500);
    return () => { if (queueRef.current) clearTimeout(queueRef.current); };
  }, [data, loaded, isGuest]);

  return [data, setData];
}

// ---------- Pomodoro ----------
function beep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    function tone(freq, start, dur) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = freq;
      o.type = "sine";
      o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0, ctx.currentTime + start);
      g.gain.linearRampToValueAtTime(0.18, ctx.currentTime + start + 0.02);
      g.gain.linearRampToValueAtTime(0, ctx.currentTime + start + dur);
      o.start(ctx.currentTime + start);
      o.stop(ctx.currentTime + start + dur + 0.05);
    }
    tone(880, 0, 0.18);
    tone(660, 0.22, 0.18);
    tone(880, 0.45, 0.30);
    setTimeout(() => ctx.close(), 1500);
  } catch {}
}

function Pomodoro({ store, setStore }) {
  const cfg = store.pomodoro;
  const [mode, setMode] = React.useState("work");
  const initial = mode === "work" ? cfg.workMin * 60 : mode === "break" ? cfg.breakMin * 60 : cfg.longBreakMin * 60;
  const [remaining, setRemaining] = React.useState(initial);
  const [running, setRunning] = React.useState(false);
  const [sessions, setSessions] = React.useState(0);
  const endAtRef = React.useRef(null);

  React.useEffect(() => {
    if (!running) setRemaining(initial);
  }, [mode, cfg.workMin, cfg.breakMin, cfg.longBreakMin]);

  React.useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const left = Math.max(0, Math.round((endAtRef.current - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) {
        beep();
        setRunning(false);
        if (mode === "work") {
          const newSessions = sessions + 1;
          setSessions(newSessions);
          setMode(newSessions % cfg.longEvery === 0 ? "long" : "break");
        } else setMode("work");
      }
    }, 250);
    return () => clearInterval(id);
  }, [running, mode, sessions, cfg.longEvery]);

  function start() {
    if (remaining <= 0) setRemaining(initial);
    endAtRef.current = Date.now() + (remaining <= 0 ? initial : remaining) * 1000;
    setRunning(true);
  }
  function pause() { setRunning(false); }
  function reset() { setRunning(false); setRemaining(initial); }
  function skip() {
    setRunning(false);
    if (mode === "work") {
      const newSessions = sessions + 1;
      setSessions(newSessions);
      setMode(newSessions % cfg.longEvery === 0 ? "long" : "break");
    } else setMode("work");
  }

  const total = initial;
  const pct = total > 0 ? (1 - remaining / total) * 100 : 0;
  const mm = Math.floor(remaining / 60).toString().padStart(2, "0");
  const ss = (remaining % 60).toString().padStart(2, "0");
  const modeLabel = mode === "work" ? "Focus" : mode === "long" ? "Long break" : "Short break";
  const modeColor = mode === "work" ? "var(--accent)" : "var(--good)";
  const R = 86, C = 2 * Math.PI * R;

  function setCfg(patch) {
    setStore(d => ({ ...d, pomodoro: { ...d.pomodoro, ...patch } }));
  }

  return (
    <div className="util-card pomo">
      <div className="util-card-head">
        <h3>Pomodoro</h3>
        <div className="mode-tabs">
          <button className={"mode-tab" + (mode === "work" ? " active" : "")} onClick={() => { if (!running) setMode("work"); }}>Focus</button>
          <button className={"mode-tab" + (mode === "break" ? " active" : "")} onClick={() => { if (!running) setMode("break"); }}>Break</button>
          <button className={"mode-tab" + (mode === "long" ? " active" : "")} onClick={() => { if (!running) setMode("long"); }}>Long</button>
        </div>
      </div>
      <div className="pomo-body">
        <div className="pomo-ring">
          <svg viewBox="0 0 200 200">
            <circle cx="100" cy="100" r={R} fill="none" stroke="var(--paper-2)" strokeWidth="10" />
            <circle cx="100" cy="100" r={R} fill="none"
                    stroke={modeColor} strokeWidth="10" strokeLinecap="round"
                    strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)}
                    transform="rotate(-90 100 100)"
                    style={{ transition: "stroke-dashoffset 0.4s linear" }} />
          </svg>
          <div className="pomo-center">
            <div className="pomo-time">{mm}:{ss}</div>
            <div className="pomo-mode" style={{ color: modeColor }}>{modeLabel.toUpperCase()}</div>
          </div>
        </div>
        <div className="pomo-controls">
          {!running
            ? <button className="btn accent" onClick={start}>{remaining === 0 ? "Start next" : "Start"}</button>
            : <button className="btn" onClick={pause}>Pause</button>}
          <button className="btn ghost" onClick={reset}>Reset</button>
          <button className="btn ghost" onClick={skip}>Skip ↦</button>
        </div>
        <div className="pomo-sessions">
          <span>Completed today:</span>
          <div className="pomo-dots">
            {Array.from({ length: Math.max(cfg.longEvery, sessions) }).map((_, i) => (
              <span key={i} className={"pomo-dot" + (i < sessions ? " filled" : "")} />
            ))}
          </div>
          <button className="link-btn" onClick={() => setSessions(0)}>clear</button>
        </div>
        <details className="pomo-config">
          <summary>Settings</summary>
          <div className="pomo-config-grid">
            <label>Focus<input type="number" min="1" max="120" value={cfg.workMin} onChange={e => setCfg({ workMin: clamp(+e.target.value, 1, 180) })} /></label>
            <label>Short break<input type="number" min="1" max="60" value={cfg.breakMin} onChange={e => setCfg({ breakMin: clamp(+e.target.value, 1, 60) })} /></label>
            <label>Long break<input type="number" min="1" max="60" value={cfg.longBreakMin} onChange={e => setCfg({ longBreakMin: clamp(+e.target.value, 1, 90) })} /></label>
            <label>Long every<input type="number" min="2" max="10" value={cfg.longEvery} onChange={e => setCfg({ longEvery: clamp(+e.target.value, 2, 12) })} /></label>
          </div>
        </details>
      </div>
    </div>
  );
}

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, isNaN(n) ? lo : n)); }

function Stopwatch() {
  const [elapsed, setElapsed] = React.useState(0);
  const [running, setRunning] = React.useState(false);
  const [laps, setLaps] = React.useState([]);
  const startRef = React.useRef(0);
  const baseRef = React.useRef(0);

  React.useEffect(() => {
    if (!running) return;
    let raf;
    const tick = () => { setElapsed(baseRef.current + (Date.now() - startRef.current)); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running]);

  function startStop() {
    if (running) { baseRef.current = elapsed; setRunning(false); }
    else { startRef.current = Date.now(); setRunning(true); }
  }
  function reset() { setRunning(false); baseRef.current = 0; setElapsed(0); setLaps([]); }
  function lap() { if (!running && elapsed === 0) return; setLaps(L => [{ id: Date.now(), t: elapsed }, ...L]); }

  const totalSec = Math.floor(elapsed / 1000);
  const ms = Math.floor((elapsed % 1000) / 10);
  const hh = Math.floor(totalSec / 3600);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;

  function fmt(t) {
    const s = Math.floor(t / 1000);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return (h > 0 ? String(h).padStart(2, "0") + ":" : "") + String(m).padStart(2, "0") + ":" + String(sec).padStart(2, "0");
  }

  return (
    <div className="util-card stopwatch">
      <div className="util-card-head"><h3>Stopwatch</h3></div>
      <div className="sw-time">
        {hh > 0 && <><span>{String(hh).padStart(2, "0")}</span><span className="sw-sep">:</span></>}
        <span>{String(mm).padStart(2, "0")}</span><span className="sw-sep">:</span><span>{String(ss).padStart(2, "0")}</span>
        <span className="sw-ms">.{String(ms).padStart(2, "0")}</span>
      </div>
      <div className="sw-controls">
        <button className={"btn " + (running ? "" : "accent")} onClick={startStop}>{running ? "Pause" : "Start"}</button>
        <button className="btn ghost" onClick={lap} disabled={!running && elapsed === 0}>Lap</button>
        <button className="btn ghost" onClick={reset}>Reset</button>
      </div>
      {laps.length > 0 && (
        <div className="sw-laps">
          {laps.slice(0, 5).map((l, i) => (
            <div key={l.id} className="sw-lap">
              <span className="sw-lap-num">Lap {laps.length - i}</span>
              <span className="sw-lap-time">{fmt(l.t)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function timeAgo(ts) {
  if (!ts) return "—";
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 30) return "just now";
  if (s < 60) return s + "s ago";
  const m = Math.floor(s / 60);
  if (m < 60) return m + "m ago";
  const h = Math.floor(m / 60);
  if (h < 24) return h + "h ago";
  return Math.floor(h / 24) + "d ago";
}

function Notes({ store, setStore }) {
  const notes = store.notes || [];
  const [activeId, setActiveId] = React.useState(notes[0]?.id || null);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState(null);
  React.useEffect(() => {
    if (notes.length && !notes.find(n => n.id === activeId)) setActiveId(notes[0].id);
  }, [notes]);

  function addNote() {
    const n = { id: utilUid("note"), title: "New note", body: "", updated: Date.now() };
    setStore(d => ({ ...d, notes: [n, ...(d.notes || [])] }));
    setActiveId(n.id);
  }
  function updateNote(id, patch) {
    setStore(d => ({ ...d, notes: d.notes.map(n => n.id === id ? { ...n, ...patch, updated: Date.now() } : n) }));
  }
  function deleteNote(id) {
    setStore(d => ({ ...d, notes: d.notes.filter(n => n.id !== id) }));
    setConfirmDeleteId(null);
  }
  const active = notes.find(n => n.id === activeId);

  return (
    <div className="util-card notes">
      <div className="util-card-head">
        <h3>Notes</h3>
        <button className="btn small" onClick={addNote}>＋ New note</button>
      </div>
      {notes.length === 0 ? (
        <div className="util-empty">No notes yet. Click <strong>New note</strong> to jot something down.</div>
      ) : (
        <div className="notes-body">
          <div className="notes-list">
            {notes.map(n => (
              <button key={n.id} className={"notes-list-item" + (n.id === activeId ? " active" : "")} onClick={() => setActiveId(n.id)}>
                <div className="notes-list-title">{n.title || "Untitled"}</div>
                <div className="notes-list-preview">{(n.body || "").slice(0, 70) || "Empty"}</div>
              </button>
            ))}
          </div>
          {active && (
            <div className="notes-editor">
              <input className="notes-title-input" value={active.title} onChange={e => updateNote(active.id, { title: e.target.value })} placeholder="Title" />
              <textarea className="notes-body-input" value={active.body} onChange={e => updateNote(active.id, { body: e.target.value })} placeholder="Start writing…" />
              <div className="notes-editor-foot">
                <span className="notes-updated">Edited {timeAgo(active.updated)}</span>
                {confirmDeleteId === active.id ? (
                  <span className="confirm-inline">
                    Delete note?
                    <button className="btn danger small" onClick={() => deleteNote(active.id)}>Delete</button>
                    <button className="btn ghost small" onClick={() => setConfirmDeleteId(null)}>Cancel</button>
                  </span>
                ) : (
                  <button className="btn ghost small" style={{ color: "var(--bad)" }} onClick={() => setConfirmDeleteId(active.id)}>Delete</button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Todos({ store, setStore }) {
  const todos = store.todos || [];
  const [input, setInput] = React.useState("");

  function add() {
    const text = input.trim();
    if (!text) return;
    setStore(d => ({ ...d, todos: [{ id: utilUid("todo"), text, done: false }, ...(d.todos || [])] }));
    setInput("");
  }
  function toggle(id) { setStore(d => ({ ...d, todos: d.todos.map(t => t.id === id ? { ...t, done: !t.done } : t) })); }
  function remove(id) { setStore(d => ({ ...d, todos: d.todos.filter(t => t.id !== id) })); }
  function clearDone() { setStore(d => ({ ...d, todos: d.todos.filter(t => !t.done) })); }

  const remaining = todos.filter(t => !t.done).length;
  return (
    <div className="util-card todos">
      <div className="util-card-head">
        <h3>Study tasks</h3>
        <span className="util-meta">{remaining} left</span>
      </div>
      <div className="todo-add">
        <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === "Enter" && add()} placeholder="Add a task…" />
        <button className="btn accent small" onClick={add} disabled={!input.trim()}>Add</button>
      </div>
      {todos.length === 0 ? (
        <div className="util-empty">No tasks yet.</div>
      ) : (
        <ul className="todo-list">
          {todos.map(t => (
            <li key={t.id} className={"todo-item" + (t.done ? " done" : "")}>
              <button className="todo-check" onClick={() => toggle(t.id)} aria-label={t.done ? "Mark not done" : "Mark done"}>
                {t.done && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12" strokeLinecap="round" strokeLinejoin="round"/></svg>}
              </button>
              <span className="todo-text">{t.text}</span>
              <button className="todo-del" onClick={() => remove(t.id)}>✕</button>
            </li>
          ))}
        </ul>
      )}
      {todos.some(t => t.done) && (
        <button className="link-btn" onClick={clearDone} style={{ alignSelf: "flex-start", marginTop: 6 }}>Clear completed</button>
      )}
    </div>
  );
}

function UtilitiesView({ user }) {
  const [store, setStore] = useUtilStore(user);
  return (
    <div className="utilities fade-in">
      <div className="utilities-hero">
        <h1>Study <em>tools.</em></h1>
        <p>{user ? "Timers, notes, and tasks — synced to your account." : "Timers, notes, and tasks — saved locally in this browser. Sign in to sync across devices."}</p>
      </div>
      <div className="utilities-grid">
        <Pomodoro store={store} setStore={setStore} />
        <div className="utilities-col">
          <Stopwatch />
          <Todos store={store} setStore={setStore} />
        </div>
        <Notes store={store} setStore={setStore} />
      </div>
    </div>
  );
}

window.UtilitiesView = UtilitiesView;
