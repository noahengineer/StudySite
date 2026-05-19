function SubjectView({ subject, store, locked, onBack, onRequestAdmin }) {
  const [tab, setTab] = React.useState("read"); // read | flashcards | practice
  const [activeSection, setActiveSection] = React.useState(subject.sections[0]?.id || null);
  const [sectionEditor, setSectionEditor] = React.useState({ open: false, initial: null });
  const readingRef    = React.useRef(null);
  const stickyStartRef = React.useRef(null);
  const drawActionsRef = React.useRef(null);

  // Drawing / annotation state
  const [drawActive, setDrawActive] = React.useState(false);
  const [drawTool,   setDrawTool]   = React.useState("pen");
  const [drawColor,  setDrawColor]  = React.useState(DRAW_COLORS[0]);
  const [drawWidth,  setDrawWidth]  = React.useState(DRAW_WIDTHS[1]);
  const [confirmClear, setConfirmClear] = React.useState(false);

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

  // exit draw mode when switching sections
  React.useEffect(() => { setDrawActive(false); }, [activeSection]);

  const currentSection = subject.sections.find(s => s.id === activeSection) || subject.sections[0];

  const drawToolState = {
    active: drawActive, tool: drawTool, color: drawColor, width: drawWidth,
    sectionId: activeSection,
  };

  function requestSectionAdd() {
    setSectionEditor({ open: true, initial: null });
  }
  function requestSectionEdit() {
    if (!currentSection) return;
    setSectionEditor({ open: true, initial: currentSection });
  }

  const TOOLS = [
    { id: "select",    icon: "↖",   label: "Select" },
    { id: "pen",       icon: "✏️", label: "Pen" },
    { id: "highlight", icon: "🖌",  label: "Highlight" },
    { id: "arrow",     icon: "↗",   label: "Arrow" },
    { id: "text",      icon: "T",   label: "Text" },
    { id: "eraser",    icon: "✕",   label: "Erase" },
  ];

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
              <button className="btn ghost small" style={{ padding: "2px 8px", fontSize: 12 }} onClick={requestSectionAdd} title="Add section">
                ＋
              </button>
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
                  No sections yet — add one above.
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
            {(subject.schoolSystem || subject.grade) && (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                {subject.schoolSystem && <span className="school-system-badge">{subject.schoolSystem}</span>}
                {subject.grade && <span className="school-system-badge">Grade {subject.grade}</span>}
              </div>
            )}
          </div>
        </div>

        {tab === "read" && (
          <div className="reading" ref={readingRef}>
            {currentSection ? (
              <>
                <div className={"reading-toolbar" + (drawActive ? " draw-mode" : "")}>
                  {drawActive ? (
                    <div className="draw-toolbar">
                      <span className="chip draw-chip">Drawing</span>
                      <div className="draw-tools">
                        {TOOLS.map(t => (
                          <button key={t.id}
                            className={"draw-tool-btn" + (drawTool === t.id ? " active" : "")}
                            title={t.label}
                            onClick={() => setDrawTool(t.id)}>
                            {t.icon}
                          </button>
                        ))}
                      </div>
                      {drawTool !== "eraser" && drawTool !== "select" && (
                        <div className="draw-colors">
                          {DRAW_COLORS.map(c => (
                            <button key={c}
                              className={"draw-color-dot" + (c === drawColor ? " active" : "")}
                              style={{ background: c }}
                              title={c}
                              onClick={() => setDrawColor(c)}
                            />
                          ))}
                        </div>
                      )}
                      {drawTool !== "eraser" && drawTool !== "select" && (
                        <div className="draw-widths">
                          {DRAW_WIDTHS.map(w => (
                            <button key={w}
                              className={"draw-width-btn" + (w === drawWidth ? " active" : "")}
                              title={w + "px"}
                              onClick={() => setDrawWidth(w)}>
                              <span style={{ width: w + 4, height: w + 4, background: "currentColor", borderRadius: "50%", display: "inline-block" }} />
                            </button>
                          ))}
                        </div>
                      )}
                      <div style={{ marginLeft: "auto", display: "flex", gap: 6, alignItems: "center" }}>
                        <button className="btn ghost small" title="Undo (Ctrl+Z)" onClick={() => drawActionsRef.current?.undo()}>↩</button>
                        <button className="btn ghost small" title="Redo (Ctrl+Y)" onClick={() => drawActionsRef.current?.redo()}>↪</button>
                        <div style={{ width: 1, height: 18, background: "var(--rule)", margin: "0 2px" }} />
                        {confirmClear ? (
                          <>
                            <span style={{ fontSize: 12, fontFamily: "var(--mono)", color: "var(--ink-2)" }}>Clear all annotations?</span>
                            <button className="btn ghost small" style={{ color: "var(--bad)" }}
                              onClick={() => { store.clearDrawings(subject.id, activeSection); setConfirmClear(false); }}>
                              Yes, clear
                            </button>
                            <button className="btn ghost small" onClick={() => setConfirmClear(false)}>Cancel</button>
                          </>
                        ) : (
                          <button className="btn ghost small" style={{ color: "var(--bad)" }}
                            onClick={() => setConfirmClear(true)}
                            title="Remove all annotations on this section">
                            Clear
                          </button>
                        )}
                        <button className="btn ghost small" onClick={() => { setDrawActive(false); setConfirmClear(false); }}>Done</button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <span className="chip">Reading</span>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <button
                          className="sticky-create-handle"
                          title="Drag to drop a sticky note"
                          onMouseDown={(e) => stickyStartRef.current && stickyStartRef.current(e)}
                        >
                          📌 Note
                        </button>
                        <button className="btn ghost small" onClick={() => setDrawActive(true)} title="Annotate this section">
                          ✏️ Annotate
                        </button>
                        <button className="btn ghost small" onClick={requestSectionEdit}>
                          Edit section
                        </button>
                      </div>
                    </>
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
                No sections yet. Click + above to add the first one.
              </div>
            )}
            <StickyNotesLayer
              subject={subject}
              store={store}
              containerRef={readingRef}
              fnRef={stickyStartRef}
            />
            <DrawingLayer
              subject={subject}
              store={store}
              containerRef={readingRef}
              toolState={drawToolState}
              actionsRef={drawActionsRef}
            />
          </div>
        )}

        {tab === "flashcards" && (
          <Flashcards subject={subject} store={store} locked={false} onRequestAdmin={onRequestAdmin} />
        )}

        {tab === "practice" && (
          <Practice subject={subject} store={store} locked={false} onRequestAdmin={onRequestAdmin} />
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
