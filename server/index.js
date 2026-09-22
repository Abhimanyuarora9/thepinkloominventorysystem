const express = require('express');
const cors = require('cors');
const path = require('path');
const {
  mongoose, connect,
  Category, Product, Purchase, Invoice, InvoiceItem, StockMovement, Setting, Return, User, Expense, DeletedInvoice, Discount, Counter,
} = require('./db');
const { sendInvoiceEmail } = require('./mailer');
const { hashPassword, comparePassword, signToken, requireAuth, requireAdmin } = require('./auth');

const app = express();
app.use(cors());
// Raised from the 100kb default — product photos are sent as base64 data URIs.
app.use(express.json({ limit: '5mb' }));

const PORT = process.env.PORT || 4000;

// Wraps an async route handler so rejected promises reach the error middleware
// instead of crashing the process.
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/* ---------------- serializers (Mongo doc -> old SQL-row-shaped JSON) ---------------- */
const sCategory = (c) => ({
  id: c._id.toString(),
  name: c.name,
  landing_cost: c.landing_cost,
  selling_price: c.selling_price,
});

const sProduct = (p) => ({
  id: p._id.toString(),
  sku: p.sku,
  name: p.name,
  category_id: p.category ? p.category.toString() : null,
  description: p.description,
  unit: p.unit,
  image: p.image || '',
  landing_cost: p.landing_cost,
  selling_price: p.selling_price,
  stock_qty: p.stock_qty,
  reorder_level: p.reorder_level,
  created_at: p.created_at,
  updated_at: p.updated_at,
});

const sPurchase = (pu) => ({
  id: pu._id.toString(),
  product_id: (pu.product._id || pu.product).toString(),
  supplier: pu.supplier,
  qty: pu.qty,
  unit_cost: pu.unit_cost,
  freight: pu.freight,
  duty: pu.duty,
  other_cost: pu.other_cost,
  landed_unit_cost: pu.landed_unit_cost,
  total_cost: pu.total_cost,
  purchased_at: pu.purchased_at,
  notes: pu.notes,
});

const sMovement = (m) => ({
  id: m._id.toString(),
  product_id: m.product.toString(),
  change_qty: m.change_qty,
  reason: m.reason,
  ref_id: m.ref_id ? m.ref_id.toString() : null,
  balance_after: m.balance_after,
  created_at: m.created_at,
});

const sInvoice = (i) => ({
  id: i._id.toString(),
  invoice_no: i.invoice_no,
  customer_name: i.customer_name,
  customer_phone: i.customer_phone,
  customer_email: i.customer_email,
  subtotal: i.subtotal,
  discount: i.discount,
  tax_rate: i.tax_rate,
  tax_amount: i.tax_amount,
  total: i.total,
  total_cost: i.total_cost,
  profit: i.profit,
  status: i.status,
  notes: i.notes || '',
  discount_label: i.discount_label || '',
  created_at: i.created_at,
});

const sDiscount = (x) => ({
  id: x._id.toString(),
  label: x.label,
  min_amount: x.min_amount,
  percent: x.percent,
  start_date: x.start_date,
  end_date: x.end_date,
  active: x.active,
});

const sDeletedInvoice = (x) => ({
  id: x._id.toString(),
  invoice_no: x.invoice_no,
  customer_name: x.customer_name,
  customer_phone: x.customer_phone,
  customer_email: x.customer_email,
  subtotal: x.subtotal,
  discount: x.discount,
  tax_rate: x.tax_rate,
  tax_amount: x.tax_amount,
  total: x.total,
  total_cost: x.total_cost,
  profit: x.profit,
  status: x.status,
  notes: x.notes,
  discount_label: x.discount_label || '',
  invoice_created_at: x.invoice_created_at,
  items: x.items,
  returns_reversed: x.returns_reversed,
  deleted_by: x.deleted_by,
  deleted_at: x.deleted_at,
});

const sInvoiceItem = (it) => ({
  id: it._id.toString(),
  invoice_id: it.invoice.toString(),
  product_id: it.product.toString(),
  product_name: it.product_name,
  qty: it.qty,
  unit_price: it.unit_price,
  unit_cost: it.unit_cost,
  line_total: it.line_total,
  line_profit: it.line_profit,
  returned_qty: it.returned_qty || 0,
});

