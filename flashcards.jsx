function Flashcards({ subject, locked, store, onRequestAdmin }) {
  const cards = subject.flashcards;
  const [idx, setIdx] = React.useState(0);
  const [flipped, setFlipped] = React.useState(false);
  const [editor, setEditor] = React.useState({ open: false, initial: null });
  const [deckFilter, setDeckFilter] = React.useState("all");

  const progress = store.getProgress(subject.id);
  const learnedCards = progress.learnedCards;

  const sections = React.useMemo(() => {
    const seen = new Set();
    cards.forEach(c => { if (c.section) seen.add(c.section); });
    return [...seen];
  }, [cards]);

  const activeDeck = React.useMemo(() => {
    if (deckFilter === "all") return cards;
    if (deckFilter === "unknown") return cards.filter(c => !learnedCards.includes(c.id));
    return cards.filter(c => (c.section || "") === deckFilter);
  }, [cards, deckFilter, learnedCards]);

  React.useEffect(() => { setIdx(0); setFlipped(false); }, [subject.id]);
  React.useEffect(() => { setIdx(0); setFlipped(false); }, [deckFilter]);
  React.useEffect(() => {
    if (activeDeck.length > 0 && idx >= activeDeck.length) setIdx(activeDeck.length - 1);
  }, [activeDeck.length, idx]);

  const card = activeDeck[idx];

  function next() { setFlipped(false); setTimeout(() => setIdx(i => (i + 1) % Math.max(1, activeDeck.length)), 120); }
  function prev() { setFlipped(false); setTimeout(() => setIdx(i => (i - 1 + activeDeck.length) % Math.max(1, activeDeck.length)), 120); }
  function shuffle() { setFlipped(false); setIdx(Math.floor(Math.random() * activeDeck.length)); }

  function requestAdd() { setEditor({ open: true, initial: null }); }
  function requestEdit(c) { setEditor({ open: true, initial: c }); }

  React.useEffect(() => {
    function onKey(e) {
      if (editor.open) return;
      if (e.key === " ") { e.preventDefault(); setFlipped(f => !f); }
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeDeck.length, editor.open]);

  const unknownCount = cards.filter(c => !learnedCards.includes(c.id)).length;

  return (
    <div className="fade-in">
      <div className="tools-header">
        <h2>Flashcards</h2>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span className="meta">{cards.length} card{cards.length === 1 ? "" : "s"}</span>
          <button className="btn small" onClick={requestAdd}>＋ New card</button>
        </div>
      </div>

      {cards.length === 0 ? (
        <div className="empty-tool">No flashcards yet. Add your first one above.</div>
      ) : (
        <>
          {/* Deck filter tabs */}
          <div className="fc-deck-tabs">
            <button className={"fc-deck-tab" + (deckFilter === "all" ? " active" : "")} onClick={() => setDeckFilter("all")}>
              All <span className="fc-tab-count">{cards.length}</span>
            </button>
            <button className={"fc-deck-tab" + (deckFilter === "unknown" ? " active" : "")} onClick={() => setDeckFilter("unknown")}>
              Not learned <span className="fc-tab-count">{unknownCount}</span>
            </button>
            {sections.map(s => (
              <button key={s} className={"fc-deck-tab" + (deckFilter === s ? " active" : "")} onClick={() => setDeckFilter(s)}>
                {s} <span className="fc-tab-count">{cards.filter(c => c.section === s).length}</span>
              </button>
            ))}
          </div>

          {activeDeck.length === 0 ? (
            <div className="empty-tool">
              {deckFilter === "unknown" ? "All cards are marked as learned — great work!" : "No cards in this section yet."}
            </div>
          ) : (
            <div className="flashcard-stage">
              <div className={"flashcard" + (flipped ? " flipped" : "")} onClick={() => setFlipped(f => !f)}>
                <div className="flashcard-inner">
                  <div className="flashcard-face">
                    <div className="corner">Question</div>
                    <div className="content" dangerouslySetInnerHTML={{ __html: richHtml(card.front) }} />
                  </div>
                  <div className="flashcard-face back">
                    <div className="corner">Answer</div>
                    <div className="content" dangerouslySetInnerHTML={{ __html: richHtml(card.back) }} />
                  </div>
                </div>
              </div>
              <div className="flashcard-hint">Click card or press space to flip</div>
              <div className="flashcard-controls">
                <button className="btn ghost" onClick={prev} disabled={activeDeck.length < 2}>← Prev</button>
                <span className="flashcard-counter">{idx + 1} / {activeDeck.length}</span>
                <button className="btn ghost" onClick={next} disabled={activeDeck.length < 2}>Next →</button>
                <button className="btn ghost small" onClick={shuffle} disabled={activeDeck.length < 2}>Shuffle</button>
                <button className="btn ghost small" onClick={() => requestEdit(card)}>Edit</button>
              </div>
              <div className="flashcard-judge">
                {(() => {
                  const learned = learnedCards.includes(card.id);
                  return (
                    <button
                      className={"btn " + (learned ? "accent" : "ghost")}
                      onClick={() => { store.toggleCardLearned(subject.id, card.id); if (!learned) setTimeout(next, 250); }}
                    >
                      {learned ? "✓ Got it — tap to un-mark" : "I know this one"}
                    </button>
                  );
                })()}
              </div>
            </div>
          )}

          {/* Card list */}
          <div style={{ marginTop: 40 }}>
            <div className="section-label">
              <h2 style={{ fontSize: 14, textTransform: "uppercase", letterSpacing: "0.08em", fontFamily: "var(--mono)", fontWeight: 500, color: "var(--ink-3)" }}>
                {deckFilter === "all" ? "All cards" : deckFilter === "unknown" ? "Not learned" : deckFilter}
              </h2>
            </div>

            {sections.length > 0 && deckFilter === "all" ? (
              // Grouped by section
              <>
                {cards.filter(c => !c.section).length > 0 && (
                  <div className="fc-group">
                    <div className="fc-section-header">General</div>
                    <div className="fc-list">
                      {cards.filter(c => !c.section).map(c => (
                        <FcListItem key={c.id} c={c} learned={learnedCards.includes(c.id)}
                          onClick={() => { setIdx(cards.indexOf(c)); setFlipped(false); }} />
                      ))}
                    </div>
                  </div>
                )}
                {sections.map(s => (
                  <div key={s} className="fc-group">
                    <div className="fc-section-header">{s}</div>
                    <div className="fc-list">
                      {cards.filter(c => c.section === s).map(c => (
                        <FcListItem key={c.id} c={c} learned={learnedCards.includes(c.id)}
                          onClick={() => { setIdx(cards.indexOf(c)); setFlipped(false); }} />
                      ))}
                    </div>
                  </div>
                ))}
              </>
            ) : (
              <div className="fc-list">
                {activeDeck.map((c, i) => (
                  <FcListItem key={c.id} c={c} learned={learnedCards.includes(c.id)}
                    onClick={() => { setIdx(i); setFlipped(false); }} />
                ))}
              </div>
            )}
          </div>
        </>
      )}

      <FlashcardEditor
        open={editor.open}
        initial={editor.initial}
        existingSections={sections}
        onClose={() => setEditor({ open: false, initial: null })}
        onSave={(patch) => {
          if (editor.initial) store.updateFlashcard(subject.id, editor.initial.id, patch);
          else store.addFlashcard(subject.id, patch);
          setEditor({ open: false, initial: null });
        }}
        onDelete={editor.initial ? () => {
          store.deleteFlashcard(subject.id, editor.initial.id);
          setEditor({ open: false, initial: null });
        } : null}
      />
    </div>
  );
}

function FcListItem({ c, learned, onClick }) {
  return (
    <div className={"fc-list-item" + (learned ? " fc-learned" : "")} onClick={onClick}>
      {learned && <span className="fc-learned-badge">✓</span>}
      <div className="front" dangerouslySetInnerHTML={{ __html: richHtml(c.front) }} />
      <div className="back" dangerouslySetInnerHTML={{ __html: richHtml(c.back) }} />
      {c.section && <div className="fc-section-tag">{c.section}</div>}
    </div>
  );
}

window.Flashcards = Flashcards;
