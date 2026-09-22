import React, { useEffect, useState } from 'react';
import { api } from '../api';
import Thumb from '../Thumb';

export default function Billing({ money, settings, onDone }) {
  const [products, setProducts] = useState([]);
  const [q, setQ] = useState('');
  const [cart, setCart] = useState([]);
  const [cust, setCust] = useState({ customer_name: '', customer_phone: '', customer_email: '' });
  const [discount, setDiscount] = useState(0);
  const [taxRate, setTaxRate] = useState(Number(settings.tax_rate || 5));
  const [status, setStatus] = useState('paid');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  const [offers, setOffers] = useState([]);
  const [appliedOffer, setAppliedOffer] = useState(null); // offer currently reflected in `discount`
  const [manualDiscount, setManualDiscount] = useState(false); // true once staff types the discount directly
  const [dismissedOfferId, setDismissedOfferId] = useState(null); // offer removed via the "Remove" link

  useEffect(() => { api.get('/products').then(setProducts); }, []);
  useEffect(() => { api.get('/discounts').then(setOffers).catch(() => {}); }, []);

  const add = (p) => {
    setErr('');
    const ex = cart.find(c => c.product_id === p.id);
    if (ex) {
      if (ex.qty + 1 > p.stock_qty) return setErr(`Only ${p.stock_qty} of ${p.name} in stock`);
      setCart(cart.map(c => c.product_id === p.id ? { ...c, qty: c.qty + 1 } : c));
    } else {
      if (p.stock_qty < 1) return setErr(`${p.name} is out of stock`);
      setCart([...cart, { product_id: p.id, name: p.name, image: p.image, qty: 1, unit_price: p.selling_price, unit_cost: p.landing_cost, stock: p.stock_qty, unit: p.unit }]);
    }
  };
  const changeQty = (id, delta) => setCart(cart.map(c => {
    if (c.product_id !== id) return c;
    const nq = Math.max(1, Math.min(c.stock, c.qty + delta));
    return { ...c, qty: nq };
  }));
  const setPrice = (id, val) => setCart(cart.map(c => c.product_id === id ? { ...c, unit_price: Number(val) } : c));
  const remove = (id) => setCart(cart.filter(c => c.product_id !== id));

  // Selling prices are tax-inclusive. Gross = sum of prices; base + tax are extracted.
  const gross = cart.reduce((s, c) => s + c.unit_price * c.qty, 0);
  const cost = cart.reduce((s, c) => s + c.unit_cost * c.qty, 0);

  // Best qualifying tiered offer for the current cart total (highest threshold met, within its date window).
  const today = new Date();
  const bestOffer = offers
    .filter(o => o.active !== false)
    .filter(o => gross >= o.min_amount)
    .filter(o => (!o.start_date || new Date(o.start_date) <= today) && (!o.end_date || today <= new Date(o.end_date)))
    .sort((a, b) => b.min_amount - a.min_amount)[0] || null;
  const bestOfferId = bestOffer ? bestOffer.id : null;

  useEffect(() => {
    if (manualDiscount) return; // staff took manual control — never auto-overwrite
    if (!bestOffer) {
      setAppliedOffer((prev) => {
        if (prev) setDiscount(0);
        return null;
      });
      return;
    }
    if (dismissedOfferId === bestOffer.id) return; // staff explicitly removed this tier for this bill
    const amt = Math.round(gross * bestOffer.percent) / 100; // (gross * percent/100), rounded to cents
    setDiscount(amt);
    setAppliedOffer(bestOffer);
  }, [bestOfferId, gross, manualDiscount, dismissedOfferId]);

  const editDiscountManually = (val) => {
    setManualDiscount(true);
    setAppliedOffer(null);
    setDiscount(val);
  };
  const removeOffer = () => {
    setDismissedOfferId(appliedOffer.id);
    setAppliedOffer(null);
    setDiscount(0);
  };
  const reapplyOffer = () => setDismissedOfferId(null);

  const disc = Number(discount) || 0;
  const total = gross - disc;                       // what the customer pays
  const rate = Number(taxRate) || 0;
  const base = total / (1 + rate / 100);            // base/net price
  const tax = total - base;                         // tax contained in the price
  const profit = base - cost;                       // profit on net revenue

  const filtered = products.filter(p =>
    p.name.toLowerCase().includes(q.toLowerCase()) || p.sku.toLowerCase().includes(q.toLowerCase()));

  const checkout = async () => {
    try {
      const r = await api.post('/invoices', {
        ...cust,
        discount: disc, tax_rate: Number(taxRate), status, notes,
        discount_label: appliedOffer ? appliedOffer.label : '',
        items: cart.map(c => ({ product_id: c.product_id, qty: c.qty, unit_price: c.unit_price })),
      });
      alert('Invoice ' + r.invoice_no + ' created.');
      onDone();
    } catch (e) { setErr(e.message); }
  };

  return (
    <>
      <div className="topbar"><h2>New Bill</h2></div>
      {err && <div style={{ color: '#c62828', marginBottom: 12 }}>{err}</div>}
      <div className="bill-grid">
        <div className="panel" style={{ padding: 16 }}>
          <input className="search" style={{ width: '100%', marginBottom: 12 }} placeholder="Search product to add…" value={q} onChange={e => setQ(e.target.value)} />
          <div style={{ maxHeight: 460, overflow: 'auto' }}>
            {filtered.map(p => (
              <div key={p.id} className="pill" onClick={() => add(p)} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <Thumb src={p.image} size={40} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <strong>{p.name}</strong><span>{money(p.selling_price)}</span>
                  </div>
                  <div style={{ fontSize: 12, color: '#8a7d84' }}>{p.sku} · {p.stock_qty} {p.unit} in stock</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="panel" style={{ padding: 16 }}>
            <h3 style={{ padding: 0, border: 'none', marginBottom: 10 }}>Cart</h3>
            {cart.length === 0 && <div className="empty">Tap products to add</div>}
            {cart.map(c => (
              <div className="cart-item" key={c.product_id}>
                <Thumb src={c.image} size={36} />
                <div style={{ flex: 1 }}>
                  <div>{c.name}</div>
                  <input type="number" value={c.unit_price} onChange={e => setPrice(c.product_id, e.target.value)}
                    style={{ width: 80, padding: '3px 6px', fontSize: 12, marginTop: 3, border: '1px solid #f0dbe4', borderRadius: 6 }} />
                </div>
                <div className="qtybox">
                  <button onClick={() => changeQty(c.product_id, -1)}>−</button>
                  <span>{c.qty}</span>
                  <button onClick={() => changeQty(c.product_id, 1)}>+</button>
                </div>
                <div style={{ width: 70, textAlign: 'right' }}>{money(c.unit_price * c.qty)}</div>
                <button onClick={() => remove(c.product_id)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#c62828', fontSize: 16 }}>×</button>
              </div>
            ))}
          </div>

          <div className="panel" style={{ padding: 16 }}>
            <div className="field"><label>Customer name</label><input value={cust.customer_name} onChange={e => setCust({ ...cust, customer_name: e.target.value })} placeholder="Walk-in" /></div>
            <div className="row2">
              <div className="field"><label>Phone</label><input value={cust.customer_phone} onChange={e => setCust({ ...cust, customer_phone: e.target.value })} /></div>
              <div className="field"><label>Email</label><input type="email" value={cust.customer_email} onChange={e => setCust({ ...cust, customer_email: e.target.value })} /></div>
            </div>
            <div className="field"><label>Discount</label><input type="number" value={discount} onChange={e => editDiscountManually(e.target.value)} /></div>
            {appliedOffer && (
              <div className="hint" style={{ marginTop: -8, marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>🎟️ <strong>{appliedOffer.label}</strong> applied automatically</span>
                <button type="button" className="btn ghost sm" onClick={removeOffer}>Remove</button>
              </div>
            )}
            {!appliedOffer && bestOffer && dismissedOfferId === bestOffer.id && (
              <div className="hint" style={{ marginTop: -8, marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Offer available: <strong>{bestOffer.label}</strong></span>
                <button type="button" className="btn ghost sm" onClick={reapplyOffer}>Apply</button>
              </div>
            )}
            <div className="field"><label>Tax rate %</label><input type="number" value={taxRate} onChange={e => setTaxRate(e.target.value)} /></div>
            <div className="field"><label>Payment Status</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className={status === 'paid' ? 'btn sm' : 'btn ghost sm'} style={{ flex: 1 }} onClick={() => setStatus('paid')}>Paid</button>
                <button type="button" className={status === 'pending' ? 'btn sm' : 'btn ghost sm'} style={{ flex: 1 }} onClick={() => setStatus('pending')}>Pending</button>
              </div>
            </div>
            <div className="field"><label>Comments</label><textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Optional note about this sale…" /></div>

            <div className="totrow"><span>Items (incl. tax)</span><span>{money(gross)}</span></div>
            <div className="totrow"><span>Discount</span><span>− {money(disc)}</span></div>
            <div className="totrow" style={{ color: '#8a7d84' }}><span>Base price</span><span>{money(base)}</span></div>
            <div className="totrow" style={{ color: '#8a7d84' }}><span>Tax ({taxRate}%) incl.</span><span>{money(tax)}</span></div>
            <div className="totrow big"><span>Total</span><span>{money(total)}</span></div>
            <div className="totrow"><span>Est. profit</span><span className={profit >= 0 ? 'profit-pos' : 'profit-neg'}>{money(profit)}</span></div>

            <button className="btn" style={{ width: '100%', marginTop: 12 }} disabled={!cart.length} onClick={checkout}>Complete Sale</button>
          </div>
        </div>
      </div>
    </>
  );
}
