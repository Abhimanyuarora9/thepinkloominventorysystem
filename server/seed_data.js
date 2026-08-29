// Reusable seed logic. Called by seed.js (CLI) and by index.js on first run.
async function seed({ Category, Product }) {
  const categories = ['Bedsheets', 'Dohars', 'Quilts (Razai)', 'Cushion Covers', 'Dupattas', 'Fabric (per meter)', 'Table Linen'];
  const catIds = {};
  for (const c of categories) {
    const doc = await Category.findOneAndUpdate(
      { name: c },
      { $setOnInsert: { name: c } },
      { upsert: true, new: true }
    );
    catIds[c] = doc._id;
  }

  // landing_cost & selling_price in AED (selling price is tax-inclusive). Edit anytime in the app.
  const products = [
    ['PLH-BS-001', 'King Cotton Bedsheet — Pink Anar', 'Bedsheets', 'Hand block print, 100% cotton, king size with 2 pillow covers', 'pc', 55, 149, 20],
    ['PLH-BS-002', 'Queen Cotton Bedsheet — Floral Bagru', 'Bedsheets', 'Sanganeri floral print, queen size', 'pc', 48, 129, 18],
    ['PLH-DO-001', 'Reversible Dohar — Mughal Jaal', 'Dohars', 'Lightweight 3-layer cotton dohar, double bed', 'pc', 70, 189, 12],
    ['PLH-RZ-001', 'Jaipuri Razai — Pink Paisley', 'Quilts (Razai)', 'Hand-filled cotton quilt, single', 'pc', 62, 165, 10],
    ['PLH-CC-001', 'Cushion Cover Set (5) — Indigo Buti', 'Cushion Covers', '40x40cm block print, set of 5', 'set', 22, 69, 25],
    ['PLH-CC-002', 'Cushion Cover Set (5) — Rose Floral', 'Cushion Covers', '40x40cm block print, set of 5', 'set', 22, 69, 25],
    ['PLH-DU-001', 'Cotton Dupatta — Pink Leheriya', 'Dupattas', 'Mulmul cotton, hand block print', 'pc', 18, 55, 30],
    ['PLH-FB-001', 'Running Fabric — Floral Bagru', 'Fabric (per meter)', '44" pure cotton, sold per meter', 'm', 6, 18, 100],
    ['PLH-FB-002', 'Running Fabric — Mughal Jaal', 'Fabric (per meter)', '44" pure cotton, sold per meter', 'm', 6.5, 19, 100],
    ['PLH-TL-001', 'Table Runner — Pink Buti', 'Table Linen', 'Block print cotton table runner', 'pc', 14, 42, 20],
  ];

  let inserted = 0;
  for (const p of products) {
    const [sku, name, cat, desc, unit, cost, sell, reorder] = p;
    const exists = await Product.findOne({ sku });
    if (exists) continue;
    const stock = Math.floor(Math.random() * 40) + 10;
    await Product.create({
      sku, name, category: catIds[cat], description: desc, unit,
      landing_cost: cost, selling_price: sell, stock_qty: stock, reorder_level: reorder,
    });
    inserted++;
  }

  return { products: inserted, categories: categories.length };
}

module.exports = { seed };
