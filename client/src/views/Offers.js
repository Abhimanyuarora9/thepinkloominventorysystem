import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api';

const blank = { label: '', min_amount: '', percent: '', start_date: '', end_date: '', active: true };

export default function Offers({ money }) {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(blank);
  const [err, setErr] = useState('');
  const [editId, setEditId] = useState(null);
  const [editForm, setEditForm] = useState(blank);
  const [editErr, setEditErr] = useState('');

  const load = useCallback(() => api.get('/discounts').then(setRows), []);
  useEffect(() => { load(); }, [load]);

  const add = async () => {
    setErr('');
    if (!form.label.trim()) return setErr('Enter a label, e.g. "10% off orders above 300"');
    if (!form.min_amount || Number(form.min_amount) <= 0) return setErr('Enter a minimum order amount');
    if (!form.percent || Number(form.percent) <= 0) return setErr('Enter a discount percentage');
    try {
      await api.post('/discounts', {
        label: form.label.trim(), min_amount: Number(form.min_amount), percent: Number(form.percent),
        start_date: form.start_date || null, end_date: form.end_date || null, active: form.active,
      });
      setForm(blank);
      load();
    } catch (e) { setErr(e.message); }
  };

  const startEdit = (r) => {
    setEditId(r.id);
    setEditForm({
      label: r.label, min_amount: r.min_amount, percent: r.percent,
      start_date: r.start_date ? r.start_date.slice(0, 10) : '',
      end_date: r.end_date ? r.end_date.slice(0, 10) : '',
      active: r.active !== false,
    });
    setEditErr('');
  };
  const cancelEdit = () => { setEditId(null); setEditForm(blank); setEditErr(''); };
  const saveEdit = async () => {
    if (!editForm.label.trim()) return setEditErr('Enter a label');
    try {
      await api.put('/discounts/' + editId, {
        label: editForm.label.trim(), min_amount: Number(editForm.min_amount), percent: Number(editForm.percent),
        start_date: editForm.start_date || null, end_date: editForm.end_date || null, active: editForm.active,
      });
      cancelEdit();
      load();
    } catch (e) { setEditErr(e.message); }
  };
  const del = async (id) => {
    if (!window.confirm('Delete this offer? It will stop being auto-applied on new bills.')) return;
    await api.del('/discounts/' + id);
    load();
  };

  const fmtDate = (d) => d ? d.slice(0, 10) : '—';

  return (
    <>
      <div className="topbar"><h2>Offers & Discounts</h2></div>
      <div className="hint" style={{ marginTop: -14, marginBottom: 14 }}>
        Tiered discounts auto-apply on the New Bill screen once the cart subtotal reaches the minimum amount, within
        the date window (leave dates blank for "always on"). The highest qualifying tier wins, and staff can remove
        it on a specific bill if needed.
      </div>

      <div className="panel">
        <h3>Add Offer</h3>
        <div style={{ padding: 22 }}>
          {err && <div style={{ color: '#c62828', marginBottom: 12 }}>{err}</div>}
          <div className="field"><label>Label</label>
            <input value={form.label} onChange={e => setForm({ ...form, label: e.target.value })} placeholder="e.g. 15% off orders above 500" />
          </div>
          <div className="row3">
            <div className="field"><label>Minimum order amount</label>
              <input type="number" value={form.min_amount} onChange={e => setForm({ ...form, min_amount: e.target.value })} />
            </div>
            <div className="field"><label>Discount %</label>
              <input type="number" value={form.percent} onChange={e => setForm({ ...form, percent: e.target.value })} />
            </div>
            <div className="field"><label>Active</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className={form.active ? 'btn sm' : 'btn ghost sm'} style={{ flex: 1 }} onClick={() => setForm({ ...form, active: true })}>On</button>
                <button type="button" className={!form.active ? 'btn sm' : 'btn ghost sm'} style={{ flex: 1 }} onClick={() => setForm({ ...form, active: false })}>Off</button>
              </div>
            </div>
          </div>
          <div className="row2">
            <div className="field"><label>Valid from (optional)</label>
              <input type="date" value={form.start_date} onChange={e => setForm({ ...form, start_date: e.target.value })} />
            </div>
            <div className="field"><label>Valid until (optional)</label>
              <input type="date" value={form.end_date} onChange={e => setForm({ ...form, end_date: e.target.value })} />
            </div>
          </div>
          <button className="btn" onClick={add}>+ Add Offer</button>
        </div>
      </div>

      <div className="panel">
        {editErr && <div style={{ color: '#c62828', padding: '14px 22px 0' }}>{editErr}</div>}
        <table>
          <thead><tr>
            <th>Label</th><th className="right">Min. Order</th><th className="right">Discount</th>
            <th>Valid From</th><th>Valid Until</th><th>Status</th><th></th>
          </tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id}>
                {editId === r.id ? (
                  <>
                    <td><input value={editForm.label} onChange={e => setEditForm({ ...editForm, label: e.target.value })} /></td>
                    <td className="right"><input type="number" style={{ textAlign: 'right' }} value={editForm.min_amount} onChange={e => setEditForm({ ...editForm, min_amount: e.target.value })} /></td>
                    <td className="right"><input type="number" style={{ textAlign: 'right' }} value={editForm.percent} onChange={e => setEditForm({ ...editForm, percent: e.target.value })} /></td>
                    <td><input type="date" value={editForm.start_date} onChange={e => setEditForm({ ...editForm, start_date: e.target.value })} /></td>
                    <td><input type="date" value={editForm.end_date} onChange={e => setEditForm({ ...editForm, end_date: e.target.value })} /></td>
                    <td>
                      <button type="button" className={editForm.active ? 'btn sm' : 'btn ghost sm'} onClick={() => setEditForm({ ...editForm, active: !editForm.active })}>{editForm.active ? 'On' : 'Off'}</button>
                    </td>
                    <td className="right">
                      <button className="btn ghost sm" onClick={saveEdit}>Save</button>
                      <button className="btn ghost sm" onClick={cancelEdit} style={{ marginLeft: 6 }}>Cancel</button>
                    </td>
                  </>
                ) : (
                  <>
                    <td>{r.label}</td>
                    <td className="right">{money(r.min_amount)}</td>
                    <td className="right"><strong>{r.percent}%</strong></td>
                    <td>{fmtDate(r.start_date)}</td>
                    <td>{fmtDate(r.end_date)}</td>
                    <td><span className={'badge ' + (r.active !== false ? 'ok' : 'pending')}>{r.active !== false ? 'Active' : 'Off'}</span></td>
                    <td className="right">
                      <button className="btn ghost sm" onClick={() => startEdit(r)}>Edit</button>
                      <button className="btn danger sm" onClick={() => del(r.id)} style={{ marginLeft: 6 }}>Delete</button>
                    </td>
                  </>
                )}
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan="7" className="empty">No offers configured yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
