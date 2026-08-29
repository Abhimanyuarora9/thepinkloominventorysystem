import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../api';

export default function Users({ currentUser }) {
  const [users, setUsers] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ email: '', password: '', role: 'staff' });
  const [error, setError] = useState('');

  const load = useCallback(() => api.get('/auth/users').then(setUsers).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);

  const addUser = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/auth/users', form);
      setForm({ email: '', password: '', role: 'staff' });
      setShowAdd(false);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const removeUser = async (u) => {
    if (!window.confirm(`Remove ${u.email}?`)) return;
    await api.del(`/auth/users/${u.id}`);
    load();
  };

  return (
    <div>
      <div className="topbar">
        <h2>Users</h2>
        <button className="btn" onClick={() => setShowAdd(true)}>+ Add User</button>
      </div>

      <div className="panel">
        <table>
          <thead>
            <tr><th>Email</th><th>Role</th><th>Added</th><th></th></tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.email}</td>
                <td><span className="badge cat">{u.role}</span></td>
                <td>{new Date(u.created_at).toLocaleDateString()}</td>
                <td className="right">
                  {u.id !== currentUser.id && (
                    <button className="btn danger sm" onClick={() => removeUser(u)}>Remove</button>
                  )}
                </td>
              </tr>
            ))}
            {!users.length && (
              <tr><td colSpan={4} className="empty">No users yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <div className="modal-bg" onClick={() => setShowAdd(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Add User</h3>
            {error && <div className="login-error">{error}</div>}
            <form onSubmit={addUser}>
              <div className="field">
                <label>Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                  autoFocus
                />
              </div>
              <div className="field">
                <label>Password</label>
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  required
                  minLength={8}
                />
                <div className="hint">At least 8 characters.</div>
              </div>
              <div className="field">
                <label>Role</label>
                <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  <option value="staff">Staff</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn ghost" onClick={() => setShowAdd(false)}>Cancel</button>
                <button type="submit" className="btn">Add User</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
