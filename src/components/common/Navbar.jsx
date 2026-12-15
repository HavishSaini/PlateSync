import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useSelector, useDispatch } from 'react-redux'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faChevronDown,
  faCalendarDays,
  faChartPie,
  faBell,
  faRightFromBracket,
  faBookOpen,
  faEnvelope,
  faSun,
  faMoon,
  faHandHoldingHeart,
  faHouse,
  faXmark,
  faGaugeHigh,
} from '@fortawesome/free-solid-svg-icons'
import { useNotifications } from '../../context/NotificationContext'
import { logout as logoutAction } from '../../store/slices/authSlice'
import './Navbar.css'

export default function Navbar({ darkMode, toggleDark }) {
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const user = useSelector((state) => state.auth.user)

  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)

  const [menuSubOpen, setMenuSubOpen] = useState(false)
  const [menuSubHover, setMenuSubHover] = useState(false)
  const menuDropdownRef = useRef(null)

  const { unreadCount } = useNotifications()

  // Lock background scroll & handle Escape when mobile drawer is open
  useEffect(() => {
    if (!mobileDrawerOpen) return undefined
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileDrawerOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [mobileDrawerOpen])

  // Close dropdowns when clicking outside
  useEffect(() => {
    function handleOutsideClick(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false)
      }
      if (menuDropdownRef.current && !menuDropdownRef.current.contains(e.target)) {
        setMenuSubOpen(false)
      }
    }
    if (menuOpen || menuSubOpen) document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [menuOpen, menuSubOpen])

  const isMenuSubVisible = menuSubOpen || menuSubHover

  const handleLogout = () => {
    setMobileDrawerOpen(false)
    dispatch(logoutAction())
    navigate('/')
  }

  return (
    <header className="navbar">
      <Link
        to="/"
        className="logo"
        aria-label="Go to PlateSync home"
        onClick={() => setMobileDrawerOpen(false)}
      >
        <span>P</span>PlateSync
      </Link>

      {/* Mobile compact actions (<= 920px) */}
      <div className="mobile-nav-controls">
        {user && (
          <NavLink
            to="/notifications"
            className={({ isActive }) => `nav-bell-btn mobile-nav-icon-btn${isActive ? ' nav-bell-active' : ''}`}
            aria-label={`Notifications${unreadCount > 0 ? ` — ${unreadCount} unread` : ''}`}
            title="Notification Center"
            onClick={() => setMobileDrawerOpen(false)}
          >
            <span className="nav-bell-icon" aria-hidden="true">
              <FontAwesomeIcon icon={faBell} />
            </span>
            {unreadCount > 0 && (
              <span className="nav-bell-badge" aria-hidden="true">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </NavLink>
        )}

        <button
          type="button"
          className="mobile-nav-icon-btn"
          onClick={toggleDark}
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          title={darkMode ? 'Light Mode' : 'Dark Mode'}
        >
          <FontAwesomeIcon icon={darkMode ? faSun : faMoon} />
        </button>

        <button
          type="button"
          className={`hamburger-btn mobile-drawer-toggle${mobileDrawerOpen ? ' open' : ''}`}
          onClick={() => setMobileDrawerOpen(prev => !prev)}
          aria-label={mobileDrawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileDrawerOpen}
        >
          <span />
          <span />
          <span />
        </button>
      </div>

      {/* Desktop navigation (> 920px) */}
      <nav className="desktop-nav" aria-label="Main navigation">
        <NavLink
          to="/"
          className={({ isActive }) => isActive ? 'active' : ''}
          end
        >
          Home
        </NavLink>

        {/* Menu item with Nutrition & Allergens submenu */}
        <div
          className="nav-menu-item-wrap"
          ref={menuDropdownRef}
          onMouseEnter={() => setMenuSubHover(true)}
          onMouseLeave={() => setMenuSubHover(false)}
        >
          <div className="nav-menu-btn-group">
            <NavLink
              to="/menu"
              className={({ isActive }) => `nav-menu-btn ${isActive ? 'active' : ''}`}
              id="nav-menu-main-btn"
              onClick={() => setMenuSubOpen(false)}
            >
              Menu
            </NavLink>
            <button
              type="button"
              className={`nav-menu-chevron-btn ${isMenuSubVisible ? 'open' : ''}`}
              onClick={(e) => {
                e.stopPropagation()
                setMenuSubOpen(prev => !prev)
              }}
              aria-expanded={isMenuSubVisible}
              aria-haspopup="true"
              aria-label="Toggle menu options"
              id="nav-menu-chevron"
            >
              <FontAwesomeIcon icon={faChevronDown} style={{ fontSize: 10 }} />
            </button>
          </div>

          {isMenuSubVisible && (
            <div className="nav-menu-submenu" role="menu" aria-label="Menu options">
              <NavLink
                to="/menu"
                role="menuitem"
                className={({ isActive }) => `nav-submenu-item ${isActive ? 'active' : ''}`}
                onClick={() => setMenuSubOpen(false)}
                id="nav-sub-menu"
              >
                <span className="submenu-icon" aria-hidden="true">
                  <FontAwesomeIcon icon={faCalendarDays} />
                </span>
                <div className="submenu-text">
                  <span className="submenu-title">Weekly Mess Menu</span>
                  <span className="submenu-desc">Schedule & day-by-day meals</span>
                </div>
              </NavLink>

              <NavLink
                to="/nutrition"
                role="menuitem"
                className={({ isActive }) => `nav-submenu-item ${isActive ? 'active' : ''}`}
                onClick={() => setMenuSubOpen(false)}
                id="nav-sub-nutrition"
              >
                <span className="submenu-icon" aria-hidden="true">
                  <FontAwesomeIcon icon={faChartPie} />
                </span>
                <div className="submenu-text">
                  <span className="submenu-title">Nutrition & Allergens</span>
                  <span className="submenu-desc">Calories, macros & dietary safety</span>
                </div>
              </NavLink>
            </div>
          )}
        </div>

        <NavLink
          to="/how-to-use"
          className={({ isActive }) => isActive ? 'active' : ''}
          id="nav-about-btn"
        >
          About
        </NavLink>

        <NavLink
          to="/beyond-the-plate"
          className={({ isActive }) => `nav-beyond-link${isActive ? ' active' : ''}`}
          id="nav-beyond-the-plate"
        >
          <FontAwesomeIcon icon={faHandHoldingHeart} style={{ marginRight: 6, fontSize: 13 }} />
          Beyond the Plate
        </NavLink>

        {user && (
          <NavLink
            to="/dashboard"
            className={({ isActive }) => isActive ? 'active' : ''}
          >
            My Dashboard
          </NavLink>
        )}

        {/* Auth area — changes based on login state */}
        {user ? (
          <div className="nav-auth-btns">
            <span className="nav-user-name" title={user.email}>
              {user.fullName?.split(' ')[0]}
              <span className="nav-user-role">{user.role}</span>
            </span>

            {/* Notification Bell */}
            <NavLink
              to="/notifications"
              className={({ isActive }) => `nav-bell-btn${isActive ? ' nav-bell-active' : ''}`}
              aria-label={`Notifications${unreadCount > 0 ? ` — ${unreadCount} unread` : ''}`}
              title="Notification Center"
              id="nav-bell"
            >
              <span className="nav-bell-icon" aria-hidden="true">
                <FontAwesomeIcon icon={faBell} />
              </span>
              {unreadCount > 0 && (
                <span className="nav-bell-badge" aria-hidden="true">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </NavLink>

            <button
              className="nav-logout-btn"
              id="nav-logout"
              onClick={handleLogout}
            >
              <FontAwesomeIcon icon={faRightFromBracket} style={{ marginRight: 6 }} />
              Log out
            </button>
          </div>
        ) : (
          <div className="nav-auth-btns">
            <Link
              to="/login"
              className="nav-login-btn"
              id="nav-login"
            >
              Login
            </Link>
            <Link
              to="/signup"
              className="nav-signup-btn"
              id="nav-signup"
            >
              Sign Up
            </Link>
          </div>
        )}

        {/* Hamburger / settings button */}
        <div className="hamburger-wrap" ref={menuRef}>
          <button
            className={`hamburger-btn${menuOpen ? ' open' : ''}`}
            onClick={() => setMenuOpen(prev => !prev)}
            aria-label="Open settings menu"
            aria-expanded={menuOpen}
          >
            <span />
            <span />
            <span />
          </button>

          {/* Dropdown */}
          {menuOpen && (
            <div className="hamburger-dropdown" role="menu">
              <p className="dropdown-label">APPEARANCE</p>
              <button
                className="dark-toggle"
                onClick={() => { toggleDark(); setMenuOpen(false) }}
                role="menuitem"
              >
                <span className="toggle-icon">
                  <FontAwesomeIcon icon={darkMode ? faSun : faMoon} />
                </span>
                <span>{darkMode ? 'Light Mode' : 'Dark Mode'}</span>
                <span className={`toggle-pill${darkMode ? ' on' : ''}`} />
              </button>

              <div className="dropdown-divider" />

              <p className="dropdown-label">HELP & GUIDES</p>
              <NavLink
                to="/how-to-use"
                className={({ isActive }) => `ham-nav-item ${isActive ? 'active' : ''}`}
                onClick={() => setMenuOpen(false)}
                role="menuitem"
                id="ham-how-to-use"
              >
                <span className="ham-nav-icon">
                  <FontAwesomeIcon icon={faBookOpen} />
                </span>
                <span className="ham-nav-text">How to Use</span>
                <span className="ham-nav-badge">Guide</span>
              </NavLink>

              <NavLink
                to="/beyond-the-plate"
                className={({ isActive }) => `ham-nav-item ${isActive ? 'active' : ''}`}
                onClick={() => setMenuOpen(false)}
                role="menuitem"
                id="ham-beyond-the-plate"
              >
                <span className="ham-nav-icon">
                  <FontAwesomeIcon icon={faHandHoldingHeart} />
                </span>
                <span className="ham-nav-text">Beyond the Plate</span>
              </NavLink>

              <NavLink
                to="/contact"
                className={({ isActive }) => `ham-nav-item ${isActive ? 'active' : ''}`}
                onClick={() => setMenuOpen(false)}
                role="menuitem"
                id="ham-contact-us"
              >
                <span className="ham-nav-icon">
                  <FontAwesomeIcon icon={faEnvelope} />
                </span>
                <span className="ham-nav-text">Contact Us</span>
              </NavLink>
            </div>
          )}
        </div>
      </nav>

      {/* Mobile slide-over navigation drawer (<= 920px) */}
      {mobileDrawerOpen && (
        <div
          className="mobile-nav-backdrop"
          onClick={() => setMobileDrawerOpen(false)}
          aria-hidden="true"
        />
      )}
      {mobileDrawerOpen && (
        <aside
          className="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
        >
          <div className="mobile-drawer-head">
            <Link
              to="/"
              className="logo"
              onClick={() => setMobileDrawerOpen(false)}
            >
              <span>P</span>PlateSync
            </Link>
            <button
              type="button"
              className="mobile-drawer-close"
              onClick={() => setMobileDrawerOpen(false)}
              aria-label="Close navigation menu"
            >
              <FontAwesomeIcon icon={faXmark} />
            </button>
          </div>

          {user ? (
            <div className="mobile-drawer-user">
              <strong>{user.fullName || user.email}</strong>
              <span className="nav-user-role">{user.role}</span>
            </div>
          ) : (
            <div className="mobile-drawer-auth">
              <Link
                to="/login"
                className="nav-login-btn"
                onClick={() => setMobileDrawerOpen(false)}
              >
                Login
              </Link>
              <Link
                to="/signup"
                className="nav-signup-btn"
                onClick={() => setMobileDrawerOpen(false)}
              >
                Sign Up
              </Link>
            </div>
          )}

          <div className="mobile-drawer-links">
            <NavLink
              to="/"
              end
              className={({ isActive }) => `mobile-drawer-link${isActive ? ' active' : ''}`}
              onClick={() => setMobileDrawerOpen(false)}
            >
              <FontAwesomeIcon icon={faHouse} />
              <span>Home</span>
            </NavLink>

            {user && (
              <NavLink
                to="/dashboard"
                className={({ isActive }) => `mobile-drawer-link${isActive ? ' active' : ''}`}
                onClick={() => setMobileDrawerOpen(false)}
              >
                <FontAwesomeIcon icon={faGaugeHigh} />
                <span>My Dashboard</span>
              </NavLink>
            )}

            <NavLink
              to="/menu"
              className={({ isActive }) => `mobile-drawer-link${isActive ? ' active' : ''}`}
              onClick={() => setMobileDrawerOpen(false)}
            >
              <FontAwesomeIcon icon={faCalendarDays} />
              <span>Weekly Mess Menu</span>
            </NavLink>

            <NavLink
              to="/nutrition"
              className={({ isActive }) => `mobile-drawer-link${isActive ? ' active' : ''}`}
              onClick={() => setMobileDrawerOpen(false)}
            >
              <FontAwesomeIcon icon={faChartPie} />
              <span>Nutrition &amp; Allergens</span>
            </NavLink>

            <NavLink
              to="/beyond-the-plate"
              className={({ isActive }) => `mobile-drawer-link beyond${isActive ? ' active' : ''}`}
              onClick={() => setMobileDrawerOpen(false)}
            >
              <FontAwesomeIcon icon={faHandHoldingHeart} />
              <span>Beyond the Plate</span>
            </NavLink>

            <NavLink
              to="/how-to-use"
              className={({ isActive }) => `mobile-drawer-link${isActive ? ' active' : ''}`}
              onClick={() => setMobileDrawerOpen(false)}
            >
              <FontAwesomeIcon icon={faBookOpen} />
              <span>How to Use</span>
            </NavLink>

            <NavLink
              to="/contact"
              className={({ isActive }) => `mobile-drawer-link${isActive ? ' active' : ''}`}
              onClick={() => setMobileDrawerOpen(false)}
            >
              <FontAwesomeIcon icon={faEnvelope} />
              <span>Contact Us</span>
            </NavLink>

            {user && (
              <NavLink
                to="/notifications"
                className={({ isActive }) => `mobile-drawer-link${isActive ? ' active' : ''}`}
                onClick={() => setMobileDrawerOpen(false)}
              >
                <FontAwesomeIcon icon={faBell} />
                <span>Notifications{unreadCount > 0 ? ` (${unreadCount})` : ''}</span>
              </NavLink>
            )}
          </div>

          <div className="mobile-drawer-footer">
            <button
              type="button"
              className="dark-toggle"
              onClick={toggleDark}
            >
              <span className="toggle-icon">
                <FontAwesomeIcon icon={darkMode ? faSun : faMoon} />
              </span>
              <span>{darkMode ? 'Light Mode' : 'Dark Mode'}</span>
              <span className={`toggle-pill${darkMode ? ' on' : ''}`} />
            </button>

            {user && (
              <button
                type="button"
                className="mobile-drawer-logout"
                onClick={handleLogout}
              >
                <FontAwesomeIcon icon={faRightFromBracket} />
                <span>Log out</span>
              </button>
            )}
          </div>
        </aside>
      )}
    </header>
  )
}
