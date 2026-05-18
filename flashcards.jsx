function Flashcards({ subject, locked, store, onRequestAdmin }) {
  const cards = subject.flashcards;
  const [idx, setIdx] = React.useState(0);
  const [flipped, setFlipped] = React.useState(false);
  const [editor, setEditor] = React.useState({ open: false, initial: null });

  React.useEffect(() => { setIdx(0); setFlipped(false); }, [subject.id]);
  React.useEffect(() => {
    if (idx >= cards.length) setIdx(Math.max(0, cards.length - 1));
  }, [cards.length, idx]);

  const card = cards[idx];

  function next() { setFlipped(false); setTimeout(() => setIdx(i => (i + 1) % cards.length), 120); }
  function prev() { setFlipped(false); setTimeout(() => setIdx(i => (i - 1 + cards.length) % cards.length), 120); }
  function shuffle() {
    setFlipped(false);
    setIdx(Math.floor(Math.random() * cards.length));
  }

  function requestAdd() {
    setEditor({ open: true, initial: null });
  }
  function requestEdit(c) {
    setEditor({ open: true, initial: c });
  }

  React.useEffect(() => {
    function onKey(e) {
      if (editor.open) return;
      if (e.key === " ") { e.preventDefault(); setFlipped(f => !f); }
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cards.length, editor.open]);

  return (
    <div className="fade-in">
      <div className="tools-header">
        <h2>Flashcards</h2>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span className="meta">{cards.length} card{cards.length === 1 ? "" : "s"}</span>
          {!locked && <button className="btn small" onClick={requestAdd}>＋ New card</button>}
        </div>
      </div>

      {cards.length === 0 ? (
        <div className="empty-tool">{locked ? "No flashcards yet." : "No flashcards yet. Add your first one above."}</div>
      ) : (
        <>
          <div className="flashcard-stage">
            <div className={"flashcard" + (flipped ? " flipped" : "")} onClick={() => setFlipped(f => !f)}>
              <div className="flashcard-inner">
                <div className="flashcard-face">
                  <div className="corner">Question</div>
                  <div className="content">{card.front}</div>
                </div>
                <div className="flashcard-face back">
                  <div className="corner">Answer</div>
                  <div className="content">{card.back}</div>
                </div>
              </div>
            </div>
            <div className="flashcard-hint">Click card or press space to flip</div>
            <div className="flashcard-controls">
              <button className="btn ghost" onClick={prev} disabled={cards.length < 2}>← Prev</button>
              <span className="flashcard-counter">{idx + 1} / {cards.length}</span>
              <button className="btn ghost" onClick={next} disabled={cards.length < 2}>Next →</button>
              <button className="btn ghost small" onClick={shuffle} disabled={cards.length < 2}>Shuffle</button>
              {!locked && (
                <button className="btn ghost small" onClick={() => requestEdit(card)} title="Edit this card">
                  Edit
                </button>
              )}
            </div>
            <div className="flashcard-judge">
              {(() => {
                const learned = store.getProgress(subject.id).learnedCards.includes(card.id);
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

          <div style={{ marginTop: 40 }}>
            <div className="section-label">
              <h2 style={{ fontSize: 14, textTransform: "uppercase", letterSpacing: "0.08em", fontFamily: "var(--mono)", fontWeight: 500, color: "var(--ink-3)" }}>All cards</h2>
            </div>
            <div className="fc-list">
              {cards.map((c, i) => (
                <div key={c.id} className="fc-list-item" onClick={() => { setIdx(i); setFlipped(false); }}>
                  <div className="front">{c.front}</div>
                  <div className="back">{c.back}</div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <FlashcardEditor
        open={editor.open}
        initial={editor.initial}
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

window.Flashcards = Flashcards;
