function HomeView({ store, locked, onOpenSubject, onRequestAdmin }) {
  const [query, setQuery] = React.useState("");
  const [subjectEditor, setSubjectEditor] = React.useState({ open: false, initial: null });

  const filtered = store.data.subjects.filter(s =>
    !query.trim() || s.name.toLowerCase().includes(query.toLowerCase()) || (s.tagline || "").toLowerCase().includes(query.toLowerCase())
  );

  function requestNewSubject() {
    setSubjectEditor({ open: true, initial: null });
  }

  function requestEditSubject(s, e) {
    e.stopPropagation();
    setSubjectEditor({ open: true, initial: s });
  }

  return (
    <div className="home fade-in">
      <div className="hero">
        <h1>Your <em>subjects.</em></h1>
        <div className="meta">
          {store.data.subjects.length} subject{store.data.subjects.length === 1 ? "" : "s"}<br/>
          {locked ? "view-only · click the lock to edit" : "edit mode · unlocked"}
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
        {!locked && (
          <button className="btn" onClick={requestNewSubject}>
            <span aria-hidden>＋</span>
            Add subject
          </button>
        )}
      </div>

      <div className="section-label">
        <h2>{query ? "Results" : "All subjects"}</h2>
        <span className="count">{filtered.length} of {store.data.subjects.length}</span>
      </div>

      <div className="cards-grid">
        {filtered.map(s => (
          <div key={s.id} className="subject-card" onClick={() => onOpenSubject(s.id)}
               style={{ "--swatch": s.color }}>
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
            {!locked && (
              <button className="btn ghost small" style={{ position: "absolute", top: 14, right: 14 }}
                      onClick={(e) => requestEditSubject(s, e)} title="Edit subject">
                Edit
              </button>
            )}
          </div>
        ))}
        {!locked && (
          <button className="add-card" onClick={requestNewSubject}>
            <div className="plus">＋</div>
            <div className="label">New subject</div>
          </button>
        )}
      </div>

      {filtered.length === 0 && query && (
        <div className="empty-state">No subjects match "{query}".</div>
      )}

      <SubjectEditor
        open={subjectEditor.open}
        initial={subjectEditor.initial}
        onClose={() => setSubjectEditor({ open: false, initial: null })}
        onSave={(patch) => {
          if (subjectEditor.initial) {
            store.updateSubject(subjectEditor.initial.id, patch);
          } else {
            store.addSubject(patch.name, patch.tagline, patch.color);
          }
          setSubjectEditor({ open: false, initial: null });
        }}
        onDelete={subjectEditor.initial ? () => {
          store.deleteSubject(subjectEditor.initial.id);
          setSubjectEditor({ open: false, initial: null });
        } : null}
      />
    </div>
  );
}

window.HomeView = HomeView;
