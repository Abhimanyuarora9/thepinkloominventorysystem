import React, { useState, useEffect, useCallback } from 'react';
import { api, getToken, setToken, setUnauthorizedHandler } from './api';
import Logo from './Logo';
import Login from './views/Login';
import Users from './views/Users';
import Dashboard from './views/Dashboard';
import Products from './views/Products';
import Categories from './views/Categories';
import Purchases from './views/Purchases';
import Billing from './views/Billing';
import Invoices from './views/Invoices';
import Returns from './views/Returns';
import Costing from './views/Costing';
import Expenses from './views/Expenses';
import DeletedInvoices from './views/DeletedInvoices';
import Offers from './views/Offers';

const NAV = [
  ['dashboard', 'Dashboard', '📊'],
  ['billing', 'New Bill', '🧾'],
  ['products', 'Inventory', '📦'],
  ['categories', 'Categories', '🏷️'],
  ['purchases', 'Purchases', '🚚'],
  ['invoices', 'Sales History', '📁'],
  ['returns', 'Returns', '↩️'],
  ['expenses', 'Expenses', '💸'],
  ['offers', 'Offers & Discounts', '🎟️'],
  ['costing', 'Landing Cost Calc', '🧮'],
];

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState(null);
  const [view, setView] = useState('dashboard');
  const [settings, setSettings] = useState({ currency: 'AED', brand_name: 'Pink Loom Home', tax_rate: '5' });

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
  }, []);

  useEffect(() => {
    if (!getToken()) { setAuthChecked(true); return; }
    api.get('/auth/me').then(setUser).catch(() => {}).finally(() => setAuthChecked(true));
  }, []);

  const loadSettings = useCallback(() => api.get('/settings').then(setSettings).catch(() => {}), []);
  useEffect(() => { if (user) loadSettings(); }, [user, loadSettings]);

  const logout = () => {
    setToken(null);
    setUser(null);
  };

  const cur = settings.currency || 'AED';
  const money = (n) => `${cur} ${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  if (!authChecked) return null;
  if (!user) return <Login onLogin={setUser} />;

  const nav = user.role === 'admin' ? [...NAV, ['deleted', 'Deleted Bills', '🗑️'], ['users', 'Users', '👤']] : NAV;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="logo"><Logo /></div>
          <div><h1>The Pink Loom</h1><small>pinkloomhome.com</small></div>
        </div>
        <nav className="nav">
          {nav.map(([id, label, icon]) => (
            <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}>
              <span style={{ fontSize: 16 }}>{icon}</span> <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-user">
          <div className="sidebar-user-email" title={user.email}>{user.email}</div>
          <button className="btn ghost sm" style={{ width: '100%' }} onClick={logout}>Log out</button>
        </div>
      </aside>
      <main className="main">
        {view === 'dashboard' && <Dashboard money={money} go={setView} />}
        {view === 'billing' && <Billing money={money} settings={settings} onDone={() => setView('invoices')} />}
        {view === 'products' && <Products money={money} />}
        {view === 'categories' && <Categories money={money} />}
        {view === 'purchases' && <Purchases money={money} />}
        {view === 'invoices' && <Invoices money={money} user={user} />}
        {view === 'returns' && <Returns money={money} />}
        {view === 'expenses' && <Expenses money={money} />}
        {view === 'offers' && <Offers money={money} />}
        {view === 'costing' && <Costing />}
        {view === 'deleted' && user.role === 'admin' && <DeletedInvoices money={money} />}
        {view === 'users' && user.role === 'admin' && <Users currentUser={user} />}
      </main>
    </div>
  );
}