const sReturn = (r) => ({
  id: r._id.toString(),
  invoice_id: r.invoice.toString(),
  invoice_no: r.invoice_no,
  customer_name: r.customer_name,
  reason: r.reason,
  items: r.items.map((it) => ({
    product_id: it.product.toString(),
    product_name: it.product_name,
    qty: it.qty,
    unit_price: it.unit_price,
    unit_cost: it.unit_cost,
    line_total: it.line_total,
    line_profit: it.line_profit,
  })),
  refund_amount: r.refund_amount,
  base_amount: r.base_amount,
  tax_amount: r.tax_amount,
  total_cost: r.total_cost,
  profit: r.profit,
  created_at: r.created_at,
});

/* ---------------- helpers ---------------- */
async function recordMovement(product_id, change_qty, reason, ref_id, session) {
  const p = await Product.findById(product_id).session(session || null);
  const balance = p ? p.stock_qty : 0;
  await StockMovement.create(
    [{ product: product_id, change_qty, reason, ref_id: ref_id || null, balance_after: balance }],
    { session }
  );
}

// Atomic per-year counter — unlike deriving the number from Invoice.countDocuments(),
// this never goes backward (and so never collides) when bills are deleted.
async function nextInvoiceNo(session) {
  const year = new Date().getFullYear();
  const counter = await Counter.findByIdAndUpdate(
    `invoice_seq_${year}`,
    { $inc: { seq: 1 } },
    { upsert: true, new: true, session }
  );
  return `PLH-${year}-${String(counter.seq).padStart(4, '0')}`;
}

const sExpense = (x) => ({
  id: x._id.toString(),
  description: x.description,
  amount: x.amount,
  created_at: x.created_at,
});

const sUser = (u) => ({
  id: u._id.toString(),
  email: u.email,
  role: u.role,
  created_at: u.created_at,
});

/* ---------------- auth ---------------- */
// Public: no requireAuth applied yet at this point in the middleware stack.
app.post('/api/auth/login', ah(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'email and password required' });
  const user = await User.findOne({ email: String(email).toLowerCase().trim() });
  if (!user) return res.status(401).json({ error: 'Invalid email or password' });
  const ok = await comparePassword(password, user.password_hash);
  if (!ok) return res.status(401).json({ error: 'Invalid email or password' });
  const token = signToken(user);
  res.json({ token, user: sUser(user) });
}));

// Everything below this line under /api requires a valid session.
app.use('/api', requireAuth);

app.get('/api/auth/me', ah(async (req, res) => {
  res.json({ id: req.user.id, email: req.user.email, role: req.user.role });
}));

app.get('/api/auth/users', requireAdmin, ah(async (req, res) => {
  const rows = await User.find({}).sort({ created_at: 1 });
  res.json(rows.map(sUser));
}));

app.post('/api/auth/users', requireAdmin, ah(async (req, res) => {
  const { email, password, role } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'email and password required' });
  if (String(password).length < 8) return res.status(400).json({ error: 'password must be at least 8 characters' });
  const normalizedEmail = String(email).toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) return res.status(400).json({ error: 'A user with that email already exists' });
  const password_hash = await hashPassword(password);
  const user = await User.create({ email: normalizedEmail, password_hash, role: role === 'admin' ? 'admin' : 'staff' });
  res.json(sUser(user));
}));

app.delete('/api/auth/users/:id', requireAdmin, ah(async (req, res) => {
  if (req.params.id === req.user.id) return res.status(400).json({ error: 'You cannot remove your own account' });
  await User.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
}));

/* ---------------- settings ---------------- */
app.get('/api/settings', ah(async (req, res) => {
  const rows = await Setting.find({});
  const out = {};
  rows.forEach((r) => (out[r.key] = r.value));
  res.json(out);
}));

app.put('/api/settings', ah(async (req, res) => {
  await Promise.all(
    Object.entries(req.body || {}).map(([k, v]) =>
      Setting.updateOne({ key: k }, { $set: { value: String(v) } }, { upsert: true })
    )
  );
  res.json({ ok: true });
}));

/* ---------------- categories ---------------- */
app.get('/api/categories', ah(async (req, res) => {
  const rows = await Category.find({}).sort({ name: 1 });
  res.json(rows.map(sCategory));
}));

