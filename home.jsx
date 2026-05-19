function HomeView({ store, locked, onOpenSubject, onRequestAdmin }) {
  const [query, setQuery] = React.useState("");
  const [subjectEditor, setSubjectEditor] = React.useState({ open: false, initial: null });
  const [showArchived, setShowArchived] = React.useState(false);
  const [confirmingDeleteId, setConfirmingDeleteId] = React.useState(null);

  const active   = store.data.subjects.filter(s => !s.archived);
  const archived = store.data.subjects.filter(s =>  s.archived);

  const filtered = active.filter(s =>
    !query.trim() ||
    s.name.toLowerCase().includes(query.toLowerCase()) ||
    (s.tagline || "").toLowerCase().includes(query.toLowerCase())
  );

  function handleRestore(id) { store.updateSubject(id, { archived: false }); }

  function handleDelete(id) {
    store.deleteSubject(id);
    setConfirmingDeleteId(null);
  }

  return (
    <div className="home fade-in">
      <div className="hero">
        <h1>Subjects</h1>
        <div className="meta">
          {active.length} subject{active.length === 1 ? "" : "s"}
          {archived.length > 0 ? `, ${archived.length} archived` : ""}
        </div>
      </div>

      <div className="search-row">
        <div className="search">
          <svg className="icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input
            placeholder="Search your subjects…"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
        </div>
        <button className="btn" onClick={() => setSubjectEditor({ open: true, initial: null })}>
          <span aria-hidden>＋</span>
          Add subject
        </button>
      </div>

      <div className="section-label">
        <h2>{query ? "Results" : "All subjects"}</h2>
        <span className="count">{filtered.length} of {active.length}</span>
      </div>

      <div className="cards-grid">
        {filtered.map(s => (
            <div key={s.id}
                 className="subject-card"
                 onClick={() => onOpenSubject(s.id)}
                 style={{ "--swatch": s.color }}>
              <div className="swatch" />

              <button className="btn ghost small"
                      style={{ position: "absolute", top: 14, right: 14 }}
                      onClick={(e) => { e.stopPropagation(); setSubjectEditor({ open: true, initial: s }); }}>
                Edit
              </button>

              <div>
                <h3>{s.name}</h3>
                {s.tagline && <p className="tagline">{s.tagline}</p>}
                {(s.schoolSystem || s.grade) && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 4 }}>
                    {s.schoolSystem && <span className="school-system-badge" style={{ marginBottom: 0 }}>{s.schoolSystem}</span>}
                    {s.grade && <span className="school-system-badge" style={{ marginBottom: 0 }}>Grade {s.grade}</span>}
                  </div>
                )}
              </div>
              <div className="stats">
                <span><strong>{s.sections.length}</strong> readings</span>
                <span><strong>{s.flashcards.length}</strong> cards</span>
                <span><strong>{s.practice.length}</strong> questions</span>
              </div>
            </div>
          ))}

        <button className="add-card" onClick={() => setSubjectEditor({ open: true, initial: null })}>
          <div className="plus">＋</div>
          <div className="label">New subject</div>
        </button>
      </div>

      {filtered.length === 0 && query && (
        <div className="empty-state">No subjects match "{query}".</div>
      )}

      {archived.length > 0 && (
        <div className="archived-section">
          <button className="archived-toggle" onClick={() => setShowArchived(v => !v)}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/>
            </svg>
            Archived ({archived.length})
            <span className="archived-toggle-chevron">{showArchived ? "▲" : "▼"}</span>
          </button>

          {showArchived && (
            <div className="cards-grid archived-grid">
              {archived.map(s => (
                <div key={s.id} className="subject-card archived-card" style={{ "--swatch": s.color }}>
                  <div className="swatch" />
                  <div>
                    <h3>{s.name}</h3>
                    {s.tagline && <p className="tagline">{s.tagline}</p>}
                  </div>
                  <div className="stats">
                    <span><strong>{s.sections.length}</strong> readings</span>
                    <span><strong>{s.flashcards.length}</strong> cards</span>
                    <span><strong>{s.practice.length}</strong> questions</span>
                  </div>
                  <div className="archived-card-actions">
                    <button className="btn ghost small" onClick={() => handleRestore(s.id)}>Restore</button>
                    {confirmingDeleteId === s.id ? (
                      <span className="confirm-inline">
                        Delete everything?
                        <button className="btn danger small" onClick={() => handleDelete(s.id)}>Yes, delete</button>
                        <button className="btn ghost small" onClick={() => setConfirmingDeleteId(null)}>Cancel</button>
                      </span>
                    ) : (
                      <button className="btn ghost small" style={{ color: "var(--bad)" }} onClick={() => setConfirmingDeleteId(s.id)}>Delete permanently</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <SubjectEditor
        open={subjectEditor.open}
        initial={subjectEditor.initial}
        onClose={() => setSubjectEditor({ open: false, initial: null })}
        onSave={(patch) => {
          if (subjectEditor.initial) {
            store.updateSubject(subjectEditor.initial.id, patch);
          } else {
            store.addSubject(patch.name, patch.tagline, patch.color, { schoolSystem: patch.schoolSystem, grade: patch.grade });
          }
          setSubjectEditor({ open: false, initial: null });
        }}
        onArchive={subjectEditor.initial ? () => {
          store.updateSubject(subjectEditor.initial.id, { archived: true });
          setSubjectEditor({ open: false, initial: null });
        } : null}
      />
    </div>
  );
}

window.HomeView = HomeView;
