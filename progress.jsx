function ProgressView({ store, onOpenSubject }) {
  const subjects = store.data.subjects;

  // global aggregates
  const totals = subjects.reduce((acc, s) => {
    const p = store.getProgress(s.id);
    acc.sections += s.sections.length;
    acc.sectionsRead += p.readSections.filter((id) => s.sections.find((x) => x.id === id)).length;
    acc.cards += s.flashcards.length;
    acc.cardsLearned += p.learnedCards.filter((id) => s.flashcards.find((c) => c.id === id)).length;
    acc.attempts += p.practiceAttempts.length;
    p.practiceAttempts.forEach((a) => acc.activityDates.add(new Date(a.date).toDateString()));
    p.readSections.forEach(() => {});
    return acc;
  }, { sections: 0, sectionsRead: 0, cards: 0, cardsLearned: 0, attempts: 0, activityDates: new Set() });

  const streak = calcStreak(subjects, store);

  return (
    <div className="progress-view fade-in">
      <div className="progress-hero">
        <h1>Your <em>progress.</em></h1>
        <p>How you're doing across every subject.</p>
      </div>

      <div className="progress-overview">
        <OverviewStat label="Subjects" value={subjects.length} />
        <OverviewStat label="Sections read" value={`${totals.sectionsRead} / ${totals.sections}`} pct={pct(totals.sectionsRead, totals.sections)} accent="var(--accent)" />
        <OverviewStat label="Cards mastered" value={`${totals.cardsLearned} / ${totals.cards}`} pct={pct(totals.cardsLearned, totals.cards)} accent="#5d8a5d" />
        <OverviewStat label="Practice rounds" value={totals.attempts} />
        <OverviewStat label="Day streak" value={streak} suffix={streak === 1 ? "day" : "days"} />
      </div>

      <h2 className="progress-section-title">By subject</h2>
      {subjects.length === 0 ?
      <div className="progress-empty">No subjects yet. Add one from the Subjects tab to start tracking progress.</div> :

      <div className="progress-grid">
          {subjects.map((s) =>
        <SubjectProgressCard key={s.id} subject={s} store={store} onOpen={() => onOpenSubject(s.id)} />
        )}
        </div>
      }

      <Last7Days subjects={subjects} store={store} />
    </div>);

}

function pct(a, b) {return b > 0 ? Math.round(a / b * 100) : 0;}

function OverviewStat({ label, value, suffix, pct, accent }) {
  return (
    <div className="overview-stat">
      <div className="overview-stat-label">{label}</div>
      <div className="overview-stat-value">
        {value}{suffix && <span className="overview-stat-suffix"> {suffix}</span>}
      </div>
      {typeof pct === "number" &&
      <div className="overview-stat-bar"><div style={{ width: pct + "%", background: accent || "var(--accent)" }} /></div>
      }
    </div>);

}