app.post('/api/categories', ah(async (req, res) => {
  const { name, landing_cost, selling_price } = req.body;
  if (!name) return res.status(400).json({ error: 'name required' });
  try {
    const doc = await Category.findOneAndUpdate(
      { name },
      { $setOnInsert: { name, landing_cost: landing_cost || 0, selling_price: selling_price || 0 } },
      { upsert: true, new: true }
    );
    res.json(sCategory(doc));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}));

app.put('/api/categories/:id', ah(async (req, res) => {
  const { name, landing_cost, selling_price } = req.body;
  if (!name) return res.status(400).json({ error: 'name required' });
  try {
    const doc = await Category.findByIdAndUpdate(
      req.params.id,
      { name, landing_cost: landing_cost || 0, selling_price: selling_price || 0 },
      { new: true, runValidators: true }
    );
    if (!doc) return res.status(404).json({ error: 'not found' });
    res.json(sCategory(doc));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}));

app.delete('/api/categories/:id', ah(async (req, res) => {
  const id = req.params.id;
  // Clear category on products first
  await Product.updateMany({ category: id }, { $set: { category: null } });
  await Category.findByIdAndDelete(id);
  res.json({ ok: true });
}));

/* ---------------- discounts (tiered auto-apply offers) ---------------- */
app.get('/api/discounts', ah(async (req, res) => {
  const rows = await Discount.find({}).sort({ min_amount: 1 });
  res.json(rows.map(sDiscount));
}));

app.post('/api/discounts', ah(async (req, res) => {
  const { label, min_amount, percent, start_date, end_date, active } = req.body;
  if (!label || min_amount == null || percent == null) return res.status(400).json({ error: 'label, min_amount and percent required' });
  try {
    const doc = await Discount.create({
      label, min_amount: Number(min_amount), percent: Number(percent),
      start_date: start_date || null, end_date: end_date || null,
      active: active !== false,
    });
    res.json(sDiscount(doc));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}));

app.put('/api/discounts/:id', ah(async (req, res) => {
  const { label, min_amount, percent, start_date, end_date, active } = req.body;
  try {
    const doc = await Discount.findByIdAndUpdate(req.params.id, {
      label, min_amount: Number(min_amount), percent: Number(percent),
      start_date: start_date || null, end_date: end_date || null,
      active: active !== false,
    }, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ error: 'not found' });
    res.json(sDiscount(doc));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}));

app.delete('/api/discounts/:id', ah(async (req, res) => {
  await Discount.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
}));

/* ---------------- products ---------------- */
app.get('/api/products', ah(async (req, res) => {
  const rows = await Product.find({}).populate('category', 'name').sort({ name: 1 });
  res.json(rows.map((p) => ({
    ...sProduct(p),
    category_id: p.category ? p.category._id.toString() : null,
    category: p.category ? p.category.name : null,
  })));
}));

app.get('/api/products/:id', ah(async (req, res) => {
  const p = await Product.findById(req.params.id);
  if (!p) return res.status(404).json({ error: 'not found' });
  const purchases = await Purchase.find({ product: p._id }).sort({ purchased_at: -1 });
  const movements = await StockMovement.find({ product: p._id }).sort({ created_at: -1 }).limit(50);
  res.json({
    ...sProduct(p),
    purchases: purchases.map(sPurchase),
    movements: movements.map(sMovement),
  });
}));

app.post('/api/products', ah(async (req, res) => {
  const { sku, name, category_id, description, unit, image, landing_cost, selling_price, stock_qty, reorder_level } = req.body;
  if (!sku || !name) return res.status(400).json({ error: 'sku and name required' });
  try {
    const p = await Product.create({
      sku, name, category: category_id || null, description: description || '', unit: unit || 'pc',
      image: image || '',
      landing_cost: landing_cost || 0, selling_price: selling_price || 0, stock_qty: stock_qty || 0,
      reorder_level: reorder_level ?? 5,
    });
    if (stock_qty && stock_qty > 0) await recordMovement(p._id, stock_qty, 'opening', null);
    res.json({ id: p._id.toString() });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}));

app.put('/api/products/:id', ah(async (req, res) => {
  const { name, category_id, description, unit, image, landing_cost, selling_price, reorder_level } = req.body;
  await Product.findByIdAndUpdate(req.params.id, {
    name, category: category_id || null, description: description || '', unit: unit || 'pc',
    image: image || '',
    landing_cost: landing_cost || 0, selling_price: selling_price || 0, reorder_level: reorder_level ?? 5,
    updated_at: new Date(),
  });
  res.json({ ok: true });
}));

app.delete('/api/products/:id', ah(async (req, res) => {
  await Product.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
}));

// manual stock adjustment
app.post('/api/products/:id/adjust', ah(async (req, res) => {
  const { change_qty, note } = req.body;
  const p = await Product.findById(req.params.id);
  if (!p) return res.status(404).json({ error: 'not found' });
  const newQty = p.stock_qty + Number(change_qty);
  p.stock_qty = newQty;
  p.updated_at = new Date();
  await p.save();
  await recordMovement(p._id, Number(change_qty), 'adjustment: ' + (note || ''), null);
  res.json({ ok: true, stock_qty: newQty });
}));

/* ---------------- purchases (stock-in with landed cost) ---------------- */
app.get('/api/purchases', ah(async (req, res) => {
  const rows = await Purchase.find({}).populate('product', 'name sku').sort({ purchased_at: -1 });
  res.json(rows.map((pu) => ({
    ...sPurchase(pu),
    product_id: pu.product._id.toString(),
    product_name: pu.product.name,
    sku: pu.product.sku,
  })));
}));

app.post('/api/purchases', ah(async (req, res) => {
  const { product_id, supplier, qty, unit_cost, freight, duty, other_cost, notes, update_selling_price } = req.body;
  if (!product_id || !qty) return res.status(400).json({ error: 'product_id and qty required' });

  const q = Number(qty), uc = Number(unit_cost) || 0;
  const fr = Number(freight) || 0, du = Number(duty) || 0, oc = Number(other_cost) || 0;
  const total_cost = uc * q + fr + du + oc;
  const landed_unit_cost = total_cost / q;

  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const [purchase] = await Purchase.create([{
        product: product_id, supplier: supplier || '', qty: q, unit_cost: uc,
        freight: fr, duty: du, other_cost: oc, landed_unit_cost, total_cost, notes: notes || '',
      }], { session });

      // Weighted-average landing cost update
      const p = await Product.findById(product_id).session(session);
      if (!p) throw new Error('product not found: ' + product_id);
      const oldValue = p.stock_qty * p.landing_cost;
      const newQty = p.stock_qty + q;
      const newLanding = newQty > 0 ? (oldValue + total_cost) / newQty : landed_unit_cost;

      p.stock_qty = newQty;
      p.landing_cost = newLanding;
      p.updated_at = new Date();
      await p.save({ session });

      await recordMovement(product_id, q, 'purchase', purchase._id, session);
      result = { id: purchase._id.toString(), landed_unit_cost, total_cost };
    });
  } catch (e) {
    return res.status(400).json({ error: e.message });
  } finally {
    await session.endSession();
  }

  if (update_selling_price) {
    await Product.findByIdAndUpdate(product_id, { selling_price: Number(update_selling_price) });
  }
  res.json(result);
}));

/* ---------------- expenses ---------------- */
app.get('/api/expenses', ah(async (req, res) => {
  const rows = await Expense.find({}).sort({ created_at: -1 });
  res.json(rows.map(sExpense));
}));

// Bulk-create: the sheet lets the user stage several rows before saving them together.
app.post('/api/expenses', ah(async (req, res) => {
  const { items } = req.body || {};
  if (!items || !items.length) return res.status(400).json({ error: 'items required' });
  const docs = items
    .map((it) => ({ description: String(it.description || '').trim(), amount: Number(it.amount) || 0 }))
    .filter((it) => it.description && it.amount > 0);
  if (!docs.length) return res.status(400).json({ error: 'no valid expense rows (need a description and amount > 0)' });
  const created = await Expense.insertMany(docs);
  res.json(created.map(sExpense));
}));

app.delete('/api/expenses/:id', ah(async (req, res) => {
  await Expense.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
}));

/* ---------------- invoices (billing) ---------------- */
app.get('/api/invoices', ah(async (req, res) => {
  const rows = await Invoice.find({}).sort({ created_at: -1 });
  res.json(rows.map(sInvoice));
}));

app.get('/api/invoices/:id', ah(async (req, res) => {
  const inv = await Invoice.findById(req.params.id);
  if (!inv) return res.status(404).json({ error: 'not found' });
  const items = await InvoiceItem.find({ invoice: inv._id });
  res.json({ ...sInvoice(inv), items: items.map(sInvoiceItem) });
}));

app.post('/api/invoices', ah(async (req, res) => {
  const { customer_name, customer_phone, customer_email, items, discount, tax_rate, status, notes, discount_label } = req.body;
  if (!items || !items.length) return res.status(400).json({ error: 'items required' });

  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      let subtotal = 0, total_cost = 0;
      const prepared = [];

      for (const it of items) {
        const p = await Product.findById(it.product_id).session(session);
        if (!p) throw new Error('product not found: ' + it.product_id);
        const qty = Number(it.qty);
        if (qty > p.stock_qty) throw new Error(`Insufficient stock for ${p.name} (have ${p.stock_qty}, need ${qty})`);
        const unit_price = it.unit_price != null ? Number(it.unit_price) : p.selling_price;
        const unit_cost = p.landing_cost;
        const line_total = unit_price * qty;
        const line_profit = (unit_price - unit_cost) * qty;
        subtotal += line_total;
        total_cost += unit_cost * qty;
        prepared.push({ p, qty, unit_price, unit_cost, line_total, line_profit });
      }

      // Selling prices are TAX-INCLUSIVE. subtotal is the gross (tax-in) amount.
      // Discount is applied to the gross, then base + tax are extracted from it.
      const disc = Number(discount) || 0;
      const tr = Number(tax_rate) || 0;
      const total = subtotal - disc;              // gross total = sum of selling prices - discount
      const base = total / (1 + tr / 100);        // net/base price (tax removed)
      const tax_amount = total - base;             // tax portion contained in the total
      // Profit is measured on the net revenue kept (tax is collected on behalf of govt).
      const profit = base - total_cost;

      const invoice_no = await nextInvoiceNo(session);
      const [inv] = await Invoice.create([{
        invoice_no, customer_name: customer_name || 'Walk-in', customer_phone: customer_phone || '',
        customer_email: customer_email || '', subtotal: base, discount: disc, tax_rate: tr,
        tax_amount, total, total_cost, profit, status: status || 'paid', notes: notes || '',
        discount_label: discount_label || '',
      }], { session });

      for (const x of prepared) {
        await InvoiceItem.create([{
          invoice: inv._id, product: x.p._id, product_name: x.p.name, qty: x.qty,
          unit_price: x.unit_price, unit_cost: x.unit_cost, line_total: x.line_total, line_profit: x.line_profit,
        }], { session });

        x.p.stock_qty -= x.qty;
        await x.p.save({ session });
        await recordMovement(x.p._id, -x.qty, 'sale', inv._id, session);
      }

      result = { id: inv._id.toString(), invoice_no };
    });
  } catch (e) {
    return res.status(400).json({ error: e.message });
  } finally {
    await session.endSession();
  }

  res.json(result);
}));

