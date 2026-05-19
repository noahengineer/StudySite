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

function adoptStatus(item, subjects) {
  const adopted = (subjects || []).find(s => s.adoptedFrom === item.id);
  if (!adopted) return null;
  const version = adopted.adoptedLibraryVersion || 0;
  if (item.updatedAt && item.updatedAt > version) return "update";
  return "current";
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
  const [systemFilter, setSystemFilter] = React.useState("all");
  const [gradeFilter, setGradeFilter] = React.useState("all");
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

  const searchRaw = search.trim();
  const isUserSearch = searchRaw.startsWith("@");
  const schoolSystems = React.useMemo(() => {
    const seen = new Set();
    items.forEach(i => { if (i.payload?.schoolSystem) seen.add(i.payload.schoolSystem); });
    return [...seen].sort((a, b) => a.localeCompare(b));
  }, [items]);
  const grades = React.useMemo(() => {
    const seen = new Set();
    items.forEach(i => { if (i.payload?.grade) seen.add(String(i.payload.grade)); });
    return [...seen].sort((a, b) => Number(a) - Number(b));
  }, [items]);
  let visible = items.filter(i => {
    const q = searchRaw.toLowerCase();
    let matchesQuery;
    if (!q) {
      matchesQuery = true;
    } else if (isUserSearch) {
      matchesQuery = (i.author || "").toLowerCase().startsWith(q.slice(1));
    } else {
      matchesQuery = (i.title || "").toLowerCase().includes(q) || (i.tagline || "").toLowerCase().includes(q) || (i.author || "").toLowerCase().includes(q);
    }
    if (!matchesQuery) return false;
    if (filter === "verified") return isVerified(i);
    if (filter === "mine") return user && i.author === user.username;
    if (systemFilter !== "all" && (i.payload?.schoolSystem || "") !== systemFilter) return false;
    if (gradeFilter !== "all" && String(i.payload?.grade || "") !== gradeFilter) return false;
    return true;
  });
  if (sort === "newest") visible = [...visible].sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0));
  if (sort === "rating") visible = [...visible].sort((a, b) => avgRating(b) - avgRating(a));
  if (sort === "title") visible = [...visible].sort((a, b) => (a.title || "").localeCompare(b.title || ""));
  if (sort === "grade") visible = [...visible].sort((a, b) => Number(a.payload?.grade || 0) - Number(b.payload?.grade || 0));
  if (sort === "updates") {
    const rank = i => adoptStatus(i, subjects) === "update" ? 0 : adoptStatus(i, subjects) === "current" ? 1 : 2;
    visible = [...visible].sort((a, b) => rank(a) - rank(b));
  }

  async function handlePublish(subject, existingItemId, options = {}) {
    const { stickyNotes, drawings, ...publicSubject } = subject;
    if (options.includeDrawings && drawings?.length)    publicSubject.drawings    = drawings;
    if (options.includeStickyNotes && stickyNotes?.length) publicSubject.stickyNotes = stickyNotes;
    if (existingItemId) {
      const item = await StudyApi.updateLibrary(existingItemId, publicSubject);
      setItems(cur => cur.map(x => x.id === existingItemId ? item : x));
      showToast("Library entry updated.", "success");
    } else {
      const item = await StudyApi.publish(publicSubject);
      setItems(cur => [item, ...cur]);
      showToast(`"${subject.name}" published to the library.`, "success");
    }
    setPublishOpen(false);
  }
  async function handleRate(itemId, stars, comment) {
    try {
      const item = stars === 0 ? await StudyApi.removeRating(itemId) : await StudyApi.rate(itemId, stars, comment);
      setItems(cur => cur.map(x => x.id === itemId ? item : x));
      setRating(null);
    } catch (e) { showToast("Couldn't save rating: " + e.message, "error"); }
  }
  async function handleVerify(item) {
    if (user.role !== "verifier" && user.role !== "admin") {
      showToast("Only verifiers and admins can verify items. Ask an admin to grant you that role.", "error");
      return;
    }
    const mine = (item.verifications || []).find(v => v.byName === user.username);
    try {
      const next = mine ? await StudyApi.unverify(item.id) : await StudyApi.verify(item.id);
      setItems(cur => cur.map(x => x.id === item.id ? next : x));
    } catch (e) { showToast("Couldn't update verification: " + e.message, "error"); }
  }
  async function handleDelete(itemId) {
    try {
      await StudyApi.deleteLibrary(itemId);
      setItems(cur => cur.filter(x => x.id !== itemId));
    } catch (e) { showToast("Couldn't remove from library: " + e.message, "error"); }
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

      {isGuest && (
        <div className="library-guest-note">
          You can browse and <strong>adopt</strong> any subject without an account — it saves to this device.
          <button className="library-guest-signin" onClick={onPromptSignIn}>Sign in</button> to publish, rate, and sync across devices.
        </div>
      )}

      <div className="library-toolbar">
        <div className="library-search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search library… or @username" />
          {isUserSearch && searchRaw.length > 1 && (
            <span style={{ fontSize: 12, color: "var(--accent)", fontFamily: "var(--mono)", whiteSpace: "nowrap", paddingRight: 8 }}>
              by {searchRaw.slice(1) || "…"}
            </span>
          )}
        </div>
        <div className="library-filters">
          <select value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="all">All ({items.length})</option>
            <option value="verified">Verified only</option>
            {!isGuest && <option value="mine">My uploads</option>}
          </select>
          {schoolSystems.length > 0 && (
            <select value={systemFilter} onChange={e => setSystemFilter(e.target.value)}>
              <option value="all">All systems</option>
              {schoolSystems.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          )}
          {grades.length > 0 && (
            <select value={gradeFilter} onChange={e => setGradeFilter(e.target.value)}>
              <option value="all">All grades</option>
              {grades.map(g => <option key={g} value={g}>Grade {g}</option>)}
            </select>
          )}
          <select value={sort} onChange={e => setSort(e.target.value)}>
            <option value="newest">Newest</option>
            <option value="rating">Top rated</option>
            <option value="title">Title A→Z</option>
            <option value="grade">Grade ↑</option>
            {!isGuest && <option value="updates">Has update</option>}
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
            <LibraryCard key={item.id} item={item} user={user} subjects={subjects}
              onAdopt={() => onAdopt(item)}
              onRate={() => isGuest ? onPromptSignIn() : setRating({ item })}
              onToggleVerify={() => isGuest ? onPromptSignIn() : handleVerify(item)}
              onDelete={() => handleDelete(item.id)}
              onOpen={() => setDetail(item)}
            />
          ))}
        </div>
      )}

      <PublishSubjectModal open={publishOpen} subjects={subjects} items={items} user={user}
                           onClose={() => setPublishOpen(false)}
                           onPublish={handlePublish} />

      <RateModal open={!!rating} item={rating?.item} user={user}
                 onClose={() => setRating(null)}
                 onSave={(stars, comment) => handleRate(rating.item.id, stars, comment)} />

      <ItemDetailModal open={!!detail} item={detail} onClose={() => setDetail(null)} />
    </div>
  );
}

