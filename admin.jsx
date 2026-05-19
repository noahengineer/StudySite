// ---- Admin panel: list users + change roles ----

function AdminView({ user, onSelfRoleChanged }) {
  const [users, setUsers] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [err, setErr] = React.useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState(null);

  async function refresh() {
    try {
      setErr(null);
      const data = await StudyApi.listUsers();
      setUsers(data || []);
      setLoading(false);
    } catch (e) { setErr(e.message); setLoading(false); }
  }
  React.useEffect(() => { refresh(); }, []);

  async function changeRole(u, role) {
    if (u.role === role) return;
    try {
      await StudyApi.setRole(u.id, role);
      setUsers(cur => cur.map(x => x.id === u.id ? { ...x, role } : x));
      if (u.id === user.id) onSelfRoleChanged && onSelfRoleChanged(role);
    } catch (e) { showToast("Couldn't change role: " + e.message, "error"); }
  }

  async function deleteUser(u) {
    if (u.id === user.id) {
      showToast("Use Account → Delete account to delete yourself.", "error");
      return;
    }
    try {
      await StudyApi.adminDeleteUser(u.id);
      setUsers(cur => cur.filter(x => x.id !== u.id));
      setConfirmDeleteId(null);
    } catch (e) { showToast("Couldn't delete user: " + e.message, "error"); }
  }

  return (
    <div className="admin-view fade-in">
      <div className="admin-hero">
        <h1>Manage <em>users.</em></h1>
        <p>Promote trusted contributors to <strong>verifier</strong> so they can mark library items as accurate.</p>
      </div>
      {loading ? <div className="library-empty">Loading…</div> :
       err ? <div className="library-empty" style={{ color: "var(--bad)" }}>{err}</div> :
       (
         <div className="admin-table">
           <div className="admin-row admin-head">
             <span>User</span>
             <span>Joined</span>
             <span>Role</span>
             <span></span>
           </div>
           {users.map(u => (
             <div key={u.id} className="admin-row">
               <span className="admin-user">
                 <span className="menu-avatar">{(u.username || "?").charAt(0).toUpperCase()}</span>
                 <strong>{u.username}</strong>
                 {u.id === user.id && <span className="profile-current-tag">you</span>}
               </span>
               <span className="admin-joined">{new Date((u.created_at || 0) * 1000).toLocaleDateString()}</span>
               <span>
                 <select value={u.role} onChange={e => changeRole(u, e.target.value)}>
                   <option value="user">user</option>
                   <option value="verifier">verifier</option>
                   <option value="admin">admin</option>
                 </select>
               </span>
               <span className="admin-actions">
                 {u.id !== user.id && (confirmDeleteId === u.id ? (
                   <span className="confirm-inline">
                     Delete user?
                     <button className="btn danger small" onClick={() => deleteUser(u)}>Delete</button>
                     <button className="btn ghost small" onClick={() => setConfirmDeleteId(null)}>Cancel</button>
                   </span>
                 ) : (
                   <button className="btn ghost small lib-delete" onClick={() => setConfirmDeleteId(u.id)}>Delete</button>
                 ))}
               </span>
             </div>
           ))}
         </div>
       )}
    </div>
  );
}

window.AdminView = AdminView;
