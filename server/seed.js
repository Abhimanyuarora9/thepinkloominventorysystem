// CLI seeder: node seed.js
const { connect, Category, Product } = require('./db');
const { seed } = require('./seed_data');

(async () => {
  await connect();
  const r = await seed({ Category, Product });
  console.log('Seeded', r.products, 'products across', r.categories, 'categories.');
  process.exit(0);
})().catch((e) => {
  console.error('Seed failed:', e.message);
  process.exit(1);
});
