// ---- Community Library (server-backed) ----

function StarRating({ value, onChange, size = 18, readOnly = false }) {
  const [hover, setHover] = React.useState(0);
  const display = hover || value || 0;
  return (
    <div className="star-rating" style={{ "--star-size": size + "px" }} onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map(s => (
        <button key={s} type="button"
                disabled={readOnly}
                className={"star" + (s <= display ? " filled" : "") + (readOnly ? " readonly" : "")}
                onMouseEnter={() => !readOnly && setHover(s)}
                onClick={() => !readOnly && onChange && onChange(s === value ? 0 : s)}
                aria-label={s + " star"}>
          ★
        </button>
      ))}
    </div>
  );
}

function avgRating(item) {
  const vals = Object.values(item.ratings || {}).map(r => r.stars);
  if (!vals.length) return 0;
  return vals.reduce((s, v) => s + v, 0) / vals.length;
}
function ratingCount(item) { return Object.keys(item.ratings || {}).length; }
function isVerified(item) { return (item.verifications || []).length > 0; }

function LibraryView({ user, subjects, onAdopt, onPromptSignIn }) {
  const [items, setItems] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [err, setErr] = React.useState(null);
  const [search, setSearch] = React.useState("");
  const [filter, setFilter] = React.useState("all");
  const [sort, setSort] = React.useState("newest");
  const [publishOpen, setPublishOpen] = React.useState(false);
  const [rating, setRating] = React.useState(null);
  const [detail, setDetail] = React.useState(null);
  const isGuest = !user;

  async function refresh() {
    try {
      setErr(null);
      const data = await StudyApi.listLibrary();
      setItems(data || []);
      setLoading(false);
    } catch (e) { setErr(e.message); setLoading(false); }
  }
  React.useEffect(() => { refresh(); }, []);

  let visible = items.filter(i => {
    const q = search.trim().toLowerCase();
    const matchesQuery = !q || (i.title || "").toLowerCase().includes(q) || (i.tagline || "").toLowerCase().includes(q) || (i.author || "").toLowerCase().includes(q);
    if (!matchesQuery) return false;
    if (filter === "verified") return isVerified(i);
    if (filter === "mine") return user && i.author === user.username;
    return true;
  });
  if (sort === "newest") visible = [...visible].sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0));
  if (sort === "rating") visible = [...visible].sort((a, b) => avgRating(b) - avgRating(a));
  if (sort === "title") visible = [...visible].sort((a, b) => (a.title || "").localeCompare(b.title || ""));

  async function handlePublish(subject) {
    try {
      const item = await StudyApi.publish(subject);
      setItems(cur => [item, ...cur]);
      setPublishOpen(false);
    } catch (e) { alert("Couldn't publish: " + e.message); }
  }
  async function handleRate(itemId, stars, comment) {
    try {
      const item = stars === 0 ? await StudyApi.removeRating(itemId) : await StudyApi.rate(itemId, stars, comment);
      setItems(cur => cur.map(x => x.id === itemId ? item : x));
      setRating(null);
    } catch (e) { alert("Couldn't save rating: " + e.message); }
  }
  async function handleVerify(item) {
    if (user.role !== "verifier" && user.role !== "admin") {
      alert("Only verifiers and admins can mark items as verified. Ask an admin to grant you the verifier role.");
      return;
    }
    const mine = (item.verifications || []).find(v => v.byName === user.username);
    try {
      const next = mine ? await StudyApi.unverify(item.id) : await StudyApi.verify(item.id);
      setItems(cur => cur.map(x => x.id === item.id ? next : x));
    } catch (e) { alert("Couldn't update verification: " + e.message); }
  }
  async function handleDelete(item) {
    if (!confirm(`Remove "${item.title}" from the library?`)) return;
    try {
      await StudyApi.deleteLibrary(item.id);
      setItems(cur => cur.filter(x => x.id !== item.id));
    } catch (e) { alert("Couldn't delete: " + e.message); }
  }

  return (
    <div className="library fade-in">
      <div className="library-hero">
        <div>
          <h1>Shared <em>library.</em></h1>
          <p>Subjects published by everyone on this server. Rate, verify, and adopt them into your study set.</p>
        </div>
        <div className="library-hero-actions">
          <button className="btn ghost" onClick={refresh} title="Refresh">⟳ Refresh</button>
          {isGuest ? (
            <button className="btn accent" onClick={onPromptSignIn} title="Sign in to publish">＋ Sign in to publish</button>
          ) : (
            <button className="btn accent" onClick={() => setPublishOpen(true)} disabled={subjects.length === 0}>＋ Publish a subject</button>
          )}
        </div>
      </div>

      <div className="library-toolbar">
        <div className="library-search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search library…" />
        </div>
        <div className="library-filters">
          <select value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="all">All ({items.length})</option>
            <option value="verified">Verified only</option>
            {!isGuest && <option value="mine">My uploads</option>}
          </select>
          <select value={sort} onChange={e => setSort(e.target.value)}>
            <option value="newest">Newest</option>
            <option value="rating">Top rated</option>
            <option value="title">Title A→Z</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="library-empty">Loading…</div>
      ) : err ? (
        <div className="library-empty" style={{ color: "var(--bad)" }}>Couldn't load library: {err}</div>
      ) : visible.length === 0 ? (
        <div className="library-empty">
          {items.length === 0
            ? "Nothing published yet. Click Publish to share one of your subjects."
            : "No results match those filters."}
        </div>
      ) : (
        <div className="library-grid">
          {visible.map(item => (
            <LibraryCard key={item.id} item={item} user={user}
              onAdopt={() => onAdopt(item.payload)}
              onRate={() => isGuest ? onPromptSignIn() : setRating({ item })}
              onToggleVerify={() => isGuest ? onPromptSignIn() : handleVerify(item)}
              onDelete={() => handleDelete(item)}
              onOpen={() => setDetail(item)}
            />
          ))}
        </div>
      )}

      <PublishSubjectModal open={publishOpen} subjects={subjects}
                           onClose={() => setPublishOpen(false)}
                           onPublish={handlePublish} />

      <RateModal open={!!rating} item={rating?.item} user={user}
                 onClose={() => setRating(null)}
                 onSave={(stars, comment) => handleRate(rating.item.id, stars, comment)} />

      <ItemDetailModal open={!!detail} item={detail} onClose={() => setDetail(null)} />
    </div>
  );
}

