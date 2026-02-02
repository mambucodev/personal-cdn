import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { LayoutDashboard, FolderOpen, LogOut, Menu, X, Sun, Moon } from 'lucide-react'
import { useState } from 'react'

import { useAuth } from '../../stores/authStore'
import { useTheme } from '../../stores/themeStore'
import styles from './Layout.module.scss'

export function Layout() {
  const { user, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  const navItems = [
    { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/projects', icon: FolderOpen, label: 'Projects' },
  ]

  return (
    <div className={styles.layout}>
      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className={styles.backdrop}
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`${styles.sidebar} ${sidebarOpen ? styles.open : ''}`}>
        {/* Logo */}
        <div className={styles.sidebarHeader}>
          <span className={styles.logo}>Personal CDN</span>
          <button
            onClick={() => setSidebarOpen(false)}
            className={styles.closeSidebar}
          >
            <X className={styles.navIcon} />
          </button>
        </div>

        {/* Navigation */}
        <nav className={styles.nav}>
          {navItems.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `${styles.navLink} ${isActive ? styles.active : ''}`
              }
            >
              <Icon className={styles.navIcon} />
              {label}
            </NavLink>
          ))}
        </nav>

        {/* User section */}
        <div className={styles.userSection}>
          <div className={styles.userInfo}>
            <p className={styles.userName}>{user?.username}</p>
            <p className={styles.userEmail}>{user?.email}</p>
          </div>
          <div className={styles.userActions}>
            <button
              onClick={toggleTheme}
              className={styles.themeBtn}
              title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            >
              {theme === 'light' ? (
                <Moon className={styles.logoutIcon} />
              ) : (
                <Sun className={styles.logoutIcon} />
              )}
            </button>
            <button
              onClick={handleLogout}
              className={styles.logoutBtn}
              title="Logout"
            >
              <LogOut className={styles.logoutIcon} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className={styles.main}>
        {/* Top bar (mobile) */}
        <header className={styles.topBar}>
          <button
            onClick={() => setSidebarOpen(true)}
            className={styles.menuBtn}
          >
            <Menu className={styles.menuIcon} />
          </button>
          <span className={styles.topBarTitle}>Personal CDN</span>
        </header>

        {/* Page content */}
        <main className={styles.content}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
