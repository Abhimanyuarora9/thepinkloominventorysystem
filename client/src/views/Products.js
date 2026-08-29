import React, { useEffect, useState, useCallback, useRef } from 'react';
import { api } from '../api';
import * as XLSX from 'xlsx';

const blank = { sku: '', name: '', category_id: '', description: '', unit: 'pc', image: '', landing_cost: '', selling_price: '', stock_qty: '', reorder_level: 5 };

// Resizes/compresses an uploaded photo client-side into a small thumbnail
// data: URI so it stays cheap to store and to send back on every product list load.
function resizeImageFile(file, maxSize = 160, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not read image'));
      img.onload = () => {
        let { width, height } = img;
        if (width > height) { if (width > maxSize) { height = Math.round(height * maxSize / width); width = maxSize; } }
        else { if (height > maxSize) { width = Math.round(width * maxSize / height); height = maxSize; } }
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function Thumb({ src, size = 44 }) {
  return src
    ? <img src={src} alt="" style={{ width: size, height: size, borderRadius: 8, objectFit: 'cover', border: '1px solid var(--line)' }} />
    : <div style={{ width: size, height: size, borderRadius: 8, background: 'var(--cream-2)', border: '1px dashed var(--line)' }} />;
}

// Columns match the Import Excel format so an exported file can be edited and
// re-imported directly (Product ID is the match key that updates instead of duplicating).
function exportInventory(products) {
  const rows = products.map(p => ({
    'Product ID': p.sku,
    'Product Name': p.name,
    Category: p.category || '',
    Description: p.description || '',
    Unit: p.unit,
    Quantity: p.stock_qty,
    'Landing Price': p.landing_cost,
    'Selling Price': p.selling_price,
    'Margin %': p.selling_price > 0 ? Math.round((p.selling_price - p.landing_cost) / p.selling_price * 100) : 0,
    'Reorder Level': p.reorder_level,
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Inventory');
  XLSX.writeFile(wb, `PinkLoom-Inventory-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export default function Products({ money }) {
  const [products, setProducts] = useState([]);
  const [cats, setCats] = useState([]);
  const [q, setQ] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [modal, setModal] = useState(null); // 'new' | product
  const [sort, setSort] = useState({ key: 'name', dir: 'asc' });
  const fileRef = useRef();

  const load = useCallback(() => {
    api.get('/products').then(setProducts);
    api.get('/categories').then(setCats);
  }, []);
  useEffect(() => { load(); }, [load]);

  const filtered = products.filter(p => {
    const matchesQ = p.name.toLowerCase().includes(q.toLowerCase()) || p.sku.toLowerCase().includes(q.toLowerCase());
    const matchesCat = !catFilter || (catFilter === '__none__' ? !p.category_id : p.category_id === catFilter);
    return matchesQ && matchesCat;
  });

  const margin = (p) => p.selling_price > 0 ? ((p.selling_price - p.landing_cost) / p.selling_price * 100).toFixed(0) : 0;

  const toggleSort = (key) => {
    setSort(s => s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' });
  };
  const sortValue = (p, key) => {
    if (key === 'margin') return Number(margin(p));
    if (key === 'category') return (p.category || '').toLowerCase();
    if (key === 'name' || key === 'sku') return (p[key] || '').toLowerCase();
    return p[key];
  };
  const sorted = [...filtered].sort((a, b) => {
    const av = sortValue(a, sort.key), bv = sortValue(b, sort.key);
    if (av < bv) return sort.dir === 'asc' ? -1 : 1;
    if (av > bv) return sort.dir === 'asc' ? 1 : -1;
    return 0;
  });
  const arrow = (key) => sort.key === key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : '';

  return (
    <>
      <div className="topbar"><h2>Inventory</h2>
        <div style={{ display: 'flex', gap: 10 }}>
          <input className="search" placeholder="Search products…" value={q} onChange={e => setQ(e.target.value)} />
          <select value={catFilter} onChange={e => setCatFilter(e.target.value)}>
            <option value="">All categories</option>
            <option value="__none__">Uncategorized</option>
            {cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button className="btn" onClick={() => setModal('new')}>+ Add Product</button>
          <button className="btn ghost" onClick={() => exportInventory(sorted)}>Export Excel</button>
          <button className="btn ghost" onClick={() => fileRef.current && fileRef.current.click()}>Import Excel</button>
          <input ref={fileRef} type="file" accept=".xls,.xlsx,.csv" style={{ display: 'none' }} onChange={async (e) => {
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

              // Map rows to product fields. Accept flexible column names.
              const mapped = rows.map(r => ({
                sku: pick(r, ['Product ID', 'ProductID', 'productID', 'productId', 'SKU', 'sku']),
                name: pick(r, ['Product Name', 'Product name', 'name', 'Name']),
                description: pick(r, ['Description', 'description']),
                stock_qty: pick(r, ['Quantity', 'quantity', 'Qty', 'qty']),
                landing_cost: pick(r, ['Landing Price', 'landing price', 'Landing Cost', 'landing_cost', 'landing cost']),
                selling_price: pick(r, ['Selling Price', 'selling price', 'selling_price']),
                category: pick(r, ['Category', 'category']),
              }));

              const existingBySku = {};
              products.forEach(p => { existingBySku[p.sku] = p; });
              const localCats = [...cats];
              const findOrCreateCategory = async (name) => {
                const trimmed = String(name).trim();
                const found = localCats.find(c => c.name.toLowerCase() === trimmed.toLowerCase());
                if (found) return found.id;
                const created = await api.post('/categories', { name: trimmed });
                localCats.push(created);
                return created.id;
              };

              let created = 0, updated = 0, skipped = 0;
              // Send items one by one. Rows with a Product ID matching an existing
              // product update that product instead of creating a duplicate.
              for (const p of mapped) {
                if (!p.sku && !p.name) { skipped++; continue; }
                try {
                  const category_id = p.category !== undefined ? await findOrCreateCategory(p.category) : undefined;
                  const existing = p.sku ? existingBySku[p.sku] : null;

                  if (existing) {
                    await api.put('/products/' + existing.id, {
                      name: p.name !== undefined ? p.name : existing.name,
                      category_id: category_id !== undefined ? category_id : (existing.category_id || ''),
                      description: p.description !== undefined ? p.description : existing.description,
                      unit: existing.unit,
                      landing_cost: p.landing_cost !== undefined ? Number(p.landing_cost) : existing.landing_cost,
                      selling_price: p.selling_price !== undefined ? Number(p.selling_price) : existing.selling_price,
                      reorder_level: existing.reorder_level,
                    });
                    if (p.stock_qty !== undefined) {
                      const delta = Number(p.stock_qty) - existing.stock_qty;
                      if (delta !== 0) await api.post('/products/' + existing.id + '/adjust', { change_qty: delta, note: 'Excel import' });
                    }
                    updated++;
                  } else {
                    if (!p.sku) { skipped++; continue; }
                    await api.post('/products', {
                      sku: p.sku,
                      name: p.name || p.sku,
                      category_id: category_id || '',
                      description: p.description || '',
                      unit: 'pc',
                      landing_cost: Number(p.landing_cost) || 0,
                      selling_price: Number(p.selling_price) || 0,
                      stock_qty: Number(p.stock_qty) || 0,
                      reorder_level: 5,
                    });
                    created++;
                  }
                } catch (err) { console.error('Import row error', err); skipped++; }
              }
              load();
              alert(`Import finished: ${created} added, ${updated} updated${skipped ? `, ${skipped} skipped` : ''}.`);
            } catch (err) { alert('Failed to parse file: ' + err.message); }
            e.target.value = null;
          }} />
        </div>
      </div>
      <div className="hint" style={{ marginTop: -6, marginBottom: 14 }}>
        Excel columns: <strong>Product ID</strong> (SKU — required; matching an existing Product ID updates that product instead of adding a new one), <strong>Product Name</strong>, <strong>Quantity</strong>, <strong>Landing Price</strong>, <strong>Selling Price</strong>, <strong>Category</strong>, <strong>Description</strong> (optional).
      </div>

      <div className="panel">
        <table>
          <thead><tr>
            <th></th>
            <th className="sortable" onClick={() => toggleSort('name')}>Product{arrow('name')}</th>
            <th className="sortable" onClick={() => toggleSort('sku')}>SKU{arrow('sku')}</th>
            <th className="sortable" onClick={() => toggleSort('category')}>Category{arrow('category')}</th>
            <th className="right sortable" onClick={() => toggleSort('landing_cost')}>Landing Cost{arrow('landing_cost')}</th>
            <th className="right sortable" onClick={() => toggleSort('selling_price')}>Selling Price{arrow('selling_price')}</th>
            <th className="right sortable" onClick={() => toggleSort('margin')}>Margin{arrow('margin')}</th>
            <th className="right sortable" onClick={() => toggleSort('stock_qty')}>Stock{arrow('stock_qty')}</th>
            <th></th>
          </tr></thead>
          <tbody>
            {sorted.map(p => (
              <tr key={p.id}>
                <td><Thumb src={p.image} /></td>
                <td>
                  <strong>{p.name}</strong>
                  {p.description && <span className="info-icon" title={p.description}>ⓘ</span>}
                </td>
                <td>{p.sku}</td>
                <td>{p.category && <span className="badge cat">{p.category}</span>}</td>
                <td className="right">{money(p.landing_cost)}</td>
                <td className="right">{money(p.selling_price)}</td>
                <td className="right">{margin(p)}%</td>
                <td className="right"><span className={'badge ' + (p.stock_qty <= p.reorder_level ? 'low' : 'ok')}>{p.stock_qty} {p.unit}</span></td>
                <td className="right"><button className="btn ghost sm" onClick={() => setModal(p)}>Edit</button></td>
              </tr>
            ))}
            {sorted.length === 0 && <tr><td colSpan="9" className="empty">No products found.</td></tr>}
          </tbody>
        </table>
      </div>

      {modal && <ProductModal cats={cats} product={modal === 'new' ? null : modal}
        onClose={() => setModal(null)} onSaved={() => { setModal(null); load(); }} />}
    </>
  );
}

function ProductModal({ product, cats, onClose, onSaved }) {
  const [f, setF] = useState(product ? { ...product, category_id: product.category_id || '' } : blank);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const onImageChange = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFile(file);
      setF(prev => ({ ...prev, image: dataUrl }));
    } catch (err) { setErr(err.message); }
    e.target.value = null;
  };

  // Selecting a category fills its default landing cost / selling price, and
  // the fields stay editable afterward. When adding a new product this always
  // applies the new category's defaults; when editing an existing product it
  // only fills fields that are still blank, so it won't clobber a set price.
  const onCategoryChange = (e) => {
    const category_id = e.target.value;
    const cat = cats.find(c => c.id === category_id);
    setF(prev => {
      const shouldFill = (key) => cat && (!product || prev[key] === '' || prev[key] == null);
      return {
        ...prev,
        category_id,
        landing_cost: shouldFill('landing_cost') ? cat.landing_cost : prev.landing_cost,
        selling_price: shouldFill('selling_price') ? cat.selling_price : prev.selling_price,
      };
    });
  };

  const save = async () => {
    try {
      if (product) {
        await api.put('/products/' + product.id, f);
        const delta = Number(f.stock_qty) - product.stock_qty;
        if (delta !== 0) await api.post('/products/' + product.id + '/adjust', { change_qty: delta, note: 'Manual edit' });
      } else {
        await api.post('/products', f);
      }
      onSaved();
    } catch (e) { setErr(e.message); }
  };
  const del = async () => { if (window.confirm('Delete this product?')) { await api.del('/products/' + product.id); onSaved(); } };

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3>{product ? 'Edit Product' : 'New Product'}</h3>
        {err && <div style={{ color: '#c62828', marginBottom: 10 }}>{err}</div>}
        <div className="field"><label>Photo</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Thumb src={f.image} size={64} />
            <div>
              <input type="file" accept="image/*" onChange={onImageChange} />
              {f.image && <div><button type="button" className="btn ghost sm" style={{ marginTop: 6 }} onClick={() => setF({ ...f, image: '' })}>Remove photo</button></div>}
            </div>
          </div>
        </div>
        <div className="row2">
          <div className="field"><label>SKU</label><input value={f.sku} onChange={set('sku')} disabled={!!product} /></div>
          <div className="field"><label>Unit</label>
            <select value={f.unit} onChange={set('unit')}><option>pc</option><option>set</option><option>m</option></select>
          </div>
        </div>
        <div className="field"><label>Name</label><input value={f.name} onChange={set('name')} /></div>
        <div className="field"><label>Description</label><textarea rows="2" value={f.description} onChange={set('description')} /></div>
        <div className="field"><label>Category</label>
          <select value={f.category_id} onChange={onCategoryChange}>
            <option value="">— none —</option>
            {cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="row3">
          <div className="field"><label>Landing Cost</label><input type="number" value={f.landing_cost} onChange={set('landing_cost')} />
            <div className="hint">per unit, all-in</div></div>
          <div className="field"><label>Selling Price</label><input type="number" value={f.selling_price} onChange={set('selling_price')} /></div>
          <div className="field"><label>Reorder Level</label><input type="number" value={f.reorder_level} onChange={set('reorder_level')} /></div>
        </div>
        <div className="field"><label>{product ? 'Quantity' : 'Opening Stock'}</label><input type="number" value={f.stock_qty} onChange={set('stock_qty')} />
          <div className="hint">{product ? 'Changing this records a stock adjustment. Use Purchases to add stock with freight/duty.' : 'Use Purchases later to add stock with freight/duty.'}</div></div>
        <div className="modal-actions">
          {product && <button className="btn danger" onClick={del}>Delete</button>}
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn" onClick={save}>Save</button>
        </div>
      </div>
    </div>
  );
}
