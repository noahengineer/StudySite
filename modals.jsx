// ---- Generic modal + password gate + edit modals ----

function Modal({ open, onClose, title, children, footer, wide }) {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") onClose && onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose && onClose(); }}>
      <div className={"modal fade-in" + (wide ? " wide" : "")}>
        <div className="modal-header">
          <h2>{title}</h2>
          <button className="close-x" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-footer">{footer}</div> : null}
      </div>
    </div>
  );
}

function PasswordGateLegacy({ open, onClose, store, onUnlock }) {
  const [mode, setMode] = React.useState(store.hasPassword ? "verify" : "create");
  const [pw, setPw] = React.useState("");
  const [pw2, setPw2] = React.useState("");
  const [err, setErr] = React.useState("");
  const [shake, setShake] = React.useState(false);
  const [showPw, setShowPw] = React.useState(false);
  const inputRef = React.useRef();

  React.useEffect(() => {
    if (open) {
      setMode(store.hasPassword ? "verify" : "create");
      setPw(""); setPw2(""); setErr(""); setShowPw(false);
      setTimeout(() => inputRef.current && inputRef.current.focus(), 50);
    }
  }, [open, store.hasPassword]);

  function submit() {
    if (mode === "create") {
      if (pw.length < 3) { setErr("Password must be at least 3 characters."); doShake(); return; }
      if (pw !== pw2) { setErr("Passwords don't match."); doShake(); return; }
      store.setPassword(pw);
      onUnlock();
    } else {
      if (store.checkPassword(pw)) { onUnlock(); }
      else { setErr("Wrong password."); doShake(); }
    }
  }
  function doShake() { setShake(true); setTimeout(() => setShake(false), 500); }

  return (
    <Modal open={open} onClose={onClose} title={mode === "create" ? "Set an edit password" : "Enter your password"}>
      <p style={{ margin: 0, color: "var(--ink-2)", fontSize: 14, lineHeight: 1.55 }}>
        {mode === "create"
          ? "Editing subjects, flashcards and questions is protected. Choose a password — you'll need it whenever you want to make changes."
          : "Edit mode is locked. Enter the password you set to unlock adding and editing."}
      </p>
      <div className={"field" + (shake ? " shake" : "")}>
        <label>{mode === "create" ? "New password" : "Password"}</label>
        <div className="pw-input">
          <input ref={inputRef} type={showPw ? "text" : "password"} value={pw} onChange={e => setPw(e.target.value)} onKeyDown={e => e.key === "Enter" && submit()} />
          <button type="button" className="pw-toggle" onClick={() => setShowPw(s => !s)} title={showPw ? "Hide password" : "Show password"}>
            {showPw ? "Hide" : "Show"}
          </button>
        </div>
      </div>
      {mode === "create" && (
        <div className="field">
          <label>Confirm password</label>
          <div className="pw-input">
            <input type={showPw ? "text" : "password"} value={pw2} onChange={e => setPw2(e.target.value)} onKeyDown={e => e.key === "Enter" && submit()} />
          </div>
        </div>
      )}
      {err && <div style={{ color: "var(--bad)", fontSize: 13 }}>{err}</div>}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 4 }}>
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn accent" onClick={submit}>{mode === "create" ? "Set password & unlock" : "Unlock"}</button>
      </div>
    </Modal>
  );
}

// ----- Subject editor -----
const COLOR_OPTIONS = ["#c66a3d", "#5d8a5d", "#3d6fb3", "#9b59b6", "#c0392b", "#d4a017", "#2c3e50", "#117a65"];

const SCHOOL_SYSTEMS = ["IEB", "IGCSE", "A-Level", "AP", "IB", "GCSE", "NSC / Matric", "CBSE", "Leaving Cert"];