function LibraryCard({ item, user, subjects, onAdopt, onRate, onToggleVerify, onDelete, onOpen }) {
  const [confirmDelete, setConfirmDelete] = React.useState(false);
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
  const status = !isGuest ? adoptStatus(item, subjects) : null;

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
          {status === "update" && <span className="lib-update-badge">↑ Update</span>}
          {status === "current" && <span className="lib-adopted-badge">✓ Adopted</span>}
        </div>
        {item.tagline && <p className="lib-tagline">{item.tagline}</p>}
        {(item.payload?.schoolSystem || item.payload?.grade) && (
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 4 }}>
            {item.payload?.schoolSystem && <span className="lib-school-badge">{item.payload.schoolSystem}</span>}
            {item.payload?.grade && <span className="lib-school-badge">Grade {item.payload.grade}</span>}
          </div>
        )}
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
        {canDelete && (confirmDelete ? (
          <span className="confirm-inline">
            Remove?
            <button className="btn danger small" onClick={onDelete}>Yes</button>
            <button className="btn ghost small" onClick={() => setConfirmDelete(false)}>No</button>
          </span>
        ) : (
          <button className="btn ghost small lib-delete" onClick={() => setConfirmDelete(true)} title="Remove from library">✕</button>
        ))}
      </div>
    </div>
  );
}

