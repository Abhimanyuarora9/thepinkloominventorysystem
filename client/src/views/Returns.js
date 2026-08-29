import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../api';

export default function Returns({ money }) {
  const [invoices, setInvoices] = useState([]);
  const [returns, setReturns] = useState([]);
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState(null); // full invoice detail with items
  const [qtys, setQtys] = useState({}); // invoice_item_id -> qty string
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.get('/invoices').then(setInvoices);
    api.get('/returns').then(setReturns);
  }, []);
  useEffect(() => { load(); }, [load]);

  const filtered = q
    ? invoices.filter(i =>
      i.invoice_no.toLowerCase().includes(q.toLowerCase()) ||
      (i.customer_name || '').toLowerCase().includes(q.toLowerCase()))
    : invoices.slice(0, 8);

  const selectInvoice = async (i) => {
    setErr('');
    const full = await api.get('/invoices/' + i.id);
    setSelected(full);
    setQtys({});
    setReason('');
  };

  const setQty = (itemId, max, val) => {
    let n = Number(val);
    if (Number.isNaN(n) || n < 0) n = 0;
    if (n > max) n = max;
    setQtys({ ...qtys, [itemId]: n === 0 ? '' : String(n) });
  };

  const returnableQty = (it) => it.qty - (it.returned_qty || 0);
  const hasAnyQty = Object.values(qtys).some(v => Number(v) > 0);

  const confirmReturn = async () => {
    setErr('');
    const items = Object.entries(qtys)
      .filter(([, v]) => Number(v) > 0)
      .map(([invoice_item_id, v]) => ({ invoice_item_id, qty: Number(v) }));
    if (!items.length) return;
    setBusy(true);
    try {
      const r = await api.post('/returns', { invoice_id: selected.id, reason, items });
      alert(`Return recorded — refunded ${money(r.refund_amount)}. Stock has been restored.`);
      setSelected(null);
      setQtys({});
      setReason('');
      load();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  return (
    <>
      <div className="topbar"><h2>Returns</h2></div>

      <div className="panel">
        <h3>Select Invoice</h3>
        <div style={{ padding: 18 }}>
          <input className="search" style={{ width: '100%', marginBottom: 12 }}
            placeholder="Search by invoice # or customer name…" value={q} onChange={e => setQ(e.target.value)} />
          <div style={{ maxHeight: 220, overflow: 'auto' }}>
            {filtered.map(i => (
              <div key={i.id} className="pill" onClick={() => selectInvoice(i)}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong>{i.invoice_no}</strong><span>{money(i.total)}</span>
                </div>
                <div style={{ fontSize: 12, color: '#8a7d84' }}>
                  {i.customer_name} · {i.created_at.slice(0, 10)} · <span style={{ textTransform: 'capitalize' }}>{i.status}</span>
                </div>
              </div>
            ))}
            {filtered.length === 0 && <div className="empty">No invoices found.</div>}
          </div>
        </div>
      </div>

      {selected && (
        <div className="panel">
          <h3>Return Items — {selected.invoice_no}</h3>
          <div style={{ padding: 18 }}>
            {err && <div style={{ color: '#c62828', marginBottom: 12 }}>{err}</div>}
            <table>
              <thead><tr>
                <th>Product</th><th className="right">Sold</th><th className="right">Already Returned</th>
                <th className="right">Returnable</th><th className="right">Return Qty</th>
              </tr></thead>
              <tbody>
                {selected.items.map(it => {
                  const max = returnableQty(it);
                  return (
                    <tr key={it.id}>
                      <td>{it.product_name}</td>
                      <td className="right">{it.qty}</td>
                      <td className="right">{it.returned_qty || 0}</td>
                      <td className="right">{max}</td>
                      <td className="right">
                        <input type="number" min="0" max={max} disabled={max === 0}
                          value={qtys[it.id] || ''} onChange={e => setQty(it.id, max, e.target.value)}
                          style={{ width: 70, textAlign: 'right' }} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="field" style={{ marginTop: 16 }}>
              <label>Reason (optional)</label>
              <input value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. wrong size, damaged, customer changed mind" />
            </div>
            <div className="modal-actions" style={{ marginTop: 4 }}>
              <button className="btn ghost" onClick={() => { setSelected(null); setQtys({}); }}>Cancel</button>
              <button className="btn" disabled={!hasAnyQty || busy} onClick={confirmReturn}>Confirm Return</button>
            </div>
          </div>
        </div>
      )}

      <div className="panel">
        <h3>Return History</h3>
        <table>
          <thead><tr>
            <th>Date</th><th>Invoice #</th><th>Customer</th><th>Items</th>
            <th className="right">Refund</th><th>Reason</th>
          </tr></thead>
          <tbody>
            {returns.map(r => (
              <tr key={r.id}>
                <td>{r.created_at.slice(0, 16).replace('T', ' ')}</td>
                <td><strong>{r.invoice_no}</strong></td>
                <td>{r.customer_name}</td>
                <td>{r.items.map(it => `${it.product_name} ×${it.qty}`).join(', ')}</td>
                <td className="right">{money(r.refund_amount)}</td>
                <td>{r.reason}</td>
              </tr>
            ))}
            {returns.length === 0 && <tr><td colSpan="6" className="empty">No returns recorded yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
