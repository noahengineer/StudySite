function Practice({ subject, locked, store, onRequestAdmin }) {
  const qs = subject.practice;
  const [idx, setIdx] = React.useState(0);
  const [picked, setPicked] = React.useState(null);
  const [shortInput, setShortInput] = React.useState("");
  const [shortResult, setShortResult] = React.useState(null); // null | true | false
  const [score, setScore] = React.useState({ correct: 0, answered: 0 });
  const [editor, setEditor] = React.useState({ open: false, initial: null });

  React.useEffect(() => { reset(); }, [subject.id]);
  React.useEffect(() => {
    if (idx >= qs.length) setIdx(Math.max(0, qs.length - 1));
  }, [qs.length, idx]);
  React.useEffect(() => {
    setPicked(null);
    setShortInput("");
    setShortResult(null);
  }, [idx]);

  // record practice attempt when round completes
  const recordedRef = React.useRef(false);
  React.useEffect(() => {
    if (qs.length > 0 && score.answered === qs.length && !recordedRef.current) {
      store.recordPracticeAttempt(subject.id, { correct: score.correct, total: qs.length });
      recordedRef.current = true;
    }
  }, [score.answered, qs.length]);

  const q = qs[idx];
  const qType = q?.type || (typeof q?.answer === "string" ? "short" : "mc");
  const answered = qType === "short" ? shortResult !== null : picked !== null;

  function pickMc(i) {
    if (picked !== null) return;
    setPicked(i);
    setScore(s => ({ correct: s.correct + (i === q.answer ? 1 : 0), answered: s.answered + 1 }));
  }
  function submitShort() {
    if (shortResult !== null) return;
    const targets = String(q.answer || "").split("|").map(s => s.trim().toLowerCase()).filter(Boolean);
    const got = shortInput.trim().toLowerCase();
    const correct = targets.includes(got);
    setShortResult(correct);
    setScore(s => ({ correct: s.correct + (correct ? 1 : 0), answered: s.answered + 1 }));
  }
  function next() {
    setIdx(i => (i + 1) % qs.length);
  }
  function reset() {
    setIdx(0); setPicked(null); setShortInput(""); setShortResult(null);
    setScore({ correct: 0, answered: 0 });
    recordedRef.current = false;
  }

  function requestAdd() {
    setEditor({ open: true, initial: null });
  }
  function requestEdit(qq) {
    setEditor({ open: true, initial: qq });
  }

  return (
    <div className="fade-in">
      <div className="tools-header">
        <h2>Practice questions</h2>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span className="meta">{qs.length} question{qs.length === 1 ? "" : "s"}</span>
          <button className="btn small" onClick={requestAdd}>＋ New question</button>
        </div>
      </div>

      {qs.length === 0 ? (
        <div className="empty-tool">No practice questions yet. Add the first one above.</div>
      ) : (
        <>
          <div className="practice-q">
            <div className="q-meta-row">
              <span className="num">Question {idx + 1} of {qs.length}</span>
              <div className="q-tags">
                <span className="q-type-tag">{qTypeLabel(qType)}</span>
                {q.difficulty && <span className={"q-diff diff-" + q.difficulty}>{q.difficulty}</span>}
              </div>
            </div>
            <h3 className="question" dangerouslySetInnerHTML={{ __html: richHtml(q.question) }} />

            {qType === "mc" && (
              <div className="practice-choices">
                {q.choices.map((c, i) => {
                  let cls = "practice-choice";
                  if (picked !== null) {
                    if (i === q.answer) cls += " correct";
                    else if (i === picked) cls += " wrong";
                  }
                  return (
                    <button key={i} className={cls} onClick={() => pickMc(i)} disabled={picked !== null}>
                      <span className="letter">{String.fromCharCode(65 + i)}</span>
                      <span dangerouslySetInnerHTML={{ __html: richHtml(c) }} />
                    </button>
                  );
                })}
              </div>
            )}

            {qType === "tf" && (
              <div className="tf-row">
                {["True", "False"].map((label, i) => {
                  let cls = "tf-choice";
                  if (picked !== null) {
                    if (i === q.answer) cls += " correct";
                    else if (i === picked) cls += " wrong";
                  }
                  return (
                    <button key={i} className={cls} onClick={() => pickMc(i)} disabled={picked !== null}>
                      {label}
                    </button>
                  );
                })}
              </div>
            )}

            {qType === "short" && (
              <div className="short-row">
                <input
                  className={"short-input" + (shortResult === true ? " correct" : shortResult === false ? " wrong" : "")}
                  value={shortInput}
                  onChange={e => setShortInput(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && submitShort()}
                  placeholder="Type your answer…"
                  disabled={shortResult !== null}
                />
                <button className="btn accent" onClick={submitShort} disabled={shortResult !== null || !shortInput.trim()}>
                  Check
                </button>
                {shortResult === false && (
                  <div className="short-feedback">
                    Correct answer: <strong>{String(q.answer).split("|")[0].trim()}</strong>
                  </div>
                )}
              </div>
            )}

            {answered && q.explanation && (
              <div className="practice-explanation">
                <strong>{isCorrect(q, qType, picked, shortResult) ? "Correct" : "Not quite"} — </strong>
                <span dangerouslySetInnerHTML={{ __html: richHtml(q.explanation) }} />
              </div>
            )}
            <div className="practice-footer">
              <div className="score-pill">Score: {score.correct} / {score.answered}</div>
              <div style={{ display: "flex", gap: 10 }}>
                <button className="btn ghost small" onClick={() => requestEdit(q)}>Edit question</button>
                <button className="btn ghost" onClick={reset}>Restart</button>
                <button className="btn accent" onClick={next} disabled={!answered && qs.length > 1}>
                  {idx === qs.length - 1 ? "Loop ↻" : "Next →"}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      <QuestionEditor
        open={editor.open}
        initial={editor.initial}
        onClose={() => setEditor({ open: false, initial: null })}
        onSave={(patch) => {
          if (editor.initial) store.updateQuestion(subject.id, editor.initial.id, patch);
          else store.addQuestion(subject.id, patch);
          setEditor({ open: false, initial: null });
        }}
        onDelete={editor.initial ? () => {
          store.deleteQuestion(subject.id, editor.initial.id);
          setEditor({ open: false, initial: null });
        } : null}
      />
    </div>
  );
}

function qTypeLabel(t) {
  if (t === "tf") return "True / False";
  if (t === "short") return "Short answer";
  return "Multiple choice";
}
function isCorrect(q, qType, picked, shortResult) {
  if (qType === "short") return shortResult === true;
  return picked === q.answer;
}

window.Practice = Practice;
