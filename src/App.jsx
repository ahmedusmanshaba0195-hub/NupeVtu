import React, { useState } from "react";
import {
  Wifi,
  Smartphone,
  Tv,
  Zap,
  Wallet,
  ArrowDownToLine,
  History,
  Headphones,
  Menu,
  X,
  ChevronRight,
  ShieldCheck,
  Clock3,
  CheckCircle2,
  Bell,
  UserRound,
  LogOut,
  Plus,
} from "lucide-react";

const services = [
  { name: "Buy Data", detail: "Instant data bundles", icon: Wifi, color: "blue" },
  { name: "Buy Airtime", detail: "Recharge any network", icon: Smartphone, color: "green" },
  { name: "Cable TV", detail: "Renew your subscription", icon: Tv, color: "purple" },
  { name: "Electricity", detail: "Pay utility bills", icon: Zap, color: "orange" },
];

const activities = [
  { title: "Welcome to NupeVtu", detail: "Your account is ready to set up", amount: "₦0.00", date: "Just now", icon: CheckCircle2 },
];

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("Overview");

  const navItems = [
    { name: "Overview", icon: Wallet },
    { name: "Transactions", icon: History },
    { name: "Support", icon: Headphones },
  ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#home" aria-label="NupeVtu home">
          <span className="brand-mark">N</span>
          <span>Nupe<span className="brand-accent">Vtu</span></span>
        </a>

        <nav className="desktop-nav" aria-label="Main navigation">
          {navItems.map((item) => (
            <button
              key={item.name}
              className={`nav-link ${activeTab === item.name ? "active" : ""}`}
              onClick={() => setActiveTab(item.name)}
            >
              <item.icon size={17} />
              {item.name}
            </button>
          ))}
        </nav>

        <div className="top-actions">
          <button className="icon-button notification-button" aria-label="Notifications">
            <Bell size={19} />
            <span className="notification-dot" />
          </button>
          <button className="profile-button">
            <span className="avatar"><UserRound size={17} /></span>
            <span className="profile-name">My Account</span>
          </button>
          <button
            className="icon-button mobile-menu-button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>

      {menuOpen && (
        <div className="mobile-menu">
          {navItems.map((item) => (
            <button
              key={item.name}
              className={activeTab === item.name ? "active" : ""}
              onClick={() => {
                setActiveTab(item.name);
                setMenuOpen(false);
              }}
            >
              <item.icon size={18} /> {item.name}
            </button>
          ))}
        </div>
      )}

      <main className="main-content" id="home">
        <section className="welcome-row">
          <div>
            <p className="eyebrow">CUSTOMER DASHBOARD</p>
            <h1>Welcome to NupeVtu <span>👋</span></h1>
            <p className="welcome-subtitle">Your one-stop platform for fast and reliable digital services.</p>
          </div>
          <div className="secure-label"><ShieldCheck size={16} /> Secure account</div>
        </section>

        <section className="balance-card">
          <div className="balance-card-top">
            <div>
              <p className="balance-label">Available wallet balance</p>
              <h2>₦0.00</h2>
              <p className="balance-note">Your wallet balance will appear here.</p>
            </div>
            <div className="wallet-symbol"><Wallet size={25} /></div>
          </div>
          <div className="balance-actions">
            <button className="primary-button" onClick={() => alert("Wallet funding will be connected after backend and Paystack setup.")}>
              <Plus size={18} /> Fund Wallet
            </button>
            <button className="light-button" onClick={() => setActiveTab("Transactions")}>
              <History size={17} /> View Transactions
            </button>
          </div>
        </section>

        <section className="section-block">
          <div className="section-heading">
            <div>
              <p className="eyebrow">QUICK ACCESS</p>
              <h2>Our Services</h2>
            </div>
            <span className="section-hint">Choose a service to get started</span>
          </div>

          <div className="service-grid">
            {services.map((service) => (
              <button
                className="service-card"
                key={service.name}
                onClick={() => alert(`${service.name} will be activated when the VTU backend is connected.`)}
              >
                <span className={`service-icon ${service.color}`}><service.icon size={23} /></span>
                <span className="service-text">
                  <strong>{service.name}</strong>
                  <small>{service.detail}</small>
                </span>
                <ChevronRight className="service-arrow" size={19} />
              </button>
            ))}
          </div>
        </section>

        <section className="section-block activity-section">
          <div className="section-heading">
            <div>
              <p className="eyebrow">YOUR ACCOUNT</p>
              <h2>{activeTab === "Transactions" ? "Transactions" : activeTab === "Support" ? "Support centre" : "Recent Activity"}</h2>
            </div>
            <button className="text-button" onClick={() => setActiveTab("Transactions")}>View all <ChevronRight size={16} /></button>
          </div>

          {activeTab === "Support" ? (
            <div className="empty-state">
              <span className="empty-icon"><Headphones size={24} /></span>
              <strong>We're here to help</strong>
              <p>Customer support will be available here once support channels are configured.</p>
            </div>
          ) : (
            <div className="activity-list">
              {activities.map((activity) => (
                <div className="activity-item" key={activity.title}>
                  <span className="activity-icon"><activity.icon size={19} /></span>
                  <div className="activity-description">
                    <strong>{activity.title}</strong>
                    <small>{activity.detail}</small>
                  </div>
                  <div className="activity-amount">
                    <strong>{activity.amount}</strong>
                    <small>{activity.date}</small>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="info-strip">
          <div><ShieldCheck size={20} /><span><strong>Safe transactions</strong><small>Account security comes first</small></span></div>
          <div><Clock3 size={20} /><span><strong>Fast service</strong><small>Designed for quick delivery</small></span></div>
          <div><Headphones size={20} /><span><strong>Customer care</strong><small>Help when you need it</small></span></div>
        </section>
      </main>

      <footer className="footer">
        <span>© {new Date().getFullYear()} NupeVtu. All rights reserved.</span>
        <span>Fast • Simple • Reliable</span>
      </footer>
    </div>
  );
}
