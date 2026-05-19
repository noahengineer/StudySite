// ---- Auth UI: login / register splash ----

function AuthSplash({ onAuthed, onGuest }) {
  const [mode, setMode] = React.useState("login"); // login | register
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPw, setShowPw] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState("");

  async function submit(e) {
    e?.preventDefault();
    if (busy) return;
    if (!username.trim() || !password) { setErr("Username and password required."); return; }
    setBusy(true); setErr("");
    try {
      const fn = mode === "login" ? StudyApi.login : StudyApi.register;
      const res = await fn(username.trim(), password);
      StudyApi.setSessionToken(res.token);
      onAuthed(res.user);
    } catch (e) {
      setErr(e.message || "Something went wrong.");
    }
    setBusy(false);
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-mark">S</div>
          <div className="auth-brand-name">Study<em>desk</em></div>
        </div>
        <h1 className="auth-title">
          {mode === "login" ? "Welcome back." : "Make an account."}
        </h1>
        <p className="auth-sub">
          {mode === "login"
            ? "Sign in to sync your subjects, flashcards and progress."
            : "Your first account on this server becomes the admin."}
        </p>

        <form onSubmit={submit} className="auth-form">
          <div className="field">
            <label>Username</label>
            <input value={username} onChange={e => setUsername(e.target.value)}
                   autoComplete="username" autoFocus />
          </div>
          <div className="field">
            <label>Password</label>
            <div className="pw-input">
              <input type={showPw ? "text" : "password"} value={password}
                     onChange={e => setPassword(e.target.value)}
                     autoComplete={mode === "login" ? "current-password" : "new-password"} />
              <button type="button" className="pw-toggle" onClick={() => setShowPw(s => !s)}>
                {showPw ? "Hide" : "Show"}
              </button>
            </div>
          </div>
          {err && (
            <div className="auth-err">
              {err}
              {mode === "login" && (
                <span className="auth-err-hint">
                  {" "}No account?{" "}
                  <button type="button" className="auth-err-link"
                          onClick={() => { setMode("register"); setErr(""); }}>
                    Create one →
                  </button>
                </span>
              )}
            </div>
          )}
          <button type="submit" className="btn accent auth-submit" disabled={busy}>
            {busy ? "…" : (mode === "login" ? "Sign in" : "Create account")}
          </button>
        </form>

        <div className="auth-toggle">
          {mode === "login" ? (
            <>New here? <button type="button" onClick={() => { setMode("register"); setErr(""); }}>Create an account</button></>
          ) : (
            <>Already have an account? <button type="button" onClick={() => { setMode("login"); setErr(""); }}>Sign in</button></>
          )}
        </div>

        <div className="auth-or"><span>or</span></div>
        <button type="button" className="btn ghost auth-guest" onClick={onGuest}>
          Continue without an account
        </button>
        <div className="auth-guest-hint">
          You can study locally. Sign in to sync, publish or rate library content.
        </div>

        <div className="auth-foot">
          Server: <code>{StudyApi.baseUrl}</code>
        </div>
      </div>
    </div>
  );
}

window.AuthSplash = AuthSplash;