function PublishSubjectModal({ open, onClose, subjects, items, user, onPublish }) {
  const [selectedId, setSelectedId]           = React.useState(subjects[0]?.id || "");
  const [err, setErr]                         = React.useState(null);
  const [saving, setSaving]                   = React.useState(false);
  const [includeDrawings, setIncludeDrawings]         = React.useState(false);
  const [includeStickyNotes, setIncludeStickyNotes]   = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setSelectedId(subjects[0]?.id || "");
      setErr(null); setSaving(false);
      setIncludeDrawings(false); setIncludeStickyNotes(false);
    }
  }, [open, subjects]);

  const selected = subjects.find(s => s.id === selectedId);
  const existingEntry = selected && user
    ? (items || []).find(i => i.author === user.username && i.sourceSubjectId === selected.id)
    : null;

  const hasDrawings    = (selected?.drawings?.length    || 0) > 0;
  const hasStickyNotes = (selected?.stickyNotes?.length || 0) > 0;

  async function submit() {
    if (!selected || saving) return;
    setErr(null); setSaving(true);
    try {
      await onPublish(selected, existingEntry?.id, { includeDrawings, includeStickyNotes });
    } catch (e) {
      setErr(e.message || "Something went wrong. Please try again.");
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={existingEntry ? "Update your published subject" : "Publish a subject to the library"}>
      <p style={{ margin: 0, color: "var(--ink-2)", fontSize: 14, lineHeight: 1.55 }}>
        {existingEntry
          ? "This subject is already in the library. Updating will replace the published content with your latest changes."
          : "Publishing copies this subject — readings, flashcards and questions — to the shared library so other users on this server can adopt it."}
      </p>
      {subjects.length === 0 ? (
        <div style={{ color: "var(--ink-3)", fontStyle: "italic" }}>You have no subjects to publish yet.</div>
      ) : (
        <>
          <div className="field">
            <label>Choose a subject</label>
            <select value={selectedId} onChange={e => { setSelectedId(e.target.value); setErr(null); setIncludeDrawings(false); setIncludeStickyNotes(false); }}>
              {subjects.map(s => {
                const alreadyPublished = user && (items || []).some(i => i.author === user.username && i.sourceSubjectId === s.id);
                return <option key={s.id} value={s.id}>{s.name}{alreadyPublished ? " (published)" : ""}</option>;
              })}
            </select>
          </div>
          {selected && (
            <div style={{ background: "var(--paper-2)", padding: "12px 14px", borderRadius: 8, fontFamily: "var(--mono)", fontSize: 12, color: "var(--ink-2)", lineHeight: 1.7 }}>
              {selected.sections.length} readings · {selected.flashcards.length} flashcards · {selected.practice.length} questions
            </div>
          )}
          {selected && (hasDrawings || hasStickyNotes) && (
            <div style={{ borderTop: "1px solid var(--rule)", paddingTop: 14 }}>
              <div style={{ fontFamily: "var(--mono)", fontSize: 11, color: "var(--ink-3)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 10 }}>
                Personal content to include
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {hasDrawings && (
                  <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", fontSize: 14, color: "var(--ink-2)" }}>
                    <input type="checkbox" checked={includeDrawings} onChange={e => setIncludeDrawings(e.target.checked)} />
                    <span>Annotations <span style={{ fontFamily: "var(--mono)", fontSize: 11, color: "var(--ink-3)" }}>({selected.drawings.length} stroke{selected.drawings.length !== 1 ? "s" : ""})</span></span>
                  </label>
                )}
                {hasStickyNotes && (
                  <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", fontSize: 14, color: "var(--ink-2)" }}>
                    <input type="checkbox" checked={includeStickyNotes} onChange={e => setIncludeStickyNotes(e.target.checked)} />
                    <span>Pinned notes <span style={{ fontFamily: "var(--mono)", fontSize: 11, color: "var(--ink-3)" }}>({selected.stickyNotes.length} note{selected.stickyNotes.length !== 1 ? "s" : ""})</span></span>
                  </label>
                )}
                <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--ink-3)", fontStyle: "italic" }}>
                  These will be visible to anyone who adopts this subject.
                </p>
              </div>
            </div>
          )}
        </>
      )}
      {err && <div className="auth-err">{err}</div>}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
        <button className="btn ghost" onClick={onClose} disabled={saving}>Cancel</button>
        <button className="btn accent" disabled={!selected || saving} onClick={submit}>
          {saving ? "Saving…" : existingEntry ? "Update" : "Publish"}
        </button>
      </div>
    </Modal>
  );
}

function RateModal({ open, onClose, item, user, onSave }) {
  const [stars, setStars] = React.useState(0);
  const [comment, setComment] = React.useState("");
  React.useEffect(() => {
    if (open && item && user) {
      const r = item.ratings?.[user.username] || { stars: 0, comment: "" };
      setStars(r.stars); setComment(r.comment);
    }
  }, [open, item, user?.username]);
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