function SubjectProgressCard({ subject, store, onOpen }) {
  const [confirmReset, setConfirmReset] = React.useState(false);
  const p = store.getProgress(subject.id);
  const sectionsTotal = subject.sections.length;
  const sectionsRead = p.readSections.filter((id) => subject.sections.find((x) => x.id === id)).length;
  const cardsTotal = subject.flashcards.length;
  const cardsLearned = p.learnedCards.filter((id) => subject.flashcards.find((c) => c.id === id)).length;
  const bestAttempt = p.practiceAttempts.reduce((best, a) => {
    const ratio = a.total > 0 ? a.correct / a.total : 0;
    return !best || ratio > best.ratio ? { ratio, attempt: a } : best;
  }, null);
  const lastAttempt = p.practiceAttempts[0];

  const sectionsPct = pct(sectionsRead, sectionsTotal);
  const cardsPct = pct(cardsLearned, cardsTotal);
  const bestPct = bestAttempt ? Math.round(bestAttempt.ratio * 100) : null;

  const overall = Math.round((sectionsPct + cardsPct + (bestPct || 0)) / 3);

  return (
    <div className="subject-progress" onClick={onOpen} style={{ "--swatch": subject.color }}>
      <div className="sp-stripe" />
      <div className="sp-head">
        <h3>{subject.name}</h3>
        <div className="sp-overall">
          <div className="sp-ring">
            <svg viewBox="0 0 36 36">
              <circle cx="18" cy="18" r="15" fill="none" stroke="var(--paper-2)" strokeWidth="3" />
              <circle cx="18" cy="18" r="15" fill="none"
              stroke={subject.color} strokeWidth="3" strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 15}
              strokeDashoffset={2 * Math.PI * 15 * (1 - overall / 100)}
              transform="rotate(-90 18 18)" />
            </svg>
            <div className="sp-ring-text" style={{ fontSize: "10px", textAlign: "center", padding: "20px" }}>{overall}<span>%</span></div>
          </div>
        </div>
      </div>

      <div className="sp-stats">
        <SubjectBar label="Reading" value={sectionsRead} total={sectionsTotal} pct={sectionsPct} color={subject.color} />
        <SubjectBar label="Flashcards" value={cardsLearned} total={cardsTotal} pct={cardsPct} color={subject.color} />
        <div className="sp-best">
          <div className="sp-best-label">Best practice</div>
          <div className="sp-best-value">
            {bestAttempt ?
            <>
                <strong>{bestAttempt.attempt.correct} / {bestAttempt.attempt.total}</strong>
                <span className="sp-best-pct">({bestPct}%)</span>
              </> :
            <span className="sp-best-none">Not attempted</span>}
          </div>
          {lastAttempt &&
          <div className="sp-best-last">Last: {timeAgo(lastAttempt.date)} — {lastAttempt.correct}/{lastAttempt.total}</div>
          }
        </div>
      </div>

      {p.practiceAttempts.length >= 2 &&
      <div className="sp-trend">
          <div className="sp-trend-label">Recent attempts</div>
          <div className="sp-trend-bars">
            {p.practiceAttempts.slice(0, 8).reverse().map((a, i) => {
            const r = a.total > 0 ? a.correct / a.total : 0;
            return (
              <div key={i} className="sp-trend-bar" title={`${a.correct}/${a.total} on ${new Date(a.date).toLocaleDateString()}`}>
                  <div style={{ height: Math.max(6, r * 100) + "%", background: subject.color }} />
                </div>);

          })}
          </div>
        </div>
      }

      {confirmReset ? (
        <span className="confirm-inline" onClick={e => e.stopPropagation()} style={{ padding: "6px 0" }}>
          Reset all progress?
          <button className="btn danger small" onClick={(e) => { e.stopPropagation(); store.resetSubjectProgress(subject.id); setConfirmReset(false); }}>Reset</button>
          <button className="btn ghost small" onClick={(e) => { e.stopPropagation(); setConfirmReset(false); }}>Cancel</button>
        </span>
      ) : (
        <button className="sp-reset" onClick={(e) => { e.stopPropagation(); setConfirmReset(true); }}>
          Reset progress
        </button>
      )}
    </div>);

}

function SubjectBar({ label, value, total, pct, color }) {
  return (
    <div className="sp-bar-row">
      <div className="sp-bar-label">
        <span>{label}</span>
        <span className="sp-bar-count">{value} / {total}</span>
      </div>
      <div className="sp-bar-track">
        <div className="sp-bar-fill" style={{ width: pct + "%", background: color }} />
      </div>
    </div>);

}

function calcStreak(subjects, store) {
  const days = new Set();
  subjects.forEach((s) => {
    const p = store.getProgress(s.id);
    p.practiceAttempts.forEach((a) => days.add(new Date(a.date).toDateString()));
  });
  if (days.size === 0) return 0;
  let streak = 0;
  const d = new Date();
  for (let i = 0; i < 365; i++) {
    const key = d.toDateString();
    if (days.has(key)) {
      streak++;
    } else if (i === 0) {















      // allow today to be empty if yesterday was active
    } else {break;}d.setDate(d.getDate() - 1);}return streak;}function timeAgo(ts) {if (!ts) return "—";const s = Math.floor((Date.now() - ts) / 1000);if (s < 30) return "just now";if (s < 60) return s + "s ago";const m = Math.floor(s / 60);if (m < 60) return m + "m ago";const h = Math.floor(m / 60);
  if (h < 24) return h + "h ago";
  const d = Math.floor(h / 24);
  return d + "d ago";
}

function Last7Days({ subjects, store }) {
  // Build a 7-day grid: per day, count attempts
  const days = [];
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  for (let i = 6; i >= 0; i--) {
    const day = new Date(d);
    day.setDate(d.getDate() - i);
    days.push({ date: day, key: day.toDateString(), count: 0, sections: 0 });
  }
  subjects.forEach((s) => {
    const p = store.getProgress(s.id);
    p.practiceAttempts.forEach((a) => {
      const key = new Date(a.date).toDateString();
      const day = days.find((x) => x.key === key);
      if (day) day.count += 1;
    });
  });

  const max = Math.max(...days.map((d) => d.count), 1);
  const total = days.reduce((s, d) => s + d.count, 0);
  if (total === 0) return null;

  return (
    <div className="last-7">
      <h2 className="progress-section-title">Activity — last 7 days</h2>
      <div className="last-7-row">
        {days.map((d, i) =>
        <div key={i} className="last-7-day">
            <div className="last-7-track">
              <div className="last-7-fill" style={{ height: d.count / max * 100 + "%" }} />
            </div>
            <div className="last-7-count">{d.count || ""}</div>
            <div className="last-7-label">{d.date.toLocaleDateString(undefined, { weekday: "short" })}</div>
          </div>
        )}
      </div>
    </div>);

}

window.ProgressView = ProgressView;