app.put('/api/invoices/:id/status', ah(async (req, res) => {
  const { status } = req.body;
  if (!status) return res.status(400).json({ error: 'status required' });
  const doc = await Invoice.findByIdAndUpdate(req.params.id, { status }, { new: true });
  if (!doc) return res.status(404).json({ error: 'not found' });
  res.json(sInvoice(doc));
}));

// General edit — customer details (e.g. fixing a spelling mistake) and/or status.
app.put('/api/invoices/:id', ah(async (req, res) => {
  const { customer_name, customer_phone, customer_email, status, notes } = req.body;
  const update = {};
  if (customer_name !== undefined) update.customer_name = customer_name;
  if (customer_phone !== undefined) update.customer_phone = customer_phone;
  if (customer_email !== undefined) update.customer_email = customer_email;
  if (status !== undefined) update.status = status;
  if (notes !== undefined) update.notes = notes;
  const doc = await Invoice.findByIdAndUpdate(req.params.id, update, { new: true });
  if (!doc) return res.status(404).json({ error: 'not found' });
  res.json(sInvoice(doc));
}));

// Deleting a bill fully reverses it: restocks whatever quantity is still "out"
// (qty minus anything already returned), removes any Returns tied to it (so the
// dashboard doesn't double-subtract a return against an invoice that no longer
// exists), and keeps a full snapshot in DeletedInvoice for audit purposes.
app.delete('/api/invoices/:id', requireAdmin, ah(async (req, res) => {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const inv = await Invoice.findById(req.params.id).session(session);
      if (!inv) throw new Error('not found');
      const items = await InvoiceItem.find({ invoice: inv._id }).session(session);
      const returns = await Return.find({ invoice: inv._id }).session(session);

      const auditItems = [];
      for (const it of items) {
        const restockQty = it.qty - (it.returned_qty || 0);
        if (restockQty > 0) {
          const p = await Product.findById(it.product).session(session);
          if (p) {
            p.stock_qty += restockQty;
            p.updated_at = new Date();
            await p.save({ session });
          }
          await recordMovement(it.product, restockQty, 'invoice delete: ' + inv.invoice_no, inv._id, session);
        }
        auditItems.push({
          product_name: it.product_name, qty: it.qty, unit_price: it.unit_price, unit_cost: it.unit_cost,
          line_total: it.line_total, line_profit: it.line_profit, returned_qty: it.returned_qty || 0,
          restocked_qty: Math.max(0, restockQty),
        });
      }

      await DeletedInvoice.create([{
        invoice_id: inv._id.toString(), invoice_no: inv.invoice_no,
        customer_name: inv.customer_name, customer_phone: inv.customer_phone, customer_email: inv.customer_email,
        subtotal: inv.subtotal, discount: inv.discount, tax_rate: inv.tax_rate, tax_amount: inv.tax_amount,
        total: inv.total, total_cost: inv.total_cost, profit: inv.profit, status: inv.status, notes: inv.notes,
        discount_label: inv.discount_label, invoice_created_at: inv.created_at, items: auditItems, returns_reversed: returns.length,
        deleted_by: req.user.email, deleted_at: new Date(),
      }], { session });

      if (returns.length) await Return.deleteMany({ invoice: inv._id }).session(session);
      await InvoiceItem.deleteMany({ invoice: inv._id }).session(session);
      await Invoice.findByIdAndDelete(inv._id).session(session);
    });
  } catch (e) {
    return res.status(400).json({ error: e.message });
  } finally {
    await session.endSession();
  }
  res.json({ ok: true });
}));

