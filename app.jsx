function App() {
  const [authState, setAuthState] = React.useState({ status: "checking", user: null });

  // initial auth check
  React.useEffect(() => {
    (async () => {
      if (!StudyApi.hasToken()) { setAuthState({ status: "anon", user: null }); return; }
      try {
        const user = await StudyApi.me();
        setAuthState({ status: "authed", user });
      } catch {
        StudyApi.clearToken();
        setAuthState({ status: "anon", user: null });
      }
    })();
  }, []);

  if (authState.status === "checking") {
    return <div className="app-loading"><div className="app-loading-inner"><div className="app-loading-spinner" /><div>Connecting…</div></div></div>;
  }
  if (authState.status === "anon") {
    return <AuthSplash
      onAuthed={(user) => setAuthState({ status: "authed", user })}
      onGuest={() => setAuthState({ status: "guest", user: null })}
    />;
  }

  // authed OR guest
  return <AuthedApp
    user={authState.user}
    isGuest={authState.status === "guest"}
    setUser={(u) => setAuthState({ status: "authed", user: u })}
    onLogout={() => { StudyApi.clearToken(); setAuthState({ status: "anon", user: null }); }}
    onPromptSignIn={() => setAuthState({ status: "anon", user: null })}
  />;
}

function AuthedApp({ user, isGuest, setUser, onLogout, onPromptSignIn }) {
  const store = useApiStore(user);
  const [view, setView] = React.useState({ name: "home", subjectId: null });
  const [accountMenuOpen, setAccountMenuOpen] = React.useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = React.useState(false);
  const [adoptConflict, setAdoptConflict] = React.useState(null);
  const sync = useSyncState();

  function requestAdmin(onSuccess) { onSuccess && onSuccess(); }

  function openSubject(id) { setView({ name: "subject", subjectId: id }); window.scrollTo({ top: 0 }); }
  function backHome() { setView({ name: "home", subjectId: null }); window.scrollTo({ top: 0 }); }
  function openUtilities() { setView({ name: "utilities" }); window.scrollTo({ top: 0 }); }
  function openProgress() { setView({ name: "progress" }); window.scrollTo({ top: 0 }); }
  function openLibrary() { setView({ name: "library" }); window.scrollTo({ top: 0 }); }
  function openAdmin() { setView({ name: "admin" }); window.scrollTo({ top: 0 }); }

  async function handleLogout() {
    try { await StudyApi.logout(); } catch {}
    onLogout();
  }
  async function handleDeleteAccount() {
    try { await StudyApi.deleteMe(); } catch (e) { showToast("Couldn't delete account: " + e.message, "error"); return; }
    StudyApi.clearToken();
    onLogout();
  }

  function doAdoptNew(item) {
    const payload = item.payload || item;
    const newId = store.addSubject(
      (payload.name || "Subject") + " (adopted)", payload.tagline, payload.color,
      { adoptedFrom: item.id || null, adoptedLibraryVersion: item.updatedAt || item.publishedAt || 0 }
    );
    (payload.sections || []).forEach(sec => store.addSection(newId, {
      title: sec.title,
      body: sec.body,
      ...(sec.blocks ? { blocks: JSON.parse(JSON.stringify(sec.blocks)) } : {}),
    }));
    (payload.flashcards || []).forEach(fc => store.addFlashcard(newId, { front: fc.front, back: fc.back }));
    (payload.practice || []).forEach(q => store.addQuestion(newId, JSON.parse(JSON.stringify(q))));
    setAdoptConflict(null);
    setView({ name: "home" });
    setTimeout(() => showToast(
      isGuest
        ? `"${payload.name}" added — guest mode, saved on this device only.`
        : `"${payload.name}" adopted into your subjects.`,
      "success"
    ), 100);
  }

  function doUpdateAdopted(item, existingSubjectId) {
    const payload = item.payload || item;
    const sections = (payload.sections || []).map(sec => ({
      id: uid("sec"),
      title: sec.title || "Untitled",
      body: sec.body || "",
      ...(sec.blocks ? { blocks: JSON.parse(JSON.stringify(sec.blocks)).map(b => ({ ...b, id: uidBlock() })) } : {}),
    }));
    const flashcards = (payload.flashcards || []).map(fc => ({ id: uid("fc"), front: fc.front || "", back: fc.back || "" }));
    const practice = (payload.practice || []).map(q => ({ ...JSON.parse(JSON.stringify(q)), id: uid("q") }));
    store.updateSubject(existingSubjectId, { sections, flashcards, practice, adoptedLibraryVersion: item.updatedAt || item.publishedAt || 0 });
    setAdoptConflict(null);
    const name = store.data.subjects.find(s => s.id === existingSubjectId)?.name || "Subject";
    showToast(`"${name}" updated with the latest content from the library.`, "success");
  }

  function adoptSubjectFromLibrary(item) {
    const libraryId = item.id;
    const existing = libraryId
      ? store.data.subjects.find(s => s.adoptedFrom === libraryId)
      : null;
    if (existing) {
      setAdoptConflict({ item, existing });
      return;
    }
    doAdoptNew(item);
  }

  const subject = view.name === "subject" ? store.data.subjects.find(s => s.id === view.subjectId) : null;
  React.useEffect(() => {
    if (view.name === "subject" && !subject && !store.loading) backHome();
  }, [subject, view.name, store.loading]);

  const inSubjects = view.name === "home" || view.name === "subject";

  if (store.loading) {
    return (
      <>
        <Topbar user={user} view={view} sync={sync}
                onBack={backHome} onLibrary={openLibrary}
                onProgress={openProgress} onUtilities={openUtilities}
                onOpenAccountMenu={() => setAccountMenuOpen(true)} />
        <div style={{ padding: "80px 40px", textAlign: "center", color: "var(--ink-3)", fontFamily: "var(--serif)", fontStyle: "italic" }}>Loading your study set…</div>
      </>
    );
  }
  if (store.error) {
    return (
      <>
        <Topbar user={user} view={view} sync={sync}
                onBack={backHome} onLibrary={openLibrary}
                onProgress={openProgress} onUtilities={openUtilities}
                onOpenAccountMenu={() => setAccountMenuOpen(true)} />
        <div style={{ padding: "80px 40px", textAlign: "center", color: "var(--bad)", fontFamily: "var(--serif)" }}>
          Could not load your data: {store.error}
        </div>
      </>
    );
  }

  return (
    <>
      <Topbar user={user} view={view} sync={sync}
              onBack={backHome} onLibrary={openLibrary}
              onProgress={openProgress} onUtilities={openUtilities}
              onOpenAccountMenu={() => setAccountMenuOpen(!accountMenuOpen)} />

      {view.name === "home" && (
        <HomeView store={store} locked={false} onOpenSubject={openSubject} onRequestAdmin={requestAdmin} />
      )}
      {view.name === "subject" && subject && (
        <SubjectView subject={subject} store={store} locked={false}
                     onBack={backHome} onRequestAdmin={requestAdmin} />
      )}
      {view.name === "utilities" && <UtilitiesView user={user} />}
      {view.name === "progress" && <ProgressView store={store} onOpenSubject={openSubject} />}
      {view.name === "library" && (
        <LibraryView user={user} subjects={store.data.subjects}
                     onAdopt={adoptSubjectFromLibrary}
                     onPromptSignIn={onPromptSignIn} />
      )}
      {view.name === "admin" && user && user.role === "admin" && (
        <AdminView user={user} onSelfRoleChanged={(role) => setUser({ ...user, role })} />
      )}

      <PasswordGate />

      <AccountMenu open={accountMenuOpen} user={user}
                   onClose={() => setAccountMenuOpen(false)}
                   onLogout={handleLogout}
                   onDelete={() => setDeleteAccountOpen(true)}
                   onOpenAdmin={openAdmin}
                   onSignIn={onPromptSignIn} />

      <DeleteAccountModal open={deleteAccountOpen} user={user}
                          onClose={() => setDeleteAccountOpen(false)}
                          onConfirm={handleDeleteAccount} />

      <AdoptConflictModal
        open={!!adoptConflict}
        conflict={adoptConflict}
        onClose={() => setAdoptConflict(null)}
        onUpdate={() => doUpdateAdopted(adoptConflict.item, adoptConflict.existing.id)}
        onAddCopy={() => doAdoptNew(adoptConflict.item)}
      />
    </>
  );
}

