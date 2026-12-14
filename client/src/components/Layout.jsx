import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import Icon from './Icon.jsx';

const THEME_KEY = 'sweety_theme';

function initials(name) {
  return String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

export default function Layout({ user, onLogout }) {
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) || 'light');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const navItems = [
    { to: '/', label: 'Today', icon: 'activity', end: true },
    { to: '/history', label: 'History', icon: 'clock' },
    { to: '/clinic', label: 'Clinic', icon: 'shield' },
    { to: '/data', label: 'Import & export', icon: 'database' },
    { to: '/profile', label: 'Profile', icon: 'user' },
  ];
  if (user.role === 'doctor') navItems.push({ to: '/doctor', label: 'Patients', icon: 'patients' });

  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');
  const themeLabel = theme === 'dark' ? 'Light mode' : 'Dark mode';

  return (
    <div className="app-frame">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="brand-mark">S</span>
          <div className="brand-text">
            <span className="brand-name">Sweety</span>
            <span className="brand-tag">glucose, gently</span>
          </div>
        </div>

        <nav className="side-nav" aria-label="Main">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
            >
              <Icon name={item.icon} size={18} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button type="button" className="nav-link theme-toggle" onClick={toggleTheme}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
            <span>{themeLabel}</span>
          </button>

          <div className="user-block">
            <span className="avatar" aria-hidden="true">
              {initials(user.name)}
            </span>
            <div className="user-meta">
              <strong>{user.name}</strong>
              <span className="muted small">{user.role === 'doctor' ? 'Doctor' : 'Patient'}</span>
            </div>
            <button type="button" className="icon-btn" onClick={onLogout} aria-label="Log out">
              <Icon name="logout" size={18} />
            </button>
          </div>
        </div>
      </aside>

      <div className="app-main">
        <header className="mobile-bar">
          <div className="sidebar-brand">
            <span className="brand-mark">S</span>
            <span className="brand-name">Sweety</span>
          </div>
          <div className="mobile-actions">
            <button type="button" className="icon-btn" onClick={toggleTheme} aria-label={themeLabel}>
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
            </button>
            <button type="button" className="icon-btn" onClick={onLogout} aria-label="Log out">
              <Icon name="logout" size={18} />
            </button>
          </div>
        </header>

        <nav className="mobile-nav" aria-label="Main">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
            >
              <Icon name={item.icon} size={16} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <main className="page">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