/* ---------------- deleted invoices (audit trail) ---------------- */
app.get('/api/deleted-invoices', requireAdmin, ah(async (req, res) => {
  const rows = await DeletedInvoice.find({}).sort({ deleted_at: -1 });
  res.json(rows.map(sDeletedInvoice));
}));

app.post('/api/invoices/:id/email', ah(async (req, res) => {
  const { to } = req.body;
  if (!to) return res.status(400).json({ error: 'recipient email (to) required' });
  const inv = await Invoice.findById(req.params.id);
  if (!inv) return res.status(404).json({ error: 'not found' });
  const items = await InvoiceItem.find({ invoice: inv._id });
  const currencySetting = await Setting.findOne({ key: 'currency' });
  try {
    await sendInvoiceEmail({
      to, inv, items: items.map(sInvoiceItem),
      currency: currencySetting ? currencySetting.value : 'AED',
    });
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}));

/* ---------------- returns ---------------- */
app.get('/api/returns', ah(async (req, res) => {
  const rows = await Return.find({}).sort({ created_at: -1 });
  res.json(rows.map(sReturn));
}));

app.get('/api/returns/:id', ah(async (req, res) => {
  const r = await Return.findById(req.params.id);
  if (!r) return res.status(404).json({ error: 'not found' });
  res.json(sReturn(r));
}));

app.post('/api/returns', ah(async (req, res) => {
  const { invoice_id, reason, items } = req.body;
  if (!invoice_id) return res.status(400).json({ error: 'invoice_id required' });
  if (!items || !items.length) return res.status(400).json({ error: 'items required' });

  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const inv = await Invoice.findById(invoice_id).session(session);
      if (!inv) throw new Error('invoice not found');

      let refund_amount = 0, total_cost = 0;
      const returnItems = [];
      const stockRestores = [];

      for (const it of items) {
        const qty = Number(it.qty);
        if (!qty || qty <= 0) continue;
        const line = await InvoiceItem.findById(it.invoice_item_id).session(session);
        if (!line || line.invoice.toString() !== invoice_id) throw new Error('invoice item not found: ' + it.invoice_item_id);
        const remaining = line.qty - (line.returned_qty || 0);
        if (qty > remaining) throw new Error(`Cannot return ${qty} of ${line.product_name} — only ${remaining} returnable`);

        line.returned_qty = (line.returned_qty || 0) + qty;
        await line.save({ session });

        const lineRefund = line.unit_price * qty;
        const lineCost = line.unit_cost * qty;
        refund_amount += lineRefund;
        total_cost += lineCost;

        returnItems.push({
          product: line.product, product_name: line.product_name, qty,
          unit_price: line.unit_price, unit_cost: line.unit_cost,
          line_total: lineRefund, line_profit: lineRefund - lineCost,
        });
        stockRestores.push({ product: line.product, qty });
      }

      if (!returnItems.length) throw new Error('no returnable quantity given');

      // refund_amount is gross/tax-inclusive (same scale as invoice.total); split it
      // using the original invoice's tax rate so reporting stays consistent.
      const tr = inv.tax_rate || 0;
      const base_amount = refund_amount / (1 + tr / 100);
      const tax_amount = refund_amount - base_amount;
      const profit = base_amount - total_cost;

      const [ret] = await Return.create([{
        invoice: inv._id, invoice_no: inv.invoice_no, customer_name: inv.customer_name,
        reason: reason || '', items: returnItems, refund_amount, base_amount, tax_amount, total_cost, profit,
      }], { session });

      for (const r of stockRestores) {
        const p = await Product.findById(r.product).session(session);
        if (p) {
          p.stock_qty += r.qty;
          p.updated_at = new Date();
          await p.save({ session });
        }
        await recordMovement(r.product, r.qty, 'return', ret._id, session);
      }

      result = { id: ret._id.toString(), refund_amount };
    });
  } catch (e) {
    return res.status(400).json({ error: e.message });
  } finally {
    await session.endSession();
  }

  res.json(result);
}));