function LibraryCard({ item, user, onAdopt, onRate, onToggleVerify, onDelete, onOpen }) {
  const avg = avgRating(item);
  const n = ratingCount(item);
  const verified = isVerified(item);
  const verifFirst = (item.verifications || [])[0]?.byName;
  const isGuest = !user;
  const myRating = !isGuest ? (item.ratings?.[user.username]?.stars || 0) : 0;
  const isMine = !isGuest && (item.authorId === user.id || item.author === user.username);
  const iVerified = !isGuest && (item.verifications || []).find(v => v.byName === user.username);
  const canVerify = !isGuest && (user.role === "verifier" || user.role === "admin");
  const canDelete = !isGuest && (isMine || user.role === "admin");

  const subject = item.payload || {};
  const counts = {
    sections: subject.sections?.length || 0,
    cards: subject.flashcards?.length || 0,
    questions: subject.practice?.length || 0,
  };
  return (
    <div className="lib-card" style={{ "--swatch": item.color || "#888" }}>
      <div className="lib-swatch" />
      <div className="lib-head">
        <div className="lib-title-row">
          <h3 onClick={onOpen}>{item.title}</h3>
          {verified && <span className="lib-verified" title={verifFirst ? `Verified by ${verifFirst}` : "Verified"}>✓ Verified</span>}
        </div>
        {item.tagline && <p className="lib-tagline">{item.tagline}</p>}
      </div>
      <div className="lib-meta">
        <span>by <strong>{item.author}</strong></span>
        <span className="lib-dot" />
        <span>{counts.sections} readings · {counts.cards} cards · {counts.questions} questions</span>
      </div>
      <div className="lib-rating">
        <StarRating value={Math.round(avg * 2) / 2} size={14} readOnly />
        <span className="lib-rating-num">{avg ? avg.toFixed(1) : "—"}</span>
        <span className="lib-rating-count">{n ? `(${n} rating${n === 1 ? "" : "s"})` : "No ratings yet"}</span>
      </div>
      <div className="lib-actions">
        <button className="btn accent small" onClick={onAdopt}>Adopt</button>
        {!isGuest && (
          <button className="btn ghost small" onClick={onRate}>{myRating ? `Your ★${myRating}` : "Rate"}</button>
        )}
        {canVerify && (
          <button className={"btn ghost small" + (iVerified ? " verifier-on" : "")} onClick={onToggleVerify}>
            {iVerified ? "Unverify" : "Verify"}
          </button>
        )}
        {canDelete && <button className="btn ghost small lib-delete" onClick={onDelete} title="Remove from library">✕</button>}
      </div>
    </div>
  );
}

