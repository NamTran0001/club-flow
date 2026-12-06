import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import "./layout.css";

function navForRole(role, campaignId) {
  if (role === "EXECUTIVE") {
    return [
      { to: "/exec/campaigns/new", label: "Tạo chiến dịch" },
      { to: `/exec/campaigns/${campaignId}/edit`, label: "Chiến dịch" },
      {
        to: `/exec/campaigns/${campaignId}/interviewers`,
        label: "Thiết lập PV",
      },
      { to: "/exec/applications", label: "Duyệt hồ sơ" },
      { to: `/exec/schedule/${campaignId}`, label: "Lịch phỏng vấn" },
      { to: "/exec/results", label: "Kết quả" },
    ];
  }
  if (role === "APPLICANT") {
    return [
      { to: "/", label: "Chiến dịch" },
      { to: "/my-applications", label: "Hồ sơ của tôi" },
    ];
  }
  if (role === "INTERVIEWER") {
    return [{ to: "/interviewer/interviews", label: "Lịch phỏng vấn của tôi" }];
  }
  return [];
}

export function AppLayout({ children }) {
  const { user, status } = useAuth();
  const location = useLocation();
  const isSignedIn = status === "authenticated" && user;
  // Keep campaign-specific navigation on the campaign currently being
  // viewed instead of always linking to the seed campaign.
  const campaignMatch = location.pathname.match(
    /\/exec\/(?:campaigns|schedule)\/([^/]+)/,
  );
  const activeCampaignId =
    campaignMatch && campaignMatch[1] !== "new"
      ? campaignMatch[1]
      : "campaign_001";
  const navItems = isSignedIn
    ? navForRole(user.role, activeCampaignId)
    : [{ to: "/", label: "Chiến dịch tuyển thành viên" }];

  return (
    <div className="app-shell">
      <a href="#main" className="skip-link">
        Chuyển tới nội dung chính
      </a>

      <header className="site-header">
        <div className="header-inner">
          <Link to="/" className="brand-link">
            ClubFlow
          </Link>

          <nav className="main-nav" aria-label="Điều hướng chính">
            <ul className="nav-list">
              {navItems.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === "/"}
                    className={({ isActive }) =>
                      isActive ? "nav-link nav-link-active" : "nav-link"
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className="header-auth">
            {isSignedIn ? (
              <>
                <span className="user-badge">
                  {user.fullName} ({user.role})
                </span>
                <Link to="/sign-out" className="btn btn-outline">
                  Đăng xuất
                </Link>
              </>
            ) : (
              <Link to="/sign-in" className="btn btn-primary">
                Đăng nhập
              </Link>
            )}
          </div>
        </div>
      </header>

      <main id="main" className="site-main">
        <div className="main-container">{children ?? <Outlet />}</div>
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <p>ClubFlow — Hệ thống quản lý tuyển thành viên câu lạc bộ.</p>
        </div>
      </footer>
    </div>
  );
}
