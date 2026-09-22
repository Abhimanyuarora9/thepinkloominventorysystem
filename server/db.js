// MongoDB (Mongoose) backend — replaces the old node:sqlite database.
require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const mongoose = require('mongoose');

const MONGODB_URI = process.env.MONGODB_URI;
if (!MONGODB_URI) {
  throw new Error('MONGODB_URI is not set. Add it to server/.env (see server/.env.example).');
}

const { Schema } = mongoose;

const categorySchema = new Schema({
  name: { type: String, required: true, unique: true },
  // Defaults offered when adding a product in this category (editable per-product).
  landing_cost: { type: Number, required: true, default: 0 },
  selling_price: { type: Number, required: true, default: 0 },
});

const productSchema = new Schema({
  sku: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  category: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
  description: { type: String, default: '' },
  unit: { type: String, default: 'pc' },
  image: { type: String, default: '' }, // small thumbnail as a data: URI, resized client-side before upload
  // landing cost = purchase + freight + duty + other, per unit (base cost)
  landing_cost: { type: Number, required: true, default: 0 },
  selling_price: { type: Number, required: true, default: 0 },
  stock_qty: { type: Number, required: true, default: 0 },
  reorder_level: { type: Number, required: true, default: 5 },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now },
});

// Every stock-in (purchase) recorded for landed-cost history & accounting
const purchaseSchema = new Schema({
  product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
  supplier: { type: String, default: '' },
  qty: { type: Number, required: true },
  unit_cost: { type: Number, required: true, default: 0 }, // base purchase price / unit
  freight: { type: Number, required: true, default: 0 },   // total freight for this lot
  duty: { type: Number, required: true, default: 0 },      // total customs/duty for this lot
  other_cost: { type: Number, required: true, default: 0 }, // packaging/misc for this lot
  landed_unit_cost: { type: Number, required: true },       // computed per-unit landed cost
  total_cost: { type: Number, required: true },             // total money spent on this lot
  purchased_at: { type: Date, default: Date.now },
  notes: { type: String, default: '' },
});

// Invoices (bills / sales)
const invoiceSchema = new Schema({
  invoice_no: { type: String, required: true, unique: true },
  customer_name: { type: String, default: '' },
  customer_phone: { type: String, default: '' },
  customer_email: { type: String, default: '' },
  subtotal: { type: Number, required: true, default: 0 },
  discount: { type: Number, required: true, default: 0 }, // absolute amount
  tax_rate: { type: Number, required: true, default: 0 }, // percent (e.g. VAT 5)
  tax_amount: { type: Number, required: true, default: 0 },
  total: { type: Number, required: true, default: 0 },
  total_cost: { type: Number, required: true, default: 0 }, // landed cost of goods sold
  profit: { type: Number, required: true, default: 0 },
  status: { type: String, required: true, default: 'paid' },
  notes: { type: String, default: '' }, // free-text comment entered at bill creation
  discount_label: { type: String, default: '' }, // which offer (if any) was applied, for reporting
  created_at: { type: Date, default: Date.now },
});

const invoiceItemSchema = new Schema({
  invoice: { type: Schema.Types.ObjectId, ref: 'Invoice', required: true },
  product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
  product_name: { type: String, required: true },
  qty: { type: Number, required: true },
  unit_price: { type: Number, required: true }, // selling price at time of sale
  unit_cost: { type: Number, required: true },  // landed cost at time of sale
  line_total: { type: Number, required: true },
  line_profit: { type: Number, required: true },
  returned_qty: { type: Number, required: true, default: 0 }, // how much of qty has been returned so far
});

// A return against a previously sold invoice — restores stock and nets out
// of the accounting dashboard (revenue/profit/cogs).
const returnSchema = new Schema({
  invoice: { type: Schema.Types.ObjectId, ref: 'Invoice', required: true },
  invoice_no: { type: String, required: true },
  customer_name: { type: String, default: '' },
  reason: { type: String, default: '' },
  items: [{
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    product_name: { type: String, required: true },
    qty: { type: Number, required: true },
    unit_price: { type: Number, required: true },
    unit_cost: { type: Number, required: true },
    line_total: { type: Number, required: true },
    line_profit: { type: Number, required: true },
  }],
  refund_amount: { type: Number, required: true, default: 0 }, // gross, tax-inclusive — same scale as invoice.total
  base_amount: { type: Number, required: true, default: 0 },   // net/base portion (tax excluded)
  tax_amount: { type: Number, required: true, default: 0 },
  total_cost: { type: Number, required: true, default: 0 },    // landed cost of goods restocked
  profit: { type: Number, required: true, default: 0 },        // profit reversed (base_amount - total_cost)
  created_at: { type: Date, default: Date.now },
});

