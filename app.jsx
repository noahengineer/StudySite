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
  const [locked, setLocked] = React.useState(true);
  const [accountMenuOpen, setAccountMenuOpen] = React.useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = React.useState(false);
  const sync = useSyncState();

  function requestAdmin(onSuccess) { setLocked(false); onSuccess && onSuccess(); }

  function openSubject(id) { setView({ name: "subject", subjectId: id }); window.scrollTo({ top: 0 }); }
  function backHome() { setView({ name: "home", subjectId: null }); window.scrollTo({ top: 0 }); }
  function openUtilities() { setView({ name: "utilities" }); window.scrollTo({ top: 0 }); }
  function openProgress() { setView({ name: "progress" }); window.scrollTo({ top: 0 }); }
  function openLibrary() { setView({ name: "library" }); window.scrollTo({ top: 0 }); }
  function openAdmin() { setView({ name: "admin" }); window.scrollTo({ top: 0 }); }

  function togglePill() { setLocked(l => !l); }

  async function handleLogout() {
    try { await StudyApi.logout(); } catch {}
    onLogout();
  }
  async function handleDeleteAccount() {
    try { await StudyApi.deleteMe(); } catch (e) { alert("Couldn't delete: " + e.message); return; }
    StudyApi.clearToken();
    onLogout();
  }

  function adoptSubjectFromLibrary(payload) {
    const newId = store.addSubject((payload.name || "Subject") + " (adopted)", payload.tagline, payload.color);
    (payload.sections || []).forEach(sec => store.addSection(newId, {
      title: sec.title,
      body: sec.body,
      ...(sec.blocks ? { blocks: JSON.parse(JSON.stringify(sec.blocks)) } : {}),
    }));
    (payload.flashcards || []).forEach(fc => store.addFlashcard(newId, { front: fc.front, back: fc.back }));
    (payload.practice || []).forEach(q => store.addQuestion(newId, JSON.parse(JSON.stringify(q))));
    setView({ name: "home" });
    setTimeout(() => alert(`"${payload.name}" was adopted into your subjects.`), 100);
  }

  const subject = view.name === "subject" ? store.data.subjects.find(s => s.id === view.subjectId) : null;
  React.useEffect(() => {
    if (view.name === "subject" && !subject && !store.loading) backHome();
  }, [subject, view.name, store.loading]);

  const inSubjects = view.name === "home" || view.name === "subject";

  if (store.loading) {
    return (
      <>
        <Topbar user={user} view={view} sync={sync} locked={locked}
                onBack={backHome} onLibrary={openLibrary}
                onProgress={openProgress} onUtilities={openUtilities}
                onTogglePill={togglePill}
                onOpenAccountMenu={() => setAccountMenuOpen(true)} />
        <div style={{ padding: "80px 40px", textAlign: "center", color: "var(--ink-3)", fontFamily: "var(--serif)", fontStyle: "italic" }}>Loading your study set…</div>
      </>
    );
  }
  if (store.error) {
    return (
      <>
        <Topbar user={user} view={view} sync={sync} locked={locked}
                onBack={backHome} onLibrary={openLibrary}
                onProgress={openProgress} onUtilities={openUtilities}
                onTogglePill={togglePill}
                onOpenAccountMenu={() => setAccountMenuOpen(true)} />
        <div style={{ padding: "80px 40px", textAlign: "center", color: "var(--bad)", fontFamily: "var(--serif)" }}>
          Could not load your data: {store.error}
        </div>
      </>
    );
  }

  return (
    <>
      <Topbar user={user} view={view} sync={sync} locked={locked}
              onBack={backHome} onLibrary={openLibrary}
              onProgress={openProgress} onUtilities={openUtilities}
              onTogglePill={togglePill}
              onOpenAccountMenu={() => setAccountMenuOpen(!accountMenuOpen)} />

      {view.name === "home" && (
        <HomeView store={store} locked={locked} onOpenSubject={openSubject} onRequestAdmin={requestAdmin} />
      )}
      {view.name === "subject" && subject && (
        <SubjectView subject={subject} store={store} locked={locked}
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
    </>
  );
}

function Topbar({ user, view, sync, locked, onBack, onLibrary, onProgress, onUtilities, onTogglePill, onOpenAccountMenu }) {
  const inSubjects = view.name === "home" || view.name === "subject";
  return (
    <header className="topbar">
      <div className="brand" onClick={onBack}>
        <div className="mark">S</div>
        <div className="name">Study<em>desk</em></div>
      </div>
      <nav className="top-nav">
        <button className={inSubjects ? "active" : ""} onClick={onBack}>Subjects</button>
        <button className={view.name === "library" ? "active" : ""} onClick={onLibrary}>Library</button>
        <button className={view.name === "progress" ? "active" : ""} onClick={onProgress}>Progress</button>
        <button className={view.name === "utilities" ? "active" : ""} onClick={onUtilities}>Tools</button>
      </nav>
      <div className="top-right">
        {user ? <SyncPill state={sync} /> : <GuestPill />}
        <button className={"lock-pill" + (locked ? "" : " unlocked")} onClick={onTogglePill}
                title={locked ? "Unlock edit mode" : "Lock edit mode"}>
          <span className="dot" />
          {locked ? "Edit locked" : "Edit unlocked"}
        </button>
        <AccountPill user={user} onClick={onOpenAccountMenu} />
      </div>
    </header>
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

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
