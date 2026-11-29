// The master admin shell (/master-admin): users, messages, templates, payments, plans and activity, then
// User interaction: Leads (Custom Website form) and Sign-ins (people who started signing up for a plan but left).
// Email automation sits above Settings. Users has an Add user button (email, username, password and free time).
import Icon from "@/components/Icon";

export default function MasterShell() {
  return (
    <div className="app">
      <aside className="side" id="dashboard-nav" aria-label="Master admin navigation">
        <a className="brand" href="#/overview" title="Dashboard overview"><img className="brand-mark" src="/assets/logo.webp" width="34" height="34" alt="" />Shopilier<small>Admin</small></a>
        <nav className="side-nav">
          <a className="nav-item" data-route="overview" href="#/overview"><Icon name="home" />Overview</a>
          <a className="nav-item" data-route="users" href="#/users"><Icon name="customers" />Users<span className="count" id="count-users" /></a>
          <a className="nav-item" data-route="messages" href="#/messages"><Icon name="mail" />Messages<span className="count" id="msg-count" /></a>
          <a className="nav-item" data-route="templates" href="#/templates"><Icon name="layout" />Templates<span className="count" id="count-templates" /></a>
          <a className="nav-item" data-route="payments" href="#/payments"><Icon name="money" />Payments<span className="count" id="count-due" /></a>
          <a className="nav-item" data-route="plans" href="#/plans"><Icon name="tag" />Plans &amp; pricing</a>
          <a className="nav-item" data-route="activity" href="#/activity"><Icon name="clock" />Activity</a>
        </nav>
        <div className="side-group ix-group" role="group" aria-labelledby="ix-head">
          <div className="side-label" id="ix-head">User interaction</div>
          <a className="nav-item" data-route="leads" href="#/leads"><Icon name="globe" />Leads<span className="count hot" id="count-leads" /></a>
          <a className="nav-item" data-route="signins" href="#/signins"><Icon name="cart" />Sign-ins<span className="count hot" id="count-signins" /></a>
        </div>
        <div className="side-foot">
          <a className="nav-item" data-route="emails" href="#/emails"><Icon name="send" />Email automation</a>
          <a className="nav-item" data-route="settings" href="#/settings"><Icon name="settings" />Settings</a>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <button className="top-icon menu-btn" type="button" aria-label="Open menu"><Icon name="menu" /></button>
          <label className="top-search"><Icon name="search" /><input id="top-search" type="search" placeholder="Search users, businesses, emails…" aria-label="Search users" /></label>
          <span className="demo-badge" title="Master dashboard data is kept in this browser for now">Saved in this browser</span>
          <a className="top-bell" href="#/payments" id="bell" aria-label="Unpaid invoices" title="Unpaid invoices"><Icon name="bell" /><span className="badge" id="bell-count" /></a>
          <div className="profile">
            <button className="profile-btn" type="button" id="profile-btn" aria-haspopup="menu" aria-expanded="false">
              <span className="profile-avatar"><span className="avatar">SA</span></span>
              <span className="profile-text"><b>Shopilier Admin</b><span>Owner · master admin</span></span>
              <Icon name="chevronDown" />
            </button>
            <div className="profile-menu" id="profile-menu" role="menu" hidden>
              <div className="profile-menu-head"><b>Shopilier Admin</b><span>Protected with Cloudflare Access</span></div>
              <a role="menuitem" href="#/settings"><Icon name="settings" />Settings</a>
              <a role="menuitem" href="/"><Icon name="external" />Public website</a>
              <a role="menuitem" href="/admin"><Icon name="store" />User dashboard</a>
            </div>
          </div>
        </header>
        <div className="scroll"><div id="view" /></div>
      </div>
    </div>
  );
}
