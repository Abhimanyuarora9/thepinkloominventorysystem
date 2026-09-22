import React, { useEffect, useState } from 'react';
import { api } from '../api';

export default function Invoices({ money, user }) {
  const [invoices, setInvoices] = useState([]);
  const [sel, setSel] = useState(null);
  const [editSel, setEditSel] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const load = () => api.get('/invoices').then(setInvoices);
  useEffect(() => { load(); }, []);
  const open = (id) => api.get('/invoices/' + id).then(setSel);
  const markPaid = async (id, e) => {
    e.stopPropagation();
    await api.put('/invoices/' + id + '/status', { status: 'paid' });
    load();
  };

  const deleteInvoice = async (inv, e) => {
    e.stopPropagation();
    if (!window.confirm(
      `Delete invoice ${inv.invoice_no}? This restocks its items back into inventory and reverses it out of the ` +
      `dashboard totals. This cannot be undone, though a record is kept in the Deleted Bills audit log.`
    )) return;
    setDeleting(inv.id);
    try {
      await api.del('/invoices/' + inv.id);
      load();
    } catch (e2) { alert(e2.message); }
    setDeleting(null);
  };

  return (
    <>
      <div className="topbar"><h2>Sales History</h2></div>
      <div className="panel">
        <table>
          <thead><tr>
            <th>Invoice #</th><th>Date</th><th>Customer</th><th>Status</th>
            <th className="right">Total</th><th className="right">Profit</th><th></th>
          </tr></thead>
          <tbody>
            {invoices.map(i => (
              <tr key={i.id}>
                <td><strong>{i.invoice_no}</strong></td>
                <td>{i.created_at.slice(0, 16).replace('T', ' ')}</td>
                <td>{i.customer_name}</td>
                <td><span className={'badge ' + (i.status === 'paid' ? 'ok' : 'pending')} style={{ textTransform: 'capitalize' }}>{i.status}</span></td>
                <td className="right">{money(i.total)}</td>
                <td className="right"><span className={i.profit >= 0 ? 'profit-pos' : 'profit-neg'}>{money(i.profit)}</span></td>
                <td className="right">
                  {i.status !== 'paid' && <button className="btn ghost sm" onClick={(e) => markPaid(i.id, e)} style={{ marginRight: 6 }}>Mark Paid</button>}
                  <button className="btn ghost sm" onClick={() => setEditSel(i)} style={{ marginRight: 6 }}>Edit</button>
                  <button className="btn ghost sm" onClick={() => open(i.id)} style={{ marginRight: 6 }}>View</button>
                  {user && user.role === 'admin' && (
                    <button className="btn ghost sm" style={{ color: '#c62828' }} disabled={deleting === i.id} onClick={(e) => deleteInvoice(i, e)}>
                      {deleting === i.id ? 'Deleting…' : 'Delete'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {invoices.length === 0 && <tr><td colSpan="7" className="empty">No sales yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {sel && <InvoiceModal inv={sel} money={money} onClose={() => setSel(null)} />}
      {editSel && <EditInvoiceModal inv={editSel} onClose={() => setEditSel(null)} onSaved={() => { setEditSel(null); load(); }} />}
    </>
  );
}

function EditInvoiceModal({ inv, onClose, onSaved }) {
  const [f, setF] = useState({
    customer_name: inv.customer_name || '',
    customer_phone: inv.customer_phone || '',
    customer_email: inv.customer_email || '',
    status: inv.status || 'paid',
    notes: inv.notes || '',
  });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const save = async () => {
    try {
      await api.put('/invoices/' + inv.id, f);
      onSaved();
    } catch (e) { setErr(e.message); }
  };

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3>Edit Invoice {inv.invoice_no}</h3>
        {err && <div style={{ color: '#c62828', marginBottom: 10 }}>{err}</div>}
        <div className="field"><label>Customer Name</label><input value={f.customer_name} onChange={set('customer_name')} /></div>
        <div className="row2">
          <div className="field"><label>Phone</label><input value={f.customer_phone} onChange={set('customer_phone')} /></div>
          <div className="field"><label>Email</label><input type="email" value={f.customer_email} onChange={set('customer_email')} /></div>
        </div>
        <div className="field"><label>Payment Status</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className={f.status === 'paid' ? 'btn sm' : 'btn ghost sm'} style={{ flex: 1 }} onClick={() => setF({ ...f, status: 'paid' })}>Paid</button>
            <button type="button" className={f.status === 'pending' ? 'btn sm' : 'btn ghost sm'} style={{ flex: 1 }} onClick={() => setF({ ...f, status: 'pending' })}>Pending</button>
          </div>
        </div>
        <div className="field"><label>Comments</label><textarea rows={2} value={f.notes} onChange={set('notes')} placeholder="Optional note about this sale…" /></div>
        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn" onClick={save}>Save</button>
        </div>
      </div>
    </div>
  );
}

function InvoiceModal({ inv, money, onClose }) {
  const print = () => window.print();
  const [to, setTo] = useState(inv.customer_email || '');
  const [sending, setSending] = useState(false);
  const [emailMsg, setEmailMsg] = useState('');

  const sendEmail = async () => {
    if (!to) return;
    setSending(true);
    setEmailMsg('');
    try {
      await api.post('/invoices/' + inv.id + '/email', { to });
      setEmailMsg('Invoice emailed to ' + to);
    } catch (e) { setEmailMsg(e.message); }
    setSending(false);
  };

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal wide invoice-sheet" onClick={e => e.stopPropagation()} id="invoice-print">
        <div className="inv-watermark"><img src="/brand/pinkloom-watermark.png" alt="" /></div>
        <div className="inv-content">
          <div className="inv-head">
            <div className="inv-brand">
              <img src="/brand/pinkloom-logo.png" alt="The Pink Loom" />
              <div className="bt">
                <h3>The Pink Loom</h3>
                <small>A and S Heritage Trading FZ LLC</small>
                <div className="contact">pinkloomhome.com · Dubai, UAE</div>
              </div>
            </div>
            <div className="inv-meta">
              <span className="tag">INVOICE</span>
              <div className="no">{inv.invoice_no}</div>
              <div className="dt">{inv.created_at.slice(0, 16).replace('T', ' ')}</div>
            </div>
          </div>

          <div className="inv-billto">
            <div>
              <div className="lbl">Billed To</div>
              <div className="nm">{inv.customer_name}</div>
              {inv.customer_phone && <div className="sub">{inv.customer_phone}</div>}
              {inv.customer_email && <div className="sub">{inv.customer_email}</div>}
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="lbl">Status</div>
              <div className="nm" style={{ textTransform: 'capitalize' }}>{inv.status}</div>
            </div>
          </div>

          {inv.notes && <div className="inv-internal-note"><strong>Internal note:</strong> {inv.notes}</div>}

          <table className="inv-table">
            <thead><tr><th>Item</th><th className="right">Qty</th><th className="right">Unit Price</th><th className="right">Amount</th></tr></thead>
            <tbody>
              {inv.items.map(it => (
                <tr key={it.id}><td>{it.product_name}</td><td className="right">{it.qty}</td>
                  <td className="right">{money(it.unit_price)}</td><td className="right">{money(it.line_total)}</td></tr>
              ))}
            </tbody>
          </table>

          <div className="inv-summary">
            {inv.discount > 0 && <div className="totrow"><span>Discount</span><span>− {money(inv.discount)}</span></div>}
            <div className="totrow"><span>Base Price</span><span>{money(inv.subtotal)}</span></div>
            <div className="totrow"><span>VAT ({inv.tax_rate}%) incl.</span><span>{money(inv.tax_amount)}</span></div>
            <div className="totrow big"><span>Total</span><span>{money(inv.total)}</span></div>
          </div>

          <div className="inv-extra">
            <div className="col">
              <div className="lbl">Terms & Conditions</div>
              <ol className="inv-terms">
                <li>Goods once sold may only be returned or exchanged as per our Returns policy, within 7 days and in original condition.</li>
                <li>For invoices marked Pending, full payment is due at the time of delivery unless otherwise agreed in writing.</li>
              </ol>
            </div>
            <div className="col">
              <div className="lbl">Bank Details for Payment</div>
              <div className="inv-bank">
                <div><span>Bank Name</span>Mashreq Bank PSC</div>
                <div><span>Account Name</span>A & S Heritage Trading FZ-LLC</div>
                <div><span>Account Number</span>019102221659</div>
                <div><span>IBAN</span>AE830330000019102221659</div>
              </div>
            </div>
          </div>

          <div className="inv-divider">✦</div>
          <div className="inv-note">Thank you for choosing The Pink Loom</div>
          <div className="inv-foot">Thoughtfully crafted for beautiful homes</div>
        </div>

        <div className="inv-email-box">
          <input type="email" placeholder="Recipient email" value={to} onChange={e => setTo(e.target.value)} style={{ flex: 1 }} />
          <button className="btn ghost sm" onClick={sendEmail} disabled={!to || sending}>{sending ? 'Sending…' : 'Email Invoice'}</button>
          {emailMsg && <span style={{ fontSize: 12.5, color: emailMsg.startsWith('Invoice emailed') ? 'var(--green)' : '#c62828' }}>{emailMsg}</span>}
        </div>

        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose}>Close</button>
          <button className="btn gold" onClick={print}>Print / Save PDF</button>
        </div>
      </div>
    </div>
  );
}
