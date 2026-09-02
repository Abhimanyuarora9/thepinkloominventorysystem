import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api';

export default function Expenses({ money }) {
  const [saved, setSaved] = useState([]);
  const [draft, setDraft] = useState([]); // rows staged locally, not yet saved
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => { api.get('/expenses').then(setSaved).catch(() => {}); }, []);
  useEffect(() => { load(); }, [load]);

  const addRow = () => {
    setErr('');
    const amt = Number(amount);
    if (!desc.trim()) return setErr('Enter a description');
    if (!amt || amt <= 0) return setErr('Enter an amount greater than 0');
    setDraft([...draft, { description: desc.trim(), amount: amt }]);
    setDesc('');
    setAmount('');
  };
  const removeRow = (i) => setDraft(draft.filter((_, idx) => idx !== i));

  const draftTotal = draft.reduce((s, r) => s + r.amount, 0);
  const savedTotal = saved.reduce((s, r) => s + r.amount, 0);

  const saveAll = async () => {
    if (!draft.length) return;
    setSaving(true);
    setErr('');
    try {
      await api.post('/expenses', { items: draft });
      setDraft([]);
      load();
    } catch (e) { setErr(e.message); }
    setSaving(false);
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this expense?')) return;
    await api.del('/expenses/' + id);
    load();
  };

  return (
    <>
      <div className="topbar"><h2>Expenses</h2></div>
      {err && <div style={{ color: '#c62828', marginBottom: 12 }}>{err}</div>}

      <div className="panel" style={{ padding: 16 }}>
        <h3 style={{ padding: 0, border: 'none', marginBottom: 10 }}>Add Expenses</h3>
        <div className="hint" style={{ marginBottom: 12 }}>
          Add as many rows as you like, then save them all together. Saved expenses are deducted from Net Profit on the Dashboard.
        </div>
        <div className="row2">
          <div className="field"><label>Description</label>
            <input value={desc} onChange={e => setDesc(e.target.value)} placeholder="e.g. Shop rent — August"
              onKeyDown={e => e.key === 'Enter' && addRow()} />
          </div>
          <div className="field"><label>Amount</label>
            <input type="number" value={amount} onChange={e => setAmount(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && addRow()} />
          </div>
        </div>
        <button className="btn ghost sm" onClick={addRow}>+ Add Row</button>

        {draft.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <table>
              <thead><tr><th>Description</th><th className="right">Amount</th><th></th></tr></thead>
              <tbody>
                {draft.map((r, i) => (
                  <tr key={i}>
                    <td>{r.description}</td>
                    <td className="right">{money(r.amount)}</td>
                    <td className="right">
                      <button onClick={() => removeRow(i)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#c62828', fontSize: 16 }}>×</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="totrow big"><span>Total to save</span><span>{money(draftTotal)}</span></div>
            <button className="btn" style={{ marginTop: 10 }} disabled={saving} onClick={saveAll}>
              {saving ? 'Saving…' : `Save ${draft.length} Expense${draft.length > 1 ? 's' : ''}`}
            </button>
          </div>
        )}
      </div>

      <div className="panel">
        <h3>Saved Expenses <span style={{ fontWeight: 400, color: '#8a7d84' }}>— total {money(savedTotal)}</span></h3>
        <table>
          <thead><tr><th>Date</th><th>Description</th><th className="right">Amount</th><th></th></tr></thead>
          <tbody>
            {saved.map(x => (
              <tr key={x.id}>
                <td>{x.created_at.slice(0, 10)}</td>
                <td>{x.description}</td>
                <td className="right">{money(x.amount)}</td>
                <td className="right">
                  <button className="btn ghost sm" onClick={() => remove(x.id)}>Delete</button>
                </td>
              </tr>
            ))}
            {saved.length === 0 && <tr><td colSpan="4" className="empty">No expenses recorded yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
