import React, { useEffect, useState } from 'react';
import { api } from '../api';
import * as XLSX from 'xlsx';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, BarChart, Bar, CartesianGrid } from 'recharts';

export default function Dashboard({ money, go }) {
  const [d, setD] = useState(null);
  useEffect(() => { api.get('/dashboard').then(setD).catch(() => {}); }, []);
  if (!d) return <div className="empty">Loading…</div>;

  const exportReport = () => {
    const wb = XLSX.utils.book_new();

    const summary = [
      ['Pink Loom — Dashboard Report', ''],
      ['Generated', new Date().toLocaleString()],
      ['', ''],
      ['Metric', 'Value'],
      ['Total Revenue', d.revenue],
      ['Net Profit', d.profit],
      ['Cost of Goods Sold', d.cogs],
      ['Total Expenses', d.totalExpenses],
      ['Total Returned (refunds)', d.totalReturned],
      ['Sales Count', d.salesCount],
      ['Product Count', d.productCount],
      ['Inventory Value (cost)', d.inventoryValue],
      ['Retail Value (gross, tax incl.)', d.retailValue],
      ['Net Retail Value (tax excl.)', d.netRetailValue],
      ['Potential Profit (if all stock sells)', d.potentialProfit],
      ['Total Purchase Spend', d.totalPurchaseSpend],
      ['Tax Rate %', d.taxRate],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summary), 'Summary');

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
      d.daily.map(x => ({ Date: x.d, Revenue: x.revenue, Profit: x.profit }))
    ), 'Daily Sales (30d)');

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
      d.topProducts.map(x => ({ Product: x.product_name, 'Units Sold': x.qty, Revenue: x.revenue, Profit: x.profit }))
    ), 'Top Products');

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
      d.categorySales.map(x => ({ Category: x.category_name, 'Units Sold': x.qty, Revenue: x.revenue, Profit: x.profit }))
    ), 'Category Sales');

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
      d.lowStock.map(x => ({ Product: x.name, SKU: x.sku, Unit: x.unit, 'In Stock': x.stock_qty, 'Reorder Level': x.reorder_level }))
    ), 'Low Stock');

    XLSX.writeFile(wb, `PinkLoom-Dashboard-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <>
      <div className="topbar"><h2>Dashboard</h2>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn ghost" onClick={exportReport}>Export Report</button>
          <button className="btn" onClick={() => go('billing')}>+ New Bill</button>
        </div>
      </div>

      <div className="cards">
        <div className="card"><div className="label">Total Revenue</div><div className="value">{money(d.revenue)}</div><div className="sub">{d.salesCount} sales</div></div>
        <div className="card"><div className="label">Net Profit</div><div className={'value ' + (d.profit >= 0 ? 'green' : 'red')}>{money(d.profit)}</div><div className="sub">after cost of goods & expenses</div></div>
        <div className="card"><div className="label">Total Expenses</div><div className="value red">{money(d.totalExpenses)}</div><div className="sub">deducted from profit</div></div>
        <div className="card"><div className="label">Inventory Value (cost)</div><div className="value">{money(d.inventoryValue)}</div><div className="sub">{d.productCount} products in stock</div></div>
        <div className="card"><div className="label">Potential Profit</div><div className="value green">{money(d.potentialProfit)}</div><div className="sub">if all stock sells</div></div>
      </div>

      <div className="panel">
        <h3>Sales & Profit — Last 30 Days</h3>
        <div style={{ padding: 16, height: 260 }}>
          {d.daily.length === 0 ? <div className="empty">No sales yet. Create your first bill.</div> :
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={d.daily}>
                <CartesianGrid strokeDasharray="3 3" stroke="#efe0e5" />
                <XAxis dataKey="d" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => money(v)} />
                <Line type="monotone" dataKey="revenue" stroke="#c17a8f" strokeWidth={2.5} dot={false} name="Revenue" />
                <Line type="monotone" dataKey="profit" stroke="#4e8d5b" strokeWidth={2.5} dot={false} name="Profit" />
              </LineChart>
            </ResponsiveContainer>}
        </div>
      </div>

      <div className="panel">
        <h3>Top Products by Revenue</h3>
        <div style={{ padding: 16, height: 240 }}>
          {d.topProducts.length === 0 ? <div className="empty">No sales data yet.</div> :
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.topProducts}>
                <CartesianGrid strokeDasharray="3 3" stroke="#efe0e5" />
                <XAxis dataKey="product_name" tick={{ fontSize: 10 }} interval={0} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => money(v)} />
                <Bar dataKey="revenue" fill="#c17a8f" radius={[6, 6, 0, 0]} name="Revenue" />
                <Bar dataKey="profit" fill="#e6c3cd" radius={[6, 6, 0, 0]} name="Profit" />
              </BarChart>
            </ResponsiveContainer>}
        </div>
      </div>

      <div className="panel">
        <h3>Most Sold Categories</h3>
        <div style={{ padding: 16, height: 240 }}>
          {d.categorySales.length === 0 ? <div className="empty">No sales data yet.</div> :
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.categorySales}>
                <CartesianGrid strokeDasharray="3 3" stroke="#efe0e5" />
                <XAxis dataKey="category_name" tick={{ fontSize: 10 }} interval={0} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip formatter={(v, name) => name === 'Units Sold' ? v : money(v)} />
                <Bar dataKey="qty" fill="#c17a8f" radius={[6, 6, 0, 0]} name="Units Sold" />
              </BarChart>
            </ResponsiveContainer>}
        </div>
      </div>

      {d.lowStock.length > 0 && (
        <div className="panel">
          <h3>⚠️ Low Stock Alerts</h3>
          <table>
            <thead><tr><th>Product</th><th>SKU</th><th className="right">In Stock</th><th className="right">Reorder Level</th></tr></thead>
            <tbody>
              {d.lowStock.map(p => (
                <tr key={p.id}>
                  <td>{p.name}</td><td>{p.sku}</td>
                  <td className="right"><span className="badge low">{p.stock_qty} {p.unit}</span></td>
                  <td className="right">{p.reorder_level}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