function Topbar({ user, view, sync, onBack, onLibrary, onProgress, onUtilities, onOpenAccountMenu }) {
  const inSubjects = view.name === "home" || view.name === "subject";
  return (
    <header className="topbar">
      <div className="brand" onClick={onBack}>
        <div className="mark">Y</div>
        <div className="name">Your<em>subjects</em></div>
      </div>
      <nav className="top-nav">
        <button className={inSubjects ? "active" : ""} onClick={onBack}>Subjects</button>
        <button className={view.name === "library" ? "active" : ""} onClick={onLibrary}>Library</button>
        <button className={view.name === "progress" ? "active" : ""} onClick={onProgress}>Progress</button>
        <button className={view.name === "utilities" ? "active" : ""} onClick={onUtilities}>Tools</button>
      </nav>
      <div className="top-right">
        {user ? <SyncPill state={sync} /> : <GuestPill />}
        <AccountPill user={user} onClick={onOpenAccountMenu} />
      </div>
    </header>
  );
}

function AdoptConflictModal({ open, conflict, onClose, onUpdate, onAddCopy }) {
  if (!open || !conflict) return null;
  const { item, existing } = conflict;
  return (
    <Modal open={open} onClose={onClose} title="Already in your subjects">
      <p style={{ margin: 0, color: "var(--ink-2)", fontSize: 14, lineHeight: 1.6 }}>
        You already have <strong>{existing.name}</strong> adopted from <strong>{item.title}</strong>.
        What would you like to do?
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }}>
        <button className="btn accent" style={{ justifyContent: "flex-start", textAlign: "left", padding: "12px 16px" }} onClick={onUpdate}>
          <div style={{ fontWeight: 600, marginBottom: 2 }}>Update existing copy</div>
          <div style={{ fontSize: 12, opacity: 0.8, fontWeight: 400 }}>Replace the readings, flashcards and questions with the latest version from the library</div>
        </button>
        <button className="btn ghost" style={{ justifyContent: "flex-start", textAlign: "left", padding: "12px 16px" }} onClick={onAddCopy}>
          <div style={{ fontWeight: 600, marginBottom: 2 }}>Add as a new copy</div>
          <div style={{ fontSize: 12, opacity: 0.7, fontWeight: 400 }}>Keep your existing copy and add a second one alongside it</div>
        </button>
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 4 }}>
        <button className="btn ghost" onClick={onClose}>Cancel</button>
      </div>
    </Modal>
  );
}

function ToastContainer() {
  const [toasts, setToasts] = React.useState([]);
  React.useEffect(() => ToastBus.subscribe(t => {
    setToasts(ts => [...ts, t]);
    setTimeout(() => setToasts(ts => ts.filter(x => x.id !== t.id)), 3500);
  }), []);
  if (!toasts.length) return null;
  return (
    <div className="toast-container">
      {toasts.map(t => <div key={t.id} className={"toast " + t.type}>{t.msg}</div>)}
    </div>
  );
}

function SyncPill({ state }) {
  if (!state) return null;
  let label = "Synced";
  let cls = "sync-pill saved";
  if (state.status === "saving") { label = "Saving…"; cls = "sync-pill saving"; }
  else if (state.status === "error") { label = "Save failed"; cls = "sync-pill error"; }
  else if (state.status === "idle") return null;
  return <span className={cls} title={state.err || ""}><span className="dot" />{label}</span>;
}

function GuestPill() {
  return <span className="sync-pill" title="Guest mode — data stays on this device"><span className="dot" />Local only</span>;
}

function AppWithToasts() {
  return (
    <>
      <App />
      <ToastContainer />
    </>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<AppWithToasts />);
