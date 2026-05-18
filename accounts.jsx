// ---- Account / user menu (server-backed + guest) ----

function AccountPill({ user, onClick }) {
  const isGuest = !user;
  const initial = isGuest ? "?" : (user.username || "?").trim().charAt(0).toUpperCase();
  return (
    <button className={"account-pill" + (isGuest ? " guest" : "")} onClick={onClick} title="Account">
      <span className="account-avatar">{initial}</span>
      <span className="account-name">{isGuest ? "Guest" : user.username}</span>
      {!isGuest && <span className={"role-badge role-" + user.role}>{user.role}</span>}
      <span className="account-caret">▾</span>
    </button>
  );
}

function AccountMenu({ open, user, onClose, onLogout, onDelete, onOpenAdmin, onSignIn }) {
  if (!open) return null;
  const isGuest = !user;
  return (
    <>
      <div className="menu-backdrop" onClick={onClose} />
      <div className="account-menu" role="menu">
        <div className="menu-section">
          <div className="menu-account-head">
            <span className="menu-avatar large">{isGuest ? "?" : (user.username || "?").charAt(0).toUpperCase()}</span>
            <div>
              <div className="menu-account-name">{isGuest ? "Guest" : user.username}</div>
              <div className="menu-account-role">{isGuest ? "Local data — not synced" : ("Role: " + user.role)}</div>
            </div>
          </div>
        </div>
        <div className="menu-divider" />
        {isGuest ? (
          <>
            <div className="menu-section">
              <button className="menu-item" onClick={() => { onClose(); onSignIn(); }}>
                <span className="menu-icon">→</span> Sign in / create account
              </button>
            </div>
            <div className="menu-foot">
              Your guest data lives in this browser. Signing in lets you sync, publish to the library, and verify content.
            </div>
          </>
        ) : (
          <>
            <div className="menu-section">
              {user.role === "admin" && (
                <button className="menu-item" onClick={() => { onClose(); onOpenAdmin(); }}>
                  <span className="menu-icon">⚙</span> Manage users
                </button>
              )}
              <button className="menu-item" onClick={() => { onClose(); onLogout(); }}>
                <span className="menu-icon">↪</span> Sign out
              </button>
            </div>
            <div className="menu-divider" />
            <div className="menu-section">
              <button className="menu-item danger" onClick={() => { onClose(); onDelete(); }}>
                <span className="menu-icon">⌫</span> Delete account…
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}

function DeleteAccountModal({ open, onClose, user, onConfirm }) {
  const [typed, setTyped] = React.useState("");
  React.useEffect(() => { if (open) setTyped(""); }, [open]);
  if (!open || !user) return null;
  const match = typed.trim() === user.username.trim();
  return (
    <Modal open={open} onClose={onClose} title="Delete account">
      <p style={{ margin: 0, color: "var(--ink-2)", fontSize: 14, lineHeight: 1.55 }}>
        This will permanently delete <strong>{user.username}</strong> from the server, along with all of your subjects, flashcards, questions, progress and utilities. <strong>This cannot be undone.</strong>
      </p>
      <p style={{ margin: 0, color: "var(--ink-2)", fontSize: 14, lineHeight: 1.55 }}>
        Your published library items will remain (they belong to the library), but won't be linked to your account anymore.
      </p>
      <div className="field">
        <label>Type <code>{user.username}</code> to confirm</label>
        <input value={typed} onChange={e => setTyped(e.target.value)}
               onKeyDown={e => { if (e.key === "Enter" && match) onConfirm(); }}
               placeholder={user.username} autoFocus />
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn delete-confirm" disabled={!match} onClick={onConfirm}>Delete account</button>
      </div>
    </Modal>
  );
}

Object.assign(window, { AccountPill, AccountMenu, DeleteAccountModal });