function PublishSubjectModal({ open, onClose, subjects, onPublish }) {
  const [selectedId, setSelectedId] = React.useState(subjects[0]?.id || "");
  React.useEffect(() => { if (open) setSelectedId(subjects[0]?.id || ""); }, [open, subjects]);
  const selected = subjects.find(s => s.id === selectedId);
  return (
    <Modal open={open} onClose={onClose} title="Publish a subject to the library">
      <p style={{ margin: 0, color: "var(--ink-2)", fontSize: 14, lineHeight: 1.55 }}>
        Publishing copies this subject — readings, flashcards and questions — to the shared library so other users on this server can adopt it.
      </p>
      {subjects.length === 0 ? (
        <div style={{ color: "var(--ink-3)", fontStyle: "italic" }}>You have no subjects to publish yet.</div>
      ) : (
        <>
          <div className="field">
            <label>Choose a subject</label>
            <select value={selectedId} onChange={e => setSelectedId(e.target.value)}>
              {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          {selected && (
            <div style={{ background: "var(--paper-2)", padding: "12px 14px", borderRadius: 8, fontFamily: "var(--mono)", fontSize: 12, color: "var(--ink-2)", lineHeight: 1.7 }}>
              {selected.sections.length} readings · {selected.flashcards.length} flashcards · {selected.practice.length} questions
            </div>
          )}
        </>
      )}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn accent" disabled={!selected} onClick={() => selected && onPublish(selected)}>Publish</button>
      </div>
    </Modal>
  );
}

function RateModal({ open, onClose, item, user, onSave }) {
  const [stars, setStars] = React.useState(0);
  const [comment, setComment] = React.useState("");
  React.useEffect(() => {
    if (open && item) {
      const r = item.ratings?.[user.username] || { stars: 0, comment: "" };
      setStars(r.stars); setComment(r.comment);
    }
  }, [open, item, user.username]);
  if (!open || !item) return null;
  return (
    <Modal open={open} onClose={onClose} title={`Rate "${item.title}"`}>
      <p style={{ margin: 0, color: "var(--ink-2)", fontSize: 14 }}>Your rating helps others find good study material. You can change it any time.</p>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "6px 0" }}>
        <StarRating value={stars} onChange={setStars} size={36} />
      </div>
      <div className="field">
        <label>Comment (optional)</label>
        <textarea rows={3} value={comment} onChange={e => setComment(e.target.value)} placeholder="What worked, what to improve…" />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        {stars > 0 && <button className="btn ghost small" onClick={() => onSave(0, "")}>Remove rating</button>}
        <div style={{ marginLeft: "auto", display: "flex", gap: 10 }}>
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn accent" disabled={!stars} onClick={() => onSave(stars, comment)}>Save rating</button>
        </div>
      </div>
    </Modal>
  );
}

function ItemDetailModal({ open, onClose, item }) {
  if (!open || !item) return null;
  const ratings = Object.entries(item.ratings || {}).map(([name, r]) => ({ name, ...r })).sort((a, b) => b.at - a.at);
  const verifications = item.verifications || [];
  return (
    <Modal open={open} onClose={onClose} wide title={item.title}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <span className="chip">subject</span>
        <span style={{ fontFamily: "var(--mono)", fontSize: 12, color: "var(--ink-3)" }}>by {item.author}</span>
        {isVerified(item) && <span className="lib-verified">✓ Verified</span>}
      </div>
      {item.tagline && <p style={{ margin: 0, fontFamily: "var(--serif)", fontStyle: "italic", fontSize: 17 }}>{item.tagline}</p>}

      {verifications.length > 0 && (
        <div className="detail-section">
          <h4>Verified by</h4>
          <ul className="detail-list">
            {verifications.map((v, i) => <li key={i}><strong>{v.byName}</strong> · {new Date(v.at).toLocaleDateString()}</li>)}
          </ul>
        </div>
      )}

      <div className="detail-section">
        <h4>Ratings ({ratings.length})</h4>
        {ratings.length === 0 ? <div style={{ color: "var(--ink-3)", fontStyle: "italic" }}>No ratings yet.</div> :
          <ul className="detail-list">
            {ratings.map(r => (
              <li key={r.name}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong>{r.name}</strong>
                  <StarRating value={r.stars} size={13} readOnly />
                </div>
                {r.comment && <div style={{ color: "var(--ink-2)", fontSize: 13.5, marginTop: 4 }}>{r.comment}</div>}
              </li>
            ))}
          </ul>}
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button className="btn" onClick={onClose}>Close</button>
      </div>
    </Modal>
  );
}

window.LibraryView = LibraryView;
