// ---- Admin panel: list users + change roles ----

function AdminView({ user, onSelfRoleChanged }) {
  const [users, setUsers] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [err, setErr] = React.useState(null);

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
    if (!confirm(`Change ${u.username}'s role from "${u.role}" to "${role}"?`)) return;
    try {
      await StudyApi.setRole(u.id, role);
      setUsers(cur => cur.map(x => x.id === u.id ? { ...x, role } : x));
      if (u.id === user.id) onSelfRoleChanged && onSelfRoleChanged(role);
    } catch (e) { alert("Couldn't change role: " + e.message); }
  }

  async function deleteUser(u) {
    if (u.id === user.id) {
      alert("Use Account → Delete account to delete yourself.");
      return;
    }
    if (!confirm(`Permanently delete ${u.username} and all their data?`)) return;
    try {
      await StudyApi.adminDeleteUser(u.id);
      setUsers(cur => cur.filter(x => x.id !== u.id));
    } catch (e) { alert("Couldn't delete: " + e.message); }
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
                 {u.id !== user.id && (
                   <button className="btn ghost small lib-delete" onClick={() => deleteUser(u)}>Delete</button>
                 )}
               </span>
             </div>
           ))}
         </div>
       )}
    </div>
  );
}

window.AdminView = AdminView;
