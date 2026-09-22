import React, { useEffect, useState } from 'react';
import { api } from '../api';

export default function DeletedInvoices({ money }) {
  const [rows, setRows] = useState([]);
  const [sel, setSel] = useState(null);

  useEffect(() => { api.get('/deleted-invoices').then(setRows).catch(() => {}); }, []);

  return (
    <>
      <div className="topbar"><h2>Deleted Bills</h2></div>
      <div className="hint" style={{ marginTop: -14, marginBottom: 14 }}>
        Audit trail of every invoice that has been deleted — who deleted it, when, and what was restocked as a result.
      </div>
      <div className="panel">
        <table>
          <thead><tr>
            <th>Invoice #</th><th>Original Date</th><th>Customer</th>
            <th className="right">Total</th><th>Deleted By</th><th>Deleted At</th><th></th>
          </tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id} onClick={() => setSel(r)} style={{ cursor: 'pointer' }}>
                <td><strong>{r.invoice_no}</strong></td>
                <td>{r.invoice_created_at ? r.invoice_created_at.slice(0, 16).replace('T', ' ') : '—'}</td>
                <td>{r.customer_name}</td>
                <td className="right">{money(r.total)}</td>
                <td>{r.deleted_by || '—'}</td>
                <td>{r.deleted_at ? r.deleted_at.slice(0, 16).replace('T', ' ') : '—'}</td>
                <td className="right"><button className="btn ghost sm" onClick={(e) => { e.stopPropagation(); setSel(r); }}>View</button></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan="7" className="empty">No bills have been deleted.</td></tr>}
          </tbody>
        </table>
      </div>
      {sel && <DetailModal row={sel} money={money} onClose={() => setSel(null)} />}
    </>
  );
}

function DetailModal({ row, money, onClose }) {
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal wide" onClick={e => e.stopPropagation()}>
        <h3>Deleted Invoice {row.invoice_no}</h3>
        <div className="row2">
          <div className="field"><label>Customer</label><div>{row.customer_name || '—'}</div></div>
          <div className="field"><label>Status at time of deletion</label><div style={{ textTransform: 'capitalize' }}>{row.status}</div></div>
        </div>
        <div className="row2">
          <div className="field"><label>Deleted by</label><div>{row.deleted_by || '—'}</div></div>
          <div className="field"><label>Deleted at</label><div>{row.deleted_at ? row.deleted_at.slice(0, 16).replace('T', ' ') : '—'}</div></div>
        </div>
        {row.notes && <div className="field"><label>Comments</label><div>{row.notes}</div></div>}
        {row.returns_reversed > 0 && (
          <div className="hint">This invoice had {row.returns_reversed} prior return(s) which were also removed when the bill was deleted.</div>
        )}

        <table>
          <thead><tr>
            <th>Item</th><th className="right">Sold Qty</th><th className="right">Already Returned</th>
            <th className="right">Restocked on Delete</th><th className="right">Amount</th>
          </tr></thead>
          <tbody>
            {row.items.map((it, i) => (
              <tr key={i}>
                <td>{it.product_name}</td>
                <td className="right">{it.qty}</td>
                <td className="right">{it.returned_qty || 0}</td>
                <td className="right">{it.restocked_qty || 0}</td>
                <td className="right">{money(it.line_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="totrow"><span>Subtotal</span><span>{money(row.subtotal)}</span></div>
        <div className="totrow"><span>Discount</span><span>− {money(row.discount)}</span></div>
        <div className="totrow"><span>Tax ({row.tax_rate}%)</span><span>{money(row.tax_amount)}</span></div>
        <div className="totrow big"><span>Total</span><span>{money(row.total)}</span></div>
        <div className="totrow"><span>Profit (reversed)</span><span className={row.profit >= 0 ? 'profit-pos' : 'profit-neg'}>{money(row.profit)}</span></div>

        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
