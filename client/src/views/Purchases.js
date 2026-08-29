import React, { useEffect, useState, useCallback, useRef } from 'react';
import { api } from '../api';
import * as XLSX from 'xlsx';

export default function Purchases({ money }) {
  const [purchases, setPurchases] = useState([]);
  const [products, setProducts] = useState([]);
  const [modal, setModal] = useState(false);
  const fileRef = useRef();

  const load = useCallback(() => {
    api.get('/purchases').then(setPurchases);
    api.get('/products').then(setProducts);
  }, []);
  useEffect(() => { load(); }, [load]);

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
        sku: pick(r, ['Product ID', 'ProductID', 'productID', 'productId', 'SKU', 'sku']),
        qty: pick(r, ['Quantity', 'quantity', 'Qty', 'qty']),
        unit_cost: pick(r, ['Unit Cost', 'unit cost', 'unit_cost', 'Unit Purchase Cost']),
        freight: pick(r, ['Freight', 'freight']),
        duty: pick(r, ['Duty', 'duty', 'Customs', 'customs']),
        other_cost: pick(r, ['Other Cost', 'other cost', 'other_cost', 'Misc', 'misc']),
        supplier: pick(r, ['Supplier', 'supplier']),
        notes: pick(r, ['Notes', 'notes']),
        selling_price: pick(r, ['Selling Price', 'selling price', 'selling_price']),
      }));

      const productsBySku = {};
      products.forEach(p => { productsBySku[p.sku] = p; });

      let created = 0, skipped = 0;
      // Purchases are append-only history, so every valid row records a new
      // purchase — there's nothing to "update" the way products/categories do.
      // Sent sequentially since each row affects the product's running
      // weighted-average landing cost, so order matters.
      for (const row of mapped) {
        if (!row.sku || !row.qty) { skipped++; continue; }
        const product = productsBySku[row.sku];
        if (!product) { skipped++; continue; }
        try {
          await api.post('/purchases', {
            product_id: product.id,
            supplier: row.supplier || '',
            qty: Number(row.qty),
            unit_cost: Number(row.unit_cost) || 0,
            freight: Number(row.freight) || 0,
            duty: Number(row.duty) || 0,
            other_cost: Number(row.other_cost) || 0,
            notes: row.notes || '',
            update_selling_price: row.selling_price !== undefined ? Number(row.selling_price) : '',
          });
          created++;
        } catch (err) { console.error('Import row error', err); skipped++; }
      }
      load();
      alert(`Import finished: ${created} purchase(s) recorded${skipped ? `, ${skipped} skipped` : ''}.`);
    } catch (err) { alert('Failed to parse file: ' + err.message); }
    e.target.value = null;
  };

  return (
    <>
      <div className="topbar"><h2>Purchases (Stock In)</h2>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn" onClick={() => setModal(true)}>+ Record Purchase</button>
          <button className="btn ghost" onClick={() => fileRef.current && fileRef.current.click()}>Import Excel</button>
          <input ref={fileRef} type="file" accept=".xls,.xlsx,.csv" style={{ display: 'none' }} onChange={handleImport} />
        </div>
      </div>
      <div className="hint" style={{ marginTop: -14, marginBottom: 14 }}>
        Excel columns: <strong>Product ID</strong> (SKU, must match an existing product), <strong>Quantity</strong> (both required), <strong>Unit Cost</strong>, <strong>Freight</strong>, <strong>Duty</strong>, <strong>Other Cost</strong>, <strong>Supplier</strong>, <strong>Notes</strong>, <strong>Selling Price</strong> (optional). Each row records a new purchase — it never overwrites a previous one.
      </div>
      <div className="panel">
        <table>
          <thead><tr>
            <th>Date</th><th>Product</th><th>Supplier</th><th className="right">Qty</th>
            <th className="right">Unit Cost</th><th className="right">Freight+Duty+Misc</th>
            <th className="right">Landed / Unit</th><th className="right">Total</th>
          </tr></thead>
          <tbody>
            {purchases.map(p => (
              <tr key={p.id}>
                <td>{p.purchased_at.slice(0, 10)}</td>
                <td>{p.product_name}<br /><span style={{ fontSize: 12, color: '#8a7d84' }}>{p.sku}</span></td>
                <td>{p.supplier || '—'}</td>
                <td className="right">{p.qty}</td>
                <td className="right">{money(p.unit_cost)}</td>
                <td className="right">{money(p.freight + p.duty + p.other_cost)}</td>
                <td className="right"><strong>{money(p.landed_unit_cost)}</strong></td>
                <td className="right">{money(p.total_cost)}</td>
              </tr>
            ))}
            {purchases.length === 0 && <tr><td colSpan="8" className="empty">No purchases recorded yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {modal && <PurchaseModal products={products} onClose={() => setModal(false)} onSaved={() => { setModal(false); load(); }} />}
    </>
  );
}

function PurchaseModal({ products, onClose, onSaved }) {
  const [f, setF] = useState({ product_id: '', supplier: '', qty: '', unit_cost: '', freight: 0, duty: 0, other_cost: 0, notes: '', update_selling_price: '' });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const q = Number(f.qty) || 0, uc = Number(f.unit_cost) || 0;
  const extra = (Number(f.freight) || 0) + (Number(f.duty) || 0) + (Number(f.other_cost) || 0);
  const total = uc * q + extra;
  const landed = q > 0 ? total / q : 0;

  const save = async () => {
    try { await api.post('/purchases', f); onSaved(); }
    catch (e) { setErr(e.message); }
  };

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3>Record Purchase</h3>
        {err && <div style={{ color: '#c62828', marginBottom: 10 }}>{err}</div>}
        <div className="field"><label>Product</label>
          <select value={f.product_id} onChange={set('product_id')}>
            <option value="">— select —</option>
            {products.map(p => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
          </select>
        </div>
        <div className="row2">
          <div className="field"><label>Supplier</label><input value={f.supplier} onChange={set('supplier')} /></div>
          <div className="field"><label>Quantity</label><input type="number" value={f.qty} onChange={set('qty')} /></div>
        </div>
        <div className="row2">
          <div className="field"><label>Unit Purchase Cost</label><input type="number" value={f.unit_cost} onChange={set('unit_cost')} /></div>
          <div className="field"><label>Freight (total)</label><input type="number" value={f.freight} onChange={set('freight')} /></div>
        </div>
        <div className="row2">
          <div className="field"><label>Duty / Customs (total)</label><input type="number" value={f.duty} onChange={set('duty')} /></div>
          <div className="field"><label>Other / Packaging (total)</label><input type="number" value={f.other_cost} onChange={set('other_cost')} /></div>
        </div>
        <div className="field"><label>Update Selling Price (optional)</label><input type="number" value={f.update_selling_price} onChange={set('update_selling_price')} /></div>

        <div className="panel" style={{ margin: '8px 0', boxShadow: 'none' }}>
          <div style={{ padding: 14 }}>
            <div className="totrow"><span>Landed cost / unit</span><strong>{landed.toFixed(2)}</strong></div>
            <div className="totrow"><span>Total spend</span><strong>{total.toFixed(2)}</strong></div>
          </div>
        </div>
        <div className="hint">Landing cost per unit = (unit cost × qty + freight + duty + misc) ÷ qty. Product landing cost is updated as a weighted average.</div>
        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn" onClick={save} disabled={!f.product_id || !q}>Save Purchase</button>
        </div>
      </div>
    </div>
  );
}
