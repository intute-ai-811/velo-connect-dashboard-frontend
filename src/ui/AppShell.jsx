import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, Users, Truck, LogOut, Menu, X, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import Footer from '../components/Footer';

const ADMIN_LINKS = [
  { label: 'Fleet Overview', icon: LayoutDashboard, to: '/admin' },
  { label: 'Customers',      icon: Users,           to: '/masters/customers' },
  { label: 'Vehicles',       icon: Truck,           to: '/masters/vehicles' },
];
const CUSTOMER_LINKS = [{ label: 'My Vehicles', icon: LayoutDashboard, to: '/dashboard' }];
const COLLAPSED_KEY = 'sidebarCollapsed';
const readCollapsed = () => { try { return localStorage.getItem(COLLAPSED_KEY) === '1'; } catch { return false; } };

export default function AppShell({ user, onLogout, children }) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const toggleCollapsed = () => setCollapsed(c => {
    try { localStorage.setItem(COLLAPSED_KEY, c ? '0' : '1'); } catch { /* storage blocked */ }
    return !c;
  });
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); }, [pathname]);
  const links = user?.role === 'admin' ? ADMIN_LINKS : CUSTOMER_LINKS;

  return (
    <div className={`shell ${collapsed ? 'collapsed' : ''}`}>
      <header className="shell-top">
        <button type="button" className="icon-btn" aria-label="Open menu" onClick={() => setOpen(true)}><Menu size={18} /></button>
        <span className="wordmark">VeloConnect</span>
      </header>
      {open && <div className="shell-scrim" onClick={() => setOpen(false)} />}
      <aside className={`shell-side ${open ? 'open' : ''}`}>
        <div className="shell-brand">
          <span className="wordmark">VeloConnect</span>
          <button type="button" className="icon-btn shell-collapse" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggleCollapsed}>
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <button type="button" className="icon-btn shell-close" aria-label="Close menu" onClick={() => setOpen(false)}><X size={18} /></button>
        </div>
        <nav>
          {links.map(({ label, icon: Icon, to }) => (
            <NavLink key={to} to={to} title={collapsed ? label : undefined} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Icon size={16} /><span className="nav-label">{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="shell-user">
          <div className="shell-who">
            <strong>{user?.full_name || user?.email}</strong>
            <span>{user?.role === 'admin' ? 'Administrator' : 'Customer'}</span>
          </div>
          <button type="button" className="btn" title={collapsed ? 'Log out' : undefined} onClick={onLogout}><LogOut size={14} /><span className="nav-label">Log out</span></button>
        </div>
      </aside>
      <main className="shell-main">
        {children}
        <Footer />
      </main>
    </div>
  );
}
