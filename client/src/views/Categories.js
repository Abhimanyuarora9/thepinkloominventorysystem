import React, { useEffect, useState, useCallback, useRef } from 'react';
import { api } from '../api';
import * as XLSX from 'xlsx';

const blank = { name: '', landing_cost: '', selling_price: '' };

export default function Categories({ money }) {
  const [cats, setCats] = useState([]);
  const [q, setQ] = useState('');
  const [form, setForm] = useState(blank);
  const [err, setErr] = useState('');
  const [editId, setEditId] = useState(null);
  const [editForm, setEditForm] = useState(blank);
  const [editErr, setEditErr] = useState('');
  const fileRef = useRef();

  const load = useCallback(() => api.get('/categories').then(setCats), []);
  useEffect(() => { load(); }, [load]);

  const filtered = cats.filter(c => c.name.toLowerCase().includes(q.toLowerCase()));

  const add = async () => {
    setErr('');
    const trimmed = form.name.trim();
    if (!trimmed) return;
    if (cats.some(c => c.name.toLowerCase() === trimmed.toLowerCase())) {
      setErr('A category with this name already exists — edit it in the table below instead.');
      return;
    }
    try {
      await api.post('/categories', { name: trimmed, landing_cost: form.landing_cost || 0, selling_price: form.selling_price || 0 });
      setForm(blank);
      load();
    } catch (e) { setErr(e.message); }
  };

  const startEdit = (c) => {
    setEditId(c.id);
    setEditForm({ name: c.name, landing_cost: c.landing_cost, selling_price: c.selling_price });
    setEditErr('');
  };
  const cancelEdit = () => { setEditId(null); setEditForm(blank); setEditErr(''); };
  const saveEdit = async () => {
    const trimmed = editForm.name.trim();
    if (!trimmed) return;
    try {
      await api.put('/categories/' + editId, { name: trimmed, landing_cost: editForm.landing_cost || 0, selling_price: editForm.selling_price || 0 });
      cancelEdit();
      load();
    } catch (e) { setEditErr(e.message); }
  };
  const del = async (id) => {
    if (!window.confirm('Delete this category? Products in it will become uncategorized.')) return;
    await api.del('/categories/' + id);
    load();
  };

  const handleImport = async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    try {
      const data = await f.arrayBuffer();
      const wb = XLSX.read(data, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

      // Pick the first non-empty value among accepted column-header spellings.
      const pick = (r, keys) => {
        for (const k of keys) {
          if (r[k] !== undefined && String(r[k]).trim() !== '') return r[k];
        }
        return undefined;
      };

      const mapped = rows.map(r => ({
        name: pick(r, ['Category Name', 'Category name', 'Category', 'category', 'name', 'Name']),
        landing_cost: pick(r, ['Landing Price', 'landing price', 'Landing Cost', 'landing_cost', 'landing cost']),
        selling_price: pick(r, ['Selling Price', 'selling price', 'selling_price']),
      }));

      const existingByName = {};
      cats.forEach(c => { existingByName[c.name.toLowerCase()] = c; });

      let created = 0, updated = 0, skipped = 0;
      // Rows whose Category Name matches an existing category update that
      // category's defaults instead of creating a duplicate.
      for (const row of mapped) {
        if (!row.name) { skipped++; continue; }
        try {
          const trimmed = String(row.name).trim();
          const existing = existingByName[trimmed.toLowerCase()];
          if (existing) {
            await api.put('/categories/' + existing.id, {
              name: existing.name,
              landing_cost: row.landing_cost !== undefined ? Number(row.landing_cost) : existing.landing_cost,
              selling_price: row.selling_price !== undefined ? Number(row.selling_price) : existing.selling_price,
            });
            updated++;
          } else {
            await api.post('/categories', {
              name: trimmed,
              landing_cost: Number(row.landing_cost) || 0,
              selling_price: Number(row.selling_price) || 0,
            });
            created++;
          }
        } catch (err) { console.error('Import row error', err); skipped++; }
      }
      load();
      alert(`Import finished: ${created} added, ${updated} updated${skipped ? `, ${skipped} skipped` : ''}.`);
    } catch (err) { alert('Failed to parse file: ' + err.message); }
    e.target.value = null;
  };

  return (
    <>
      <div className="topbar"><h2>Categories</h2>
        <div style={{ display: 'flex', gap: 10 }}>
          <input className="search" placeholder="Search categories…" value={q} onChange={e => setQ(e.target.value)} />
          <button className="btn ghost" onClick={() => fileRef.current && fileRef.current.click()}>Import Excel</button>
          <input ref={fileRef} type="file" accept=".xls,.xlsx,.csv" style={{ display: 'none' }} onChange={handleImport} />
        </div>
      </div>
      <div className="hint" style={{ marginTop: -14, marginBottom: 14 }}>
        Excel columns: <strong>Category Name</strong> (required — matching an existing name updates it instead of adding a duplicate), <strong>Landing Price</strong>, <strong>Selling Price</strong>.
      </div>

      <div className="panel">
        <h3>Add Category</h3>
        <div style={{ padding: 22 }}>
          {err && <div style={{ color: '#c62828', marginBottom: 12 }}>{err}</div>}
          <div className="row3">
            <div className="field"><label>Name</label>
              <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="field"><label>Landing Cost (default)</label>
              <input type="number" value={form.landing_cost} onChange={e => setForm({ ...form, landing_cost: e.target.value })} />
            </div>
            <div className="field"><label>Selling Price (default)</label>
              <input type="number" value={form.selling_price} onChange={e => setForm({ ...form, selling_price: e.target.value })} />
            </div>
          </div>
          <div className="hint" style={{ marginBottom: 14 }}>
            These are defaults only — they auto-fill when this category is picked while adding a product, and stay editable per product.
          </div>
          <button className="btn" onClick={add}>+ Add Category</button>
        </div>
      </div>

      <div className="panel">
        {editErr && <div style={{ color: '#c62828', padding: '14px 22px 0' }}>{editErr}</div>}
        <table>
          <thead><tr>
            <th>Category</th><th className="right">Landing Cost (default)</th><th className="right">Selling Price (default)</th><th></th>
          </tr></thead>
          <tbody>
            {filtered.map(c => (
              <tr key={c.id}>
                {editId === c.id ? (
                  <>
                    <td><input value={editForm.name} onChange={e => setEditForm({ ...editForm, name: e.target.value })} /></td>
                    <td className="right"><input type="number" style={{ textAlign: 'right' }} value={editForm.landing_cost} onChange={e => setEditForm({ ...editForm, landing_cost: e.target.value })} /></td>
                    <td className="right"><input type="number" style={{ textAlign: 'right' }} value={editForm.selling_price} onChange={e => setEditForm({ ...editForm, selling_price: e.target.value })} /></td>
                    <td className="right">
                      <button className="btn ghost sm" onClick={saveEdit}>Save</button>
                      <button className="btn ghost sm" onClick={cancelEdit} style={{ marginLeft: 6 }}>Cancel</button>
                    </td>
                  </>
                ) : (
                  <>
                    <td><span className="badge cat">{c.name}</span></td>
                    <td className="right">{money(c.landing_cost)}</td>
                    <td className="right">{money(c.selling_price)}</td>
                    <td className="right">
                      <button className="btn ghost sm" onClick={() => startEdit(c)}>Edit</button>
                      <button className="btn danger sm" onClick={() => del(c.id)} style={{ marginLeft: 6 }}>Delete</button>
                    </td>
                  </>
                )}
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan="4" className="empty">No categories found.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
