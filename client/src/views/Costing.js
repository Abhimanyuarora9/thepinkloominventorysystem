import React, { useState } from 'react';
import * as XLSX from 'xlsx';

const DEFAULT_PACKAGING = 306;
const DEFAULT_AED_TO_INR_RATE = 26; // approximate — adjust to the day's actual rate
let nextRowId = 1;
const blankRow = () => ({ id: nextRowId++, category: '', purchasePrice: '', taxPercent: '', packaging: DEFAULT_PACKAGING, qty: '' });

const num = (v) => Number(v) || 0;
const taxAmount = (r) => num(r.purchasePrice) * num(r.taxPercent) / 100;
const totalValue = (r) => (num(r.purchasePrice) + taxAmount(r) + num(r.packaging)) * num(r.qty);
const inr = (n) => `₹${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const aed = (n) => `AED ${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function Costing() {
  const [shippingCost, setShippingCost] = useState('');
  const [rate, setRate] = useState(DEFAULT_AED_TO_INR_RATE);
  const [rows, setRows] = useState([blankRow()]);
  const [results, setResults] = useState(null);

  const updateRow = (id, key, value) => {
    setRows(rows.map(r => r.id === id ? { ...r, [key]: value } : r));
    setResults(null); // inputs changed — previous results are stale until recalculated
  };
  const addRow = () => setRows([...rows, blankRow()]);
  const removeRow = (id) => setRows(rows.filter(r => r.id !== id));

  const grandTotalValue = rows.reduce((s, r) => s + totalValue(r), 0);

  const calculate = () => {
    const shipping = num(shippingCost);
    const rateNum = num(rate);
    const computed = rows.map(r => {
      const tv = totalValue(r);
      const shippingShare = grandTotalValue > 0 ? shipping * (tv / grandTotalValue) : 0;
      const qty = num(r.qty);
      const landingPerUnitInr = qty > 0 ? (tv + shippingShare) / qty : 0;
      const landingPerUnitAed = rateNum > 0 ? landingPerUnitInr / rateNum : 0;
      const suggestedSellingAed = landingPerUnitAed * 1.7;
      return { ...r, totalValue: tv, shippingShare, landingPerUnitInr, landingPerUnitAed, suggestedSellingAed };
    });
    setResults(computed);
  };

  const resetAll = () => {
    if (!window.confirm('Clear all rows and start over?')) return;
    setRows([blankRow()]);
    setResults(null);
  };

  const exportResults = () => {
    if (!results) return;
    const wb = XLSX.utils.book_new();

    const inputs = [
      ['Landing Cost Calculator', ''],
      ['Generated', new Date().toLocaleString()],
      ['', ''],
      ['Total Shipping Cost (₹)', num(shippingCost)],
      ['AED to INR Conversion Rate', num(rate)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(inputs), 'Inputs');

    const rows2 = results.map(r => ({
      Category: r.category || '',
      'Purchase Price (₹)': num(r.purchasePrice),
      'Tax %': num(r.taxPercent),
      'Packaging (₹)': num(r.packaging),
      Qty: num(r.qty),
      'Total Value (₹)': r.totalValue,
      'Shipping Share (₹)': r.shippingShare,
      'Landing Cost / Unit (₹)': r.landingPerUnitInr,
      'Landing Cost / Unit (AED)': r.landingPerUnitAed,
      'Suggested Selling Price (AED)': r.suggestedSellingAed,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows2), 'Landing Cost');

    XLSX.writeFile(wb, `PinkLoom-Landing-Cost-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <>
      <div className="topbar"><h2>Landing Cost Calculator</h2>
        <button className="btn ghost" onClick={resetAll}>Reset</button>
      </div>
      <div className="hint" style={{ marginTop: -14, marginBottom: 14 }}>
        Plan a shipment's landed cost before it hits inventory. Purchase price, tax and packaging are in ₹ (India-side costs); results convert to AED using the rate below. Nothing here is saved to inventory — it's a standalone calculator.
      </div>

      <div className="panel">
        <div style={{ padding: 22 }}>
          <div className="row2">
            <div className="field"><label>Total Shipping Cost (₹)</label>
              <input type="number" value={shippingCost} onChange={e => { setShippingCost(e.target.value); setResults(null); }} placeholder="0.00" />
            </div>
            <div className="field"><label>AED to INR Conversion Rate</label>
              <input type="number" value={rate} onChange={e => { setRate(e.target.value); setResults(null); }} placeholder="e.g. 22.50" />
              <div className="hint">1 AED = this many ₹</div>
            </div>
          </div>
        </div>
      </div>

      <div className="panel">
        <h3>Products in Shipment</h3>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr>
              <th>Category</th>
              <th className="right">Purchase Price (₹)</th>
              <th className="right">Tax %</th>
              <th className="right">Packaging (₹)</th>
              <th className="right">Qty</th>
              <th className="right">Total Value (₹)</th>
              <th></th>
            </tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id}>
                  <td><input className="cell-input" type="text" value={r.category} onChange={e => updateRow(r.id, 'category', e.target.value)} placeholder="e.g. Bedsheets" /></td>
                  <td className="right"><input className="cell-input" type="number" value={r.purchasePrice} onChange={e => updateRow(r.id, 'purchasePrice', e.target.value)} style={{ textAlign: 'right' }} /></td>
                  <td className="right"><input className="cell-input" type="number" value={r.taxPercent} onChange={e => updateRow(r.id, 'taxPercent', e.target.value)} style={{ textAlign: 'right' }} /></td>
                  <td className="right"><input className="cell-input" type="number" value={r.packaging} onChange={e => updateRow(r.id, 'packaging', e.target.value)} style={{ textAlign: 'right' }} /></td>
                  <td className="right"><input className="cell-input" type="number" value={r.qty} onChange={e => updateRow(r.id, 'qty', e.target.value)} style={{ textAlign: 'right' }} /></td>
                  <td className="right"><strong>{inr(totalValue(r))}</strong></td>
                  <td className="right"><button className="btn danger sm" onClick={() => removeRow(r.id)} disabled={rows.length === 1}>×</button></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan="5" style={{ textAlign: 'right', fontWeight: 600 }}>Grand Total</td>
                <td className="right"><strong>{inr(grandTotalValue)}</strong></td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div style={{ padding: '16px 22px' }}>
          <button className="btn ghost" onClick={addRow}>+ Add Product</button>
        </div>
      </div>

      <div className="modal-actions" style={{ justifyContent: 'flex-start', marginBottom: 24 }}>
        <button className="btn" onClick={calculate} disabled={!rows.some(r => num(r.qty) > 0)}>Calculate Landing Cost</button>
      </div>

      {results && (
        <div className="panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 22px', borderBottom: '1px solid var(--line)' }}>
            <h3 style={{ padding: 0, border: 'none' }}>Landing Cost Results</h3>
            <button className="btn ghost sm" onClick={exportResults}>Export Excel</button>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead><tr>
                <th>Category</th>
                <th className="right">Total Value (₹)</th>
                <th className="right">Shipping Share (₹)</th>
                <th className="right">Landing Cost / Unit (₹)</th>
                <th className="right">Landing Cost / Unit (AED)</th>
                <th className="right">Suggested Selling Price (AED)</th>
              </tr></thead>
              <tbody>
                {results.map(r => (
                  <tr key={r.id}>
                    <td>{r.category || '—'}</td>
                    <td className="right">{inr(r.totalValue)}</td>
                    <td className="right">{inr(r.shippingShare)}</td>
                    <td className="right">{inr(r.landingPerUnitInr)}</td>
                    <td className="right"><strong>{aed(r.landingPerUnitAed)}</strong></td>
                    <td className="right"><span className="profit-pos">{aed(r.suggestedSellingAed)}</span></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td style={{ textAlign: 'right', fontWeight: 600 }}>Total</td>
                  <td className="right"><strong>{inr(results.reduce((s, r) => s + r.totalValue, 0))}</strong></td>
                  <td className="right"><strong>{inr(results.reduce((s, r) => s + r.shippingShare, 0))}</strong></td>
                  <td colSpan="3"></td>
                </tr>
              </tfoot>
            </table>
          </div>
          {!(num(rate) > 0) && (
            <div className="hint" style={{ padding: '0 22px 16px', color: '#c62828' }}>
              Set the AED to INR conversion rate above to see AED figures — they're showing as AED 0.00 without it.
            </div>
          )}
        </div>
      )}
    </>
  );
}
