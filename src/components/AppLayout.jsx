import { Link, useLocation } from 'react-router-dom'

export default function AppLayout({ title, subtitle, right, children }) {
  const location = useLocation()

  function isActive(path) {
    return location.pathname === path
  }

  return (
    <div className="appShell">
      <div className="sidebar">
        <div className="brand">
          <div className="brandMark">DS</div>
          <div>
            <div className="brandName">Doc Scanner</div>
            <div className="brandTag">CamScanner-style</div>
          </div>
        </div>

        <nav className="nav">
          <Link className={isActive('/') ? 'navItem active' : 'navItem'} to="/">
            Scan
          </Link>
          <Link className={isActive('/gallery') ? 'navItem active' : 'navItem'} to="/gallery">
            Gallery
          </Link>
        </nav>

        <div className="sidebarFooter" />
      </div>

      <div className="content">
        <div className="header">
          <div>
            <div className="headerTitle">{title}</div>
            {subtitle ? <div className="headerSub">{subtitle}</div> : null}
          </div>
          <div className="headerRight">{right}</div>
        </div>

        <div className="contentInner">{children}</div>
      </div>
    </div>
  )
}