/* ---------------- dashboard / reports ---------------- */
app.get('/api/dashboard', ah(async (req, res) => {
  const products = await Product.find({});
  const trRow = await Setting.findOne({ key: 'tax_rate' });
  const taxRate = trRow ? Number(trRow.value) || 0 : 0;
  const inventoryValue = products.reduce((s, p) => s + p.stock_qty * p.landing_cost, 0);
  // selling_price is tax-inclusive; retailValue is gross, netRetail strips tax
  const retailValue = products.reduce((s, p) => s + p.stock_qty * p.selling_price, 0);
  const netRetailValue = retailValue / (1 + taxRate / 100);
  const lowStock = products.filter((p) => p.stock_qty <= p.reorder_level).map(sProduct);

  const salesAgg = await Invoice.aggregate([
    { $group: { _id: null, c: { $sum: 1 }, revenue: { $sum: '$total' }, profit: { $sum: '$profit' }, cogs: { $sum: '$total_cost' } } },
  ]);
  const sales = salesAgg[0] || { c: 0, revenue: 0, profit: 0, cogs: 0 };

  // Returns net out of revenue/profit/cogs so the dashboard reflects actuals.
  const returnsAgg = await Return.aggregate([
    { $group: { _id: null, refund: { $sum: '$refund_amount' }, profit: { $sum: '$profit' }, cogs: { $sum: '$total_cost' } } },
  ]);
  const returns = returnsAgg[0] || { refund: 0, profit: 0, cogs: 0 };

  const purchasesAgg = await Purchase.aggregate([
    { $group: { _id: null, spent: { $sum: '$total_cost' } } },
  ]);
  const totalPurchaseSpend = (purchasesAgg[0] || { spent: 0 }).spent;

  const expensesAgg = await Expense.aggregate([
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  const totalExpenses = (expensesAgg[0] || { total: 0 }).total;

  // last 30 days daily sales, net of same-window returns
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const dailySalesAgg = await Invoice.aggregate([
    { $match: { created_at: { $gte: thirtyDaysAgo } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$created_at' } }, revenue: { $sum: '$total' }, profit: { $sum: '$profit' } } },
  ]);
  const dailyReturnsAgg = await Return.aggregate([
    { $match: { created_at: { $gte: thirtyDaysAgo } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$created_at' } }, refund: { $sum: '$refund_amount' }, profit: { $sum: '$profit' } } },
  ]);
  const dailyMap = {};
  dailySalesAgg.forEach((d) => { dailyMap[d._id] = { d: d._id, revenue: d.revenue, profit: d.profit }; });
  dailyReturnsAgg.forEach((d) => {
    const row = dailyMap[d._id] || { d: d._id, revenue: 0, profit: 0 };
    row.revenue -= d.refund;
    row.profit -= d.profit;
    dailyMap[d._id] = row;
  });
  const daily = Object.values(dailyMap).sort((a, b) => a.d.localeCompare(b.d));

  // Top products by revenue, net of returns per product.
  const topSalesAgg = await InvoiceItem.aggregate([
    { $group: { _id: '$product', product_name: { $first: '$product_name' }, qty: { $sum: '$qty' }, revenue: { $sum: '$line_total' }, profit: { $sum: '$line_profit' } } },
  ]);
  const topReturnsAgg = await Return.aggregate([
    { $unwind: '$items' },
    { $group: { _id: '$items.product', qty: { $sum: '$items.qty' }, revenue: { $sum: '$items.line_total' }, profit: { $sum: '$items.line_profit' } } },
  ]);
  const topMap = {};
  topSalesAgg.forEach((t) => { topMap[t._id.toString()] = { product_name: t.product_name, qty: t.qty, revenue: t.revenue, profit: t.profit }; });
  topReturnsAgg.forEach((t) => {
    const row = topMap[t._id.toString()];
    if (row) { row.qty -= t.qty; row.revenue -= t.revenue; row.profit -= t.profit; }
  });
  const topProducts = Object.values(topMap).sort((a, b) => b.revenue - a.revenue).slice(0, 5);

  // Sales by category (net of returns), rolled up from the same per-product
  // totals above so the numbers stay consistent with Top Products.
  const categories = await Category.find({});
  const catNameById = {};
  categories.forEach((c) => { catNameById[c._id.toString()] = c.name; });
  const catOfProduct = {};
  products.forEach((p) => { catOfProduct[p._id.toString()] = p.category ? (catNameById[p.category.toString()] || 'Uncategorized') : 'Uncategorized'; });

  const catMap = {};
  Object.entries(topMap).forEach(([productId, v]) => {
    const catName = catOfProduct[productId] || 'Uncategorized';
    if (!catMap[catName]) catMap[catName] = { category_name: catName, qty: 0, revenue: 0, profit: 0 };
    catMap[catName].qty += v.qty;
    catMap[catName].revenue += v.revenue;
    catMap[catName].profit += v.profit;
  });
  const categorySales = Object.values(catMap).sort((a, b) => b.qty - a.qty);

  res.json({
    productCount: products.length,
    inventoryValue,
    retailValue,
    netRetailValue,
    taxRate,
    potentialProfit: netRetailValue - inventoryValue,
    lowStock,
    salesCount: sales.c,
    revenue: sales.revenue - returns.refund,
    profit: sales.profit - returns.profit - totalExpenses,
    cogs: sales.cogs - returns.cogs,
    totalReturned: returns.refund,
    totalPurchaseSpend,
    totalExpenses,
    daily,
    topProducts,
    categorySales,
  });
}));

/* ---------------- serve React build in production ---------------- */
const clientBuild = process.env.PINKLOOM_CLIENT_DIR || path.join(__dirname, '..', 'client', 'build');
app.use(express.static(clientBuild));
app.get('*', (req, res) => {
  res.sendFile(path.join(clientBuild, 'index.html'), (err) => {
    if (err) res.status(200).send('Pink Loom API running. Build the client to serve the UI.');
  });
});

// Error middleware — catches anything forwarded via ah()/next(err).
app.use((err, req, res, next) => {
  if (err.name === 'CastError') return res.status(400).json({ error: 'Invalid id' });
  console.error(err);
  res.status(500).json({ error: err.message || 'Server error' });
});

// Auto-seed on first run if the products collection is empty (desktop app convenience).
async function ensureSeeded() {
  try {
    const count = await Product.countDocuments({});
    if (count === 0) {
      await require('./seed_data').seed({ Category, Product });
      console.log('First run: seeded starter Pink Loom catalogue.');
    }
  } catch (e) { console.error('seed check failed', e.message); }
}

// Auto-create the first admin account on first run (desktop app convenience).
async function ensureAdminSeeded() {
  try {
    const count = await User.countDocuments({});
    if (count === 0) {
      const password_hash = await hashPassword('Welcome@PinkLoom123');
      await User.create({ email: 'thepinkloomdubai@gmail.com', password_hash, role: 'admin' });
      console.log('First run: created default admin user thepinkloomdubai@gmail.com');
    }
  } catch (e) { console.error('admin seed check failed', e.message); }
}

// One-time migration for installs that already have invoices from the old
// count-based numbering scheme: bootstraps each year's counter to the highest
// invoice number actually in use, so numbering continues rather than restarting
// at 1 (which would immediately collide with existing invoices).
async function ensureInvoiceCounterSeeded() {
  try {
    const invoices = await Invoice.find({}, 'invoice_no');
    const maxByYear = {};
    for (const inv of invoices) {
      const m = /^PLH-(\d{4})-(\d+)$/.exec(inv.invoice_no || '');
      if (!m) continue;
      const year = m[1], num = parseInt(m[2], 10);
      if (!maxByYear[year] || num > maxByYear[year]) maxByYear[year] = num;
    }
    for (const [year, maxNum] of Object.entries(maxByYear)) {
      const key = `invoice_seq_${year}`;
      const existing = await Counter.findById(key);
      if (!existing || existing.seq < maxNum) {
        await Counter.findByIdAndUpdate(key, { seq: maxNum }, { upsert: true });
      }
    }
  } catch (e) { console.error('invoice counter seed check failed', e.message); }
}

async function start(port) {
  await connect();
  await ensureSeeded();
  await ensureAdminSeeded();
  await ensureInvoiceCounterSeeded();
  const p = port || PORT;
  return app.listen(p, '0.0.0.0', () => console.log(`Pink Loom server running on http://localhost:${p}`));
}

// If run directly (node index.js), start immediately. If required by Electron, it calls start(port).
if (require.main === module) {
  start().catch((e) => {
    console.error('Failed to start server:', e);
    process.exit(1);
  });
}

module.exports = { app, start };