function SubjectEditor({ open, onClose, initial, onSave, onArchive }) {
  const [name, setName] = React.useState("");
  const [tagline, setTagline] = React.useState("");
  const [color, setColor] = React.useState(COLOR_OPTIONS[0]);
  const [schoolSystem, setSchoolSystem] = React.useState("");
  const [grade, setGrade] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setName(initial?.name || "");
      setTagline(initial?.tagline || "");
      setColor(initial?.color || COLOR_OPTIONS[0]);
      setSchoolSystem(initial?.schoolSystem || "");
      setGrade(initial?.grade || "");
    }
  }, [open, initial]);

  function save() {
    if (!name.trim()) return;
    onSave({ name: name.trim(), tagline: tagline.trim(), color, schoolSystem: schoolSystem.trim(), grade: grade.trim() });
  }
  return (
    <Modal open={open} onClose={onClose} title={initial ? "Edit subject" : "New subject"}>
      <div className="field">
        <label>Subject name</label>
        <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Chemistry" />
      </div>
      <div className="field">
        <label>Tagline (optional)</label>
        <input value={tagline} onChange={e => setTagline(e.target.value)} placeholder="What's it about?" />
      </div>
      <div className="field">
        <label>School system (optional)</label>
        <input
          list="school-systems-list"
          value={schoolSystem}
          onChange={e => setSchoolSystem(e.target.value)}
          placeholder="e.g. IGCSE, IEB, A-Level…"
        />
        <datalist id="school-systems-list">
          {SCHOOL_SYSTEMS.map(s => <option key={s} value={s} />)}
        </datalist>
      </div>
      <div className="field">
        <label>Target grade (optional)</label>
        <input value={grade} onChange={e => setGrade(e.target.value)} placeholder="e.g. 10, 11, 12…" type="number" min="1" max="13" />
      </div>
      <div className="field">
        <label>Color</label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {COLOR_OPTIONS.map(c => (
            <button key={c} onClick={() => setColor(c)}
              style={{
                width: 30, height: 30, borderRadius: 6,
                background: c, border: "2px solid " + (color === c ? "var(--ink)" : "transparent"),
                cursor: "pointer", padding: 0,
              }} />
          ))}
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
        <div>
          {initial && onArchive && (
            <button className="btn ghost" onClick={onArchive}>Archive</button>
          )}
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn accent" onClick={save}>{initial ? "Save" : "Create"}</button>
        </div>
      </div>
    </Modal>
  );
}