// Audit trail of deleted invoices — a full snapshot is kept here since the
// original Invoice/InvoiceItem/Return docs are hard-deleted when a bill is deleted.
const deletedInvoiceSchema = new Schema({
  invoice_id: { type: String, required: true }, // original Invoice._id, for reference (doc no longer exists)
  invoice_no: { type: String, required: true },
  customer_name: { type: String, default: '' },
  customer_phone: { type: String, default: '' },
  customer_email: { type: String, default: '' },
  subtotal: { type: Number, default: 0 },
  discount: { type: Number, default: 0 },
  tax_rate: { type: Number, default: 0 },
  tax_amount: { type: Number, default: 0 },
  total: { type: Number, default: 0 },
  total_cost: { type: Number, default: 0 },
  profit: { type: Number, default: 0 },
  status: { type: String, default: '' },
  notes: { type: String, default: '' },
  discount_label: { type: String, default: '' },
  invoice_created_at: { type: Date }, // when the original bill was created
  items: [{
    product_name: String,
    qty: Number,
    unit_price: Number,
    unit_cost: Number,
    line_total: Number,
    line_profit: Number,
    returned_qty: Number,
    restocked_qty: Number, // how much was actually added back to inventory (qty - returned_qty)
  }],
  returns_reversed: { type: Number, default: 0 }, // count of prior Return docs on this invoice, also deleted
  deleted_by: { type: String, default: '' }, // email of the user who deleted it
  deleted_at: { type: Date, default: Date.now },
});

// Full audit of every stock movement
const stockMovementSchema = new Schema({
  product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
  change_qty: { type: Number, required: true }, // +in / -out
  reason: { type: String, required: true },     // purchase | sale | adjustment | opening
  ref_id: { type: Schema.Types.ObjectId, default: null }, // purchase._id or invoice._id
  balance_after: { type: Number, required: true },
  created_at: { type: Date, default: Date.now },
});

// Additional business expenses (rent, salaries, utilities, etc.) — netted out
// of profit on the dashboard alongside cost of goods sold.
const expenseSchema = new Schema({
  description: { type: String, required: true },
  amount: { type: Number, required: true },
  created_at: { type: Date, default: Date.now },
});

// Tiered auto-applied discounts (e.g. "10% off orders above 300"), optionally
// restricted to a date window. Billing picks the best qualifying tier itself.
const discountSchema = new Schema({
  label: { type: String, required: true },
  min_amount: { type: Number, required: true }, // cart subtotal must be >= this to qualify
  percent: { type: Number, required: true },    // discount percentage
  start_date: { type: Date, default: null },    // null = no start restriction
  end_date: { type: Date, default: null },      // null = no end restriction
  active: { type: Boolean, default: true },
  created_at: { type: Date, default: Date.now },
});

// Atomic auto-increment sequences (e.g. invoice numbers) — a monotonically
// increasing counter that never revisits a value, unlike deriving a number
// from a document count (which shrinks whenever something gets deleted).
const counterSchema = new Schema({
  _id: { type: String, required: true },
  seq: { type: Number, required: true, default: 0 },
});

const settingSchema = new Schema({
  key: { type: String, required: true, unique: true },
  value: { type: String },
});

// Portal login accounts. Auth is stateless (JWT), so a user can be signed in
// on multiple devices/sessions at once with no extra bookkeeping here.
const userSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password_hash: { type: String, required: true },
  role: { type: String, required: true, enum: ['admin', 'staff'], default: 'staff' },
  created_at: { type: Date, default: Date.now },
});

const Category = mongoose.model('Category', categorySchema);
const Product = mongoose.model('Product', productSchema);
const Purchase = mongoose.model('Purchase', purchaseSchema);
const Invoice = mongoose.model('Invoice', invoiceSchema);
const InvoiceItem = mongoose.model('InvoiceItem', invoiceItemSchema);
const StockMovement = mongoose.model('StockMovement', stockMovementSchema);
const Setting = mongoose.model('Setting', settingSchema);
const Return = mongoose.model('Return', returnSchema);
const User = mongoose.model('User', userSchema);
const Expense = mongoose.model('Expense', expenseSchema);
const DeletedInvoice = mongoose.model('DeletedInvoice', deletedInvoiceSchema);
const Discount = mongoose.model('Discount', discountSchema);
const Counter = mongoose.model('Counter', counterSchema);

let connectPromise = null;
function connect() {
  if (!connectPromise) {
    connectPromise = mongoose.connect(MONGODB_URI).then(async (conn) => {
      // Default settings — only set if missing (mirrors the old INSERT OR IGNORE).
      const defaults = { currency: 'AED', brand_name: 'Pink Loom Home', tax_rate: '5' };
      await Promise.all(
        Object.entries(defaults).map(([key, value]) =>
          Setting.updateOne({ key }, { $setOnInsert: { key, value } }, { upsert: true })
        )
      );
      return conn;
    });
  }
  return connectPromise;
}

module.exports = {
  mongoose,
  connect,
  Category,
  Product,
  Purchase,
  Invoice,
  InvoiceItem,
  StockMovement,
  Setting,
  Return,
  User,
  Expense,
  DeletedInvoice,
  Discount,
  Counter,
};
