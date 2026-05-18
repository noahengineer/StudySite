function SubjectView({ subject, store, locked, onBack, onRequestAdmin }) {
  const [tab, setTab] = React.useState("read"); // read | flashcards | practice
  const [activeSection, setActiveSection] = React.useState(subject.sections[0]?.id || null);
  const [sectionEditor, setSectionEditor] = React.useState({ open: false, initial: null });

  React.useEffect(() => {
    setActiveSection(subject.sections[0]?.id || null);
    setTab("read");
  }, [subject.id]);

  // keep activeSection in range if sections change
  React.useEffect(() => {
    if (activeSection && !subject.sections.find(s => s.id === activeSection)) {
      setActiveSection(subject.sections[0]?.id || null);
    }
  }, [subject.sections, activeSection]);

  const currentSection = subject.sections.find(s => s.id === activeSection) || subject.sections[0];

  function requestSectionAdd() {
    setSectionEditor({ open: true, initial: null });
  }
  function requestSectionEdit() {
    if (!currentSection) return;
    setSectionEditor({ open: true, initial: currentSection });
  }

  return (
    <div className="subject-view fade-in">
      <aside className="navigator">
        <div className="nav-title">Study</div>
        <div className="nav-tabs">
          <button className={"nav-tab" + (tab === "read" ? " active" : "")} onClick={() => setTab("read")}>
            <span>📖</span> Read
            <span className="count">{subject.sections.length}</span>
          </button>
          <button className={"nav-tab" + (tab === "flashcards" ? " active" : "")} onClick={() => setTab("flashcards")}>
            <span>🃏</span> Flashcards
            <span className="count">{subject.flashcards.length}</span>
          </button>
          <button className={"nav-tab" + (tab === "practice" ? " active" : "")} onClick={() => setTab("practice")}>
            <span>✎</span> Practice
            <span className="count">{subject.practice.length}</span>
          </button>
        </div>

        {tab === "read" && (
          <>
            <div className="nav-title" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>Sections</span>
              {!locked && (
                <button className="btn ghost small" style={{ padding: "2px 8px", fontSize: 12 }} onClick={requestSectionAdd} title="Add section">
                  ＋
                </button>
              )}
            </div>
            <div className="nav-sections">
              {subject.sections.map(s => (
                <button key={s.id}
                  className={"nav-section" + (s.id === activeSection ? " active" : "")}
                  onClick={() => setActiveSection(s.id)}>
                  {s.title}
                </button>
              ))}
              {subject.sections.length === 0 && (
                <div style={{ color: "var(--ink-3)", fontSize: 13, fontStyle: "italic", padding: "8px 12px" }}>
                  {locked ? "No sections yet." : "No sections yet — add one above."}
                </div>
              )}
            </div>
          </>
        )}
      </aside>

      <main className="subject-main">
        <div className="subject-header">
          <div>
            <button className="crumb" onClick={onBack}>← All subjects</button>
            <div>
              <span className="accent-bar" style={{ background: subject.color }} />
            </div>
            <h1>{subject.name}</h1>
            {subject.tagline && <p style={{ margin: "10px 0 0", color: "var(--ink-2)", fontFamily: "var(--serif)", fontStyle: "italic", fontSize: 18 }}>{subject.tagline}</p>}
          </div>
        </div>

        {tab === "read" && (
          <div className="reading">
            {currentSection ? (
              <>
                <div className="reading-toolbar">
                  <span className="chip">Reading</span>
                  {!locked && (
                    <button className="btn ghost small" onClick={requestSectionEdit}>
                      Edit section
                    </button>
                  )}
                </div>
                <article>
                  <h2>{currentSection.title}</h2>
                  <BlockRenderer blocks={getBlocks(currentSection)} />
                </article>
                <div className="reading-end">
                  <div className="reading-end-rule" />
                  <button
                    className={"btn " + (store.getProgress(subject.id).readSections.includes(currentSection.id) ? "accent" : "")}
                    onClick={() => store.toggleSectionRead(subject.id, currentSection.id)}
                  >
                    {store.getProgress(subject.id).readSections.includes(currentSection.id) ? "✓ Marked as read" : "Mark as read"}
                  </button>
                  <div className="reading-end-hint">
                    {store.getProgress(subject.id).readSections.includes(currentSection.id) ? "Tap again to un-mark." : "Finished? Mark this section to track your progress."}
                  </div>
                </div>
              </>
            ) : (
              <div className="reading-empty">
                {locked ? "No reading sections yet." : "No sections yet. Click + above to add the first one."}
              </div>
            )}
          </div>
        )}

        {tab === "flashcards" && (
          <Flashcards subject={subject} store={store} locked={locked} onRequestAdmin={onRequestAdmin} />
        )}

        {tab === "practice" && (
          <Practice subject={subject} store={store} locked={locked} onRequestAdmin={onRequestAdmin} />
        )}
      </main>

      <SectionEditor
        open={sectionEditor.open}
        initial={sectionEditor.initial}
        onClose={() => setSectionEditor({ open: false, initial: null })}
        onSave={(patch) => {
          if (sectionEditor.initial) {
            store.updateSection(subject.id, sectionEditor.initial.id, patch);
          } else {
            const id = store.addSection(subject.id, patch);
            setActiveSection(id);
          }
          setSectionEditor({ open: false, initial: null });
        }}
        onDelete={sectionEditor.initial ? () => {
          store.deleteSection(subject.id, sectionEditor.initial.id);
          setSectionEditor({ open: false, initial: null });
        } : null}
      />
    </div>
  );
}

window.SubjectView = SubjectView;