// ----- Section editor (blocks-based) -----
function SectionEditor({ open, onClose, initial, onSave, onDelete }) {
  const [title, setTitle] = React.useState("");
  const [blocks, setBlocks] = React.useState([]);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  React.useEffect(() => {
    if (open) {
      setTitle(initial?.title || "");
      setConfirmDelete(false);
      // Reassign block IDs so RichTextInput unmounts/remounts with fresh content
      setBlocks((initial ? getBlocks(initial) : []).map(b => ({ ...b, id: uidBlock() })));
    }
  }, [open, initial]);
  return (
    <Modal open={open} onClose={onClose} wide title={initial ? "Edit reading" : "New reading section"}>
      <div className="field">
        <label>Title</label>
        <input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. The Atom" />
      </div>
      <div className="field">
        <label>Content</label>
        <BlockEditor blocks={blocks} onChange={setBlocks} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
        <div>
          {initial && onDelete && (confirmDelete ? (
            <span className="confirm-inline">
              Delete this section?
              <button className="btn danger small" onClick={onDelete}>Delete</button>
              <button className="btn ghost small" onClick={() => setConfirmDelete(false)}>Cancel</button>
            </span>
          ) : (
            <button className="btn ghost" style={{ color: "var(--bad)" }} onClick={() => setConfirmDelete(true)}>Delete section</button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn accent" onClick={() => onSave({ title: title.trim() || "Untitled", blocks, body: "" })}>Save</button>
        </div>
      </div>
    </Modal>
  );
}

// ----- Flashcard editor -----
function FlashcardEditor({ open, onClose, initial, onSave, onDelete, existingSections = [] }) {
  const [front, setFront] = React.useState("");
  const [back, setBack] = React.useState("");
  const [section, setSection] = React.useState("");
  const [v, setV] = React.useState(0);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  React.useEffect(() => {
    if (open) {
      setFront(initial?.front || "");
      setBack(initial?.back || "");
      setSection(initial?.section || "");
      setConfirmDelete(false);
      setV(n => n + 1);
    }
  }, [open, initial]);
  return (
    <Modal open={open} onClose={onClose} title={initial ? "Edit flashcard" : "New flashcard"}>
      <div className="field">
        <label>Front (prompt)</label>
        <RichTextInput key={"fc-f-" + v} value={front} onChange={setFront} placeholder="Prompt or question…" minRows={3} />
      </div>
      <div className="field">
        <label>Back (answer)</label>
        <RichTextInput key={"fc-b-" + v} value={back} onChange={setBack} placeholder="Answer…" minRows={4} />
      </div>
      <div className="field">
        <label>Section (optional)</label>
        <input
          list="fc-sections-list"
          value={section}
          onChange={e => setSection(e.target.value)}
          placeholder="e.g. Chapter 1, Week 2…"
        />
        {existingSections.length > 0 && (
          <datalist id="fc-sections-list">
            {existingSections.map(s => <option key={s} value={s} />)}
          </datalist>
        )}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
        <div>
          {initial && onDelete && (confirmDelete ? (
            <span className="confirm-inline">
              Delete this card?
              <button className="btn danger small" onClick={onDelete}>Delete</button>
              <button className="btn ghost small" onClick={() => setConfirmDelete(false)}>Cancel</button>
            </span>
          ) : (
            <button className="btn ghost" style={{ color: "var(--bad)" }} onClick={() => setConfirmDelete(true)}>Delete</button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn accent" onClick={() => onSave({ front, back, section: section.trim() })}>Save</button>
        </div>
      </div>
    </Modal>
  );
}

// ----- Question editor -----
const QTYPES = [
  { id: "mc", label: "Multiple choice" },
  { id: "tf", label: "True / False" },
  { id: "short", label: "Short answer" },
];
const DIFFICULTIES = [
  { id: "easy",   label: "Easy" },
  { id: "medium", label: "Medium" },
  { id: "hard",   label: "Hard" },
];

function QuestionEditor({ open, onClose, initial, onSave, onDelete }) {
  const [type, setType] = React.useState("mc");
  const [difficulty, setDifficulty] = React.useState("");
  const [q, setQ] = React.useState("");
  const [choices, setChoices] = React.useState(["", "", "", ""]);
  const [answer, setAnswer] = React.useState(0);
  const [shortAnswer, setShortAnswer] = React.useState("");
  const [exp, setExp] = React.useState("");
  const [v, setV] = React.useState(0);
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setType(initial?.type || "mc");
      setDifficulty(initial?.difficulty || "");
      setQ(initial?.question || "");
      setChoices(initial?.choices?.length ? [...initial.choices] : ["", "", "", ""]);
      setAnswer(typeof initial?.answer === "number" ? initial.answer : 0);
      setShortAnswer(typeof initial?.answer === "string" ? initial.answer : "");
      setExp(initial?.explanation || "");
      setConfirmDelete(false);
      setV(n => n + 1);
    }
  }, [open, initial]);

  function updateChoice(i, v) {
    setChoices(cs => cs.map((c, idx) => idx === i ? v : c));
  }
  function addChoice() { setChoices(cs => [...cs, ""]); }
  function removeChoice(i) {
    setChoices(cs => cs.filter((_, idx) => idx !== i));
    if (answer >= i && answer > 0) setAnswer(a => a - 1);
  }

  function save() {
    const base = { question: q, type, difficulty: difficulty || undefined, explanation: exp };
    if (type === "mc") onSave({ ...base, choices, answer });
    else if (type === "tf") onSave({ ...base, choices: ["True", "False"], answer });
    else if (type === "short") onSave({ ...base, answer: shortAnswer, choices: [] });
  }

  return (
    <Modal open={open} onClose={onClose} wide title={initial ? "Edit question" : "New practice question"}>
      <div className="qe-row">
        <div className="qe-col">
          <label className="qe-label">Type</label>
          <div className="qe-pills">
            {QTYPES.map(t => (
              <button key={t.id} className={"qe-pill" + (type === t.id ? " active" : "")} onClick={() => setType(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="qe-col">
          <label className="qe-label">Difficulty</label>
          <div className="qe-pills">
            <button className={"qe-pill" + (difficulty === "" ? " active" : "")} onClick={() => setDifficulty("")}>None</button>
            {DIFFICULTIES.map(d => (
              <button key={d.id} className={"qe-pill diff-" + d.id + (difficulty === d.id ? " active" : "")} onClick={() => setDifficulty(d.id)}>
                {d.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="field">
        <label>Question</label>
        <RichTextInput key={"q-q-" + v} value={q} onChange={setQ} placeholder="Question text…" minRows={2} />
      </div>

      {type === "mc" && (
        <div className="field">
          <label>Choices (select the correct one)</label>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {choices.map((c, i) => (
              <div key={i} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <button onClick={() => setAnswer(i)} title="Mark as correct"
                  style={{
                    width: 22, height: 22, borderRadius: "50%",
                    border: "2px solid " + (answer === i ? "var(--accent)" : "var(--rule-2)"),
                    background: answer === i ? "var(--accent)" : "transparent",
                    cursor: "pointer", flexShrink: 0,
                  }} />
                <input style={{ flex: 1, background: "var(--card)", border: "1px solid var(--rule-2)", borderRadius: 6, padding: "9px 12px", outline: "none" }}
                  value={c} onChange={e => updateChoice(i, e.target.value)} placeholder={`Choice ${i + 1}`} />
                {choices.length > 2 && (
                  <button className="btn ghost small" onClick={() => removeChoice(i)} title="Remove">✕</button>
                )}
              </div>
            ))}
            <button className="btn ghost small" style={{ alignSelf: "flex-start" }} onClick={addChoice}>+ Add choice</button>
          </div>
        </div>
      )}

      {type === "tf" && (
        <div className="field">
          <label>Correct answer</label>
          <div style={{ display: "flex", gap: 10 }}>
            <button className={"tf-btn" + (answer === 0 ? " active" : "")} onClick={() => setAnswer(0)}>True</button>
            <button className={"tf-btn" + (answer === 1 ? " active" : "")} onClick={() => setAnswer(1)}>False</button>
          </div>
        </div>
      )}

      {type === "short" && (
        <div className="field">
          <label>Correct answer</label>
          <input value={shortAnswer} onChange={e => setShortAnswer(e.target.value)} placeholder="e.g. mitochondria" />
          <div style={{ fontSize: 12, color: "var(--ink-3)", marginTop: 2 }}>
            Accept multiple answers by separating with " | " — e.g. <code>mitochondria | mitochondrion</code>. Matching is case-insensitive.
          </div>
        </div>
      )}

      <div className="field">
        <label>Explanation (optional)</label>
        <RichTextInput key={"q-e-" + v} value={exp} onChange={setExp} placeholder="Shown after the user answers…" minRows={3} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
        <div>
          {initial && onDelete && (confirmDelete ? (
            <span className="confirm-inline">
              Delete this question?
              <button className="btn danger small" onClick={onDelete}>Delete</button>
              <button className="btn ghost small" onClick={() => setConfirmDelete(false)}>Cancel</button>
            </span>
          ) : (
            <button className="btn ghost" style={{ color: "var(--bad)" }} onClick={() => setConfirmDelete(true)}>Delete</button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn accent" onClick={save}>Save</button>
        </div>
      </div>
    </Modal>
  );
}

function PasswordGate() { return null; }
Object.assign(window, { Modal, PasswordGate, SubjectEditor, SectionEditor, FlashcardEditor, QuestionEditor });
