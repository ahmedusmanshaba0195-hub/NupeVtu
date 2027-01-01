
import React, { useEffect, useState } from "react";
import AdminDashboard from "./AdminDashboard";
import {
  Wifi, Smartphone, Tv, Zap, Wallet, History,
  Headphones, Menu, X, ChevronRight, ShieldCheck,
  Clock3, CheckCircle2, Bell, UserRound, Plus, LogOut
} from "lucide-react";

const API_URL = "https://nupevtu.onrender.com";

const services = [
  { name: "Buy Data", detail: "Instant data bundles", icon: Wifi, color: "blue" },
  { name: "Buy Airtime", detail: "Recharge any network", icon: Smartphone, color: "green" },
  { name: "Cable TV", detail: "Renew your subscription", icon: Tv, color: "purple" },
  { name: "Electricity", detail: "Pay utility bills", icon: Zap, color: "orange" }
];

async function apiRequest(path, options = {}, token = "") {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || data.error || "Request failed. Please try again.");
  }

  return data;
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem("nupevtu_token") || "");
  const [user, setUser] = useState(null);
  const [balance, setBalance] = useState(0);
  const [transactions, setTransactions] = useState([]);
  const [announcementQueue, setAnnouncementQueue] = useState([]);
  const [supportTickets, setSupportTickets] = useState([]);
  const [supportSubject, setSupportSubject] = useState("");
  const [supportMessage, setSupportMessage] = useState("");
  const [supportReplies, setSupportReplies] = useState({});
  const [supportSending, setSupportSending] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("Overview");
  const [dataNetwork, setDataNetwork] = useState("MTN");
  const [dataPlans, setDataPlans] = useState([]);
  const [selectedPlan, setSelectedPlan] = useState("");
  const [dataPhone, setDataPhone] = useState("");
  const [airtimeAmount, setAirtimeAmount] = useState("100");
  const [plansLoading, setPlansLoading] = useState(false);
  const [purchaseLoading, setPurchaseLoading] = useState(false);

  const [resetToken, setResetToken] = useState(() => new URLSearchParams(window.location.search).get("resetToken") || "");
  const [authMode, setAuthMode] = useState(() => new URLSearchParams(window.location.search).get("resetToken") ? "reset" : "login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(Boolean(token));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const navItems = [
    { name: "Overview", icon: Wallet },
    { name: "Buy Data", icon: Wifi },
    { name: "Buy Airtime", icon: Smartphone },
    { name: "Transactions", icon: History },
    { name: "Support", icon: Headphones }
  ];

  const formatMoney = (amount) =>
    Number(amount || 0).toLocaleString("en-NG", {
      style: "currency",
      currency: "NGN",
      minimumFractionDigits: 2
    });

  async function loadAccount(currentToken) {
    const [profileData, balanceData, transactionData] = await Promise.all([
      apiRequest("/api/user/profile", {}, currentToken),
      apiRequest("/api/wallet/balance", {}, currentToken),
      apiRequest("/api/wallet/transactions", {}, currentToken)
    ]);

    setUser(profileData.user || profileData);
    setBalance(
      balanceData.walletBalance ??
      balanceData.balance ??
      balanceData.user?.walletBalance ??
      0
    );
    setTransactions(transactionData.transactions || transactionData.data || []);
  }

  function announcementStorageKey() {
    const customerId = user?._id || user?.id || user?.email || "customer";
    return `nupevtu_dismissed_announcements_${customerId}`;
  }

  async function loadAnnouncements() {
    try {
      const result = await apiRequest("/api/announcements");
      const items = result.announcements || result.data || [];
      const dismissed = JSON.parse(localStorage.getItem(announcementStorageKey()) || "[]");
      const unseen = (Array.isArray(items) ? items : []).filter(
        (item) => item._id && !dismissed.includes(item._id)
      );
      setAnnouncementQueue(unseen);
    } catch (err) {
      console.error("Unable to load NupeVtu announcements:", err.message);
    }
  }

  function dismissAnnouncement() {
    const current = announcementQueue[0];
    if (!current) return;
    const key = announcementStorageKey();
    const dismissed = JSON.parse(localStorage.getItem(key) || "[]");
    if (!dismissed.includes(current._id)) {
      localStorage.setItem(key, JSON.stringify([...dismissed, current._id]));
    }
    setAnnouncementQueue((items) => items.slice(1));
  }

  useEffect(() => {
    if (token && user) loadAnnouncements();
  }, [token, user?._id, user?.id, user?.email]);

  useEffect(() => {
    if (activeTab !== "Buy Data" || !token) return;
    let active = true;
    setPlansLoading(true);
    setError("");
    apiRequest(`/api/vtu/plans?network=${encodeURIComponent(dataNetwork)}`)
      .then((result) => {
        if (!active) return;
        const plans = result.plans || [];
        setDataPlans(plans);
        setSelectedPlan(plans[0]?.providerPlanId || "");
      })
      .catch((err) => {
        if (active) {
          setDataPlans([]);
          setSelectedPlan("");
          setError(err.message);
        }
      })
      .finally(() => {
        if (active) setPlansLoading(false);
      });
    return () => { active = false; };
  }, [activeTab, dataNetwork, token]);

  useEffect(() => {
    if (!token) {
      setPageLoading(false);
      return;
    }

    let active = true;

    async function initialize() {
      try {
        await loadAccount(token);
      } catch (err) {
        if (active) {
          localStorage.removeItem("nupevtu_token");
          setToken("");
          setUser(null);
          setError("Your session has expired. Please log in again.");
        }
      } finally {
        if (active) setPageLoading(false);
      }
    }

    initialize();

    return () => {
      active = false;
    };
  }, [token]);

  async function handleAuth(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);

    try {
      const path = authMode === "login"
        ? "/api/auth/login"
        : "/api/auth/register";

      const payload = authMode === "login"
        ? { email, password }
        : { fullName, email, phone, password };

      const data = await apiRequest(path, {
        method: "POST",
        body: JSON.stringify(payload)
      });

      if (!data.token) {
        throw new Error("The server did not return a login token.");
      }

      localStorage.setItem("nupevtu_token", data.token);
      setUser(data.user || null);
      setToken(data.token);
      setNotice("Account authentication successful.");
      setPassword("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }


  async function handleForgotPassword(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const result = await apiRequest("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email })
      });
      setNotice(result.message || "If an account exists for that email, a reset link will be sent.");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const result = await apiRequest("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token: resetToken, password })
      });
      setNotice(result.message || "Password updated. You can now log in.");
      setPassword("");
      setResetToken("");
      window.history.replaceState({}, "", window.location.pathname);
      setAuthMode("login");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadCustomerSupport() {
    if (!token) return;
    try { const result = await apiRequest("/api/support/mine", {}, token); setSupportTickets(result.tickets || []); }
    catch (err) { setError(err.message); }
  }

  async function createSupportTicket(event) {
    event.preventDefault(); setSupportSending(true); setError(""); setNotice("");
    try {
      const result = await apiRequest("/api/support", { method: "POST", body: JSON.stringify({ subject: supportSubject, message: supportMessage }) }, token);
      setNotice(result.message || "Your support request was sent."); setSupportSubject(""); setSupportMessage(""); await loadCustomerSupport();
    } catch (err) { setError(err.message); } finally { setSupportSending(false); }
  }

  async function replyToSupport(ticket) {
    const message = String(supportReplies[ticket._id] || "").trim(); if (!message) return;
    setSupportSending(true); setError(""); setNotice("");
    try {
      const result = await apiRequest("/api/support/" + ticket._id + "/messages", { method: "POST", body: JSON.stringify({ message }) }, token);
      setNotice(result.message || "Your reply was sent."); setSupportReplies(current => ({ ...current, [ticket._id]: "" })); await loadCustomerSupport();
    } catch (err) { setError(err.message); } finally { setSupportSending(false); }
  }

  useEffect(() => {
    if (!token || activeTab !== "Support") return;
    loadCustomerSupport();
    const interval = window.setInterval(loadCustomerSupport, 15000);
    return () => window.clearInterval(interval);
  }, [token, activeTab]);
  async function submitDataPurchase(event) {
    event.preventDefault();
    if (!selectedPlan || !dataPhone.trim()) return setError("Choose a plan and enter the recipient phone number.");
    setPurchaseLoading(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest("/api/vtu/data/purchase", {
        method: "POST",
        body: JSON.stringify({
          network: dataNetwork,
          phone: dataPhone,
          planId: selectedPlan,
          idempotencyKey: crypto.randomUUID()
        })
      }, token);
      setNotice(result.message || "Data purchase submitted.");
      await loadAccount(token);
    } catch (err) {
      setError(err.message);
      await loadAccount(token).catch(() => {});
    } finally {
      setPurchaseLoading(false);
    }
  }

  async function submitAirtimePurchase(event) {
    event.preventDefault();
    setPurchaseLoading(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest("/api/vtu/airtime/purchase", {
        method: "POST",
        body: JSON.stringify({
          network: dataNetwork,
          phone: dataPhone,
          amount: Number(airtimeAmount),
          idempotencyKey: crypto.randomUUID()
        })
      }, token);
      setNotice(result.message || "Airtime purchase submitted.");
      await loadAccount(token);
    } catch (err) {
      setError(err.message);
      await loadAccount(token).catch(() => {});
    } finally {
      setPurchaseLoading(false);
    }
  }

  function logout() {
    localStorage.removeItem("nupevtu_token");
    setToken("");
    setUser(null);
    setBalance(0);
    setTransactions([]);
    setActiveTab("Overview");
    setNotice("");
    setError("");
    setAuthMode("login");
  }

  async function refreshAccount() {
    try {
      await Promise.all([loadAccount(token), loadAnnouncements()]);
      setNotice("Account information refreshed.");
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }

  if (pageLoading) {
    return (
      <div style={centerStyle}>
        <div style={authCardStyle}>
          <h2 style={{ color: "#2563eb" }}>NupeVtu</h2>
          <p>Loading your secure account...</p>
        </div>
      </div>
    );
  }

  if (!token || !user) {
    return (
      <div style={centerStyle}>
        <form onSubmit={authMode === "forgot" ? handleForgotPassword : authMode === "reset" ? handleResetPassword : handleAuth} style={authCardStyle}>
          <div style={logoStyle}>N</div>
          <h1 style={{ margin: "12px 0 5px", color: "#0b1f3a" }}>
            Nupe<span style={{ color: "#2563eb" }}>Vtu</span>
          </h1>
          <p style={{ color: "#718096", marginTop: 0 }}>
            {authMode === "login" ? "Welcome back! Log in to your account." : authMode === "register" ? "Create your NupeVtu customer account." : authMode === "forgot" ? "Enter your registered email to receive a secure reset link." : "Choose a new password for your account."}
          </p>

          {authMode === "register" && (
            <>
              <input
                style={fieldStyle}
                placeholder="Full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                minLength={2}
              />
              <input
                style={fieldStyle}
                placeholder="Phone number"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </>
          )}

          {authMode !== "reset" && <input
            style={fieldStyle}
            type="email"
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />}

          {(authMode === "login" || authMode === "register" || authMode === "reset") && <input
            style={fieldStyle}
            type="password"
            placeholder="Password (minimum 8 characters)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
          />}

          {error && <p style={errorStyle}>{error}</p>}
          {notice && <p style={successStyle}>{notice}</p>}

          <button type="submit" disabled={loading} style={submitStyle}>
            {loading
              ? "Please wait..."
              : authMode === "login" ? "Log In" : authMode === "register" ? "Create Account" : authMode === "forgot" ? "Send Reset Link" : "Update Password"}
          </button>

          {authMode === "login" && <p style={{ margin: "14px 0 0", fontSize: 13 }}>
            <button type="button" onClick={() => { setAuthMode("forgot"); setError(""); setNotice(""); }} style={switchStyle}>Forgot Password?</button>
          </p>}
          {authMode !== "reset" && <p style={{ color: "#718096", fontSize: 13, marginTop: 20 }}>
            {authMode === "login" || authMode === "forgot" ? "Don't have an account?" : "Already have an account?"}{" "}
            <button type="button" onClick={() => { setAuthMode(authMode === "register" ? "login" : "register"); setError(""); setNotice(""); }} style={switchStyle}>
              {authMode === "register" ? "Log In" : "Register"}
            </button>
          </p>}
          {(authMode === "forgot" || authMode === "reset") && <p style={{ color: "#718096", fontSize: 13, marginTop: 12 }}>
            <button type="button" onClick={() => { setAuthMode("login"); setError(""); setNotice(""); setPassword(""); setResetToken(""); window.history.replaceState({}, "", window.location.pathname); }} style={switchStyle}>Back to Log In</button>
          </p>}

          <p style={{ color: "#9aa5b4", fontSize: 11 }}>
            Your account is protected with secure authentication.
          </p>
        </form>
      </div>
    );
  }

  // ADMIN AND SUPER ADMIN DASHBOARD
  if (user.role === "admin" || user.role === "super_admin") {
    return (
      <AdminDashboard
        token={token}
        user={user}
        onLogout={logout}
      />
    );
  }

  // CUSTOMER DASHBOARD
  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#home">
          <span className="brand-mark">N</span>
          <span>Nupe<span className="brand-accent">Vtu</span></span>
        </a>

        <nav className="desktop-nav">
          {navItems.map((item) => (
            <button
              key={item.name}
              className={`nav-link ${activeTab === item.name ? "active" : ""}`}
              onClick={() => setActiveTab(item.name)}
            >
              <item.icon size={17} /> {item.name}
            </button>
          ))}
        </nav>

        <div className="top-actions">
          <button className="icon-button" onClick={refreshAccount} title="Refresh account">
            <Bell size={19} />
          </button>
          <button className="profile-button" onClick={logout}>
            <span className="avatar"><UserRound size={17} /></span>
            <span className="profile-name">Log Out</span>
            <LogOut size={15} />
          </button>
          <button
            className="icon-button mobile-menu-button"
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
          <button onClick={logout}><LogOut size={18} /> Log Out</button>
        </div>
      )}

      {announcementQueue.length > 0 && (
        <div role="dialog" aria-modal="true" aria-labelledby="announcement-title" style={{
          position: "fixed", inset: 0, zIndex: 10000, background: "rgba(8, 20, 40, 0.68)",
          display: "flex", alignItems: "center", justifyContent: "center", padding: 20
        }}>
          <section style={{
            position: "relative", width: "100%", maxWidth: 460, background: "#ffffff",
            borderRadius: 18, padding: 24, boxShadow: "0 20px 60px rgba(0,0,0,.25)",
            color: "#14243a"
          }}>
            <button type="button" onClick={dismissAnnouncement} aria-label="Close announcement" style={{
              position: "absolute", top: 12, right: 12, border: 0, background: "#eef2f7",
              borderRadius: 999, width: 34, height: 34, cursor: "pointer", fontSize: 20
            }}>×</button>
            <p style={{ margin: "0 0 8px", color: "#2563eb", fontSize: 12, fontWeight: 800, letterSpacing: 1 }}>NUPEVTU ANNOUNCEMENT</p>
            <h2 id="announcement-title" style={{ margin: "0 34px 12px 0", fontSize: 22 }}>{announcementQueue[0].title}</h2>
            <p style={{ margin: "0 0 22px", whiteSpace: "pre-wrap", lineHeight: 1.7 }}>{announcementQueue[0].message}</p>
            <button type="button" onClick={dismissAnnouncement} style={{
              width: "100%", border: 0, borderRadius: 10, padding: "13px 18px",
              background: "#2563eb", color: "#fff", fontWeight: 700, cursor: "pointer"
            }}>Got it</button>
          </section>
        </div>
      )}

      <main className="main-content" id="home">
        <section className="welcome-row">
          <div>
            <p className="eyebrow">CUSTOMER DASHBOARD</p>
            <h1>Welcome, {user.fullName || "Customer"} 👋</h1>
            <p className="welcome-subtitle">
              Your one-stop platform for fast and reliable digital services.
            </p>
          </div>
          <div className="secure-label">
            <ShieldCheck size={16} /> Secure account
          </div>
        </section>

        {error && <p style={errorStyle}>{error}</p>}
        {notice && <p style={successStyle}>{notice}</p>}

        <section className="balance-card">
          <div className="balance-card-top">
            <div>
              <p className="balance-label">Available wallet balance</p>
              <h2>{formatMoney(balance)}</h2>
              <p className="balance-note">Your live NupeVtu wallet balance.</p>
            </div>
            <div className="wallet-symbol"><Wallet size={25} /></div>
          </div>
          <div className="balance-actions">
            <button
              className="primary-button"
              onClick={() => setNotice("Wallet funding will be connected to Paystack next.")}
            >
              <Plus size={18} /> Fund Wallet
            </button>
            <button
              className="light-button"
              onClick={() => setActiveTab("Transactions")}
            >
              <History size={17} /> View Transactions
            </button>
          </div>
        </section>

        {activeTab === "Overview" && (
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
                  onClick={() => ["Buy Data", "Buy Airtime"].includes(service.name) ? setActiveTab(service.name) : setNotice(`${service.name} will be connected next.`)}
                >
                  <span className={`service-icon ${service.color}`}>
                    <service.icon size={23} />
                  </span>
                  <span className="service-text">
                    <strong>{service.name}</strong>
                    <small>{service.detail}</small>
                  </span>
                  <ChevronRight className="service-arrow" size={19} />
                </button>
              ))}
            </div>
          </section>
        )}

        {activeTab === "Buy Airtime" && (
          <section className="section-block data-purchase-panel">
            <div className="section-heading"><div><p className="eyebrow">GEODNATECH AIRTIME</p><h2>Buy Airtime</h2></div></div>
            <form className="data-purchase-form" onSubmit={submitAirtimePurchase}>
              <label>Network<select value={dataNetwork} onChange={(e) => setDataNetwork(e.target.value)}><option>MTN</option><option>GLO</option><option>9MOBILE</option><option>AIRTEL</option></select></label>
              <label>Recipient phone number<input type="tel" inputMode="numeric" placeholder="08012345678" value={dataPhone} onChange={(e) => setDataPhone(e.target.value)} required /></label>
              <label>Airtime amount (₦50 – ₦50,000)<input type="number" min="50" max="50000" step="1" value={airtimeAmount} onChange={(e) => setAirtimeAmount(e.target.value)} required /></label>
              <div className="data-plan-summary"><span>Amount customer receives</span><strong>₦{Number(airtimeAmount || 0).toLocaleString("en-NG")}</strong><span>Wallet charge (15% markup)</span><b>₦{Math.ceil(Number(airtimeAmount || 0) * 1.15).toLocaleString("en-NG")}</b></div>
              <button className="primary-button data-buy-button" type="submit" disabled={purchaseLoading}>{purchaseLoading ? "Submitting order..." : "Buy Airtime Now"}</button>
              <p className="data-safety-note">If an order is pending, check Transactions before trying again.</p>
            </form>
          </section>
        )}

        {activeTab === "Buy Data" && (
          <section className="section-block data-purchase-panel">
            <div className="section-heading">
              <div>
                <p className="eyebrow">GEODNATECH DATA CATALOGUE</p>
                <h2>Buy Data Bundle</h2>
                <p className="section-hint">{dataPlans.length} available plans for {dataNetwork}</p>
              </div>
            </div>
            <form className="data-purchase-form" onSubmit={submitDataPurchase}>
              <label>Network
                <select value={dataNetwork} onChange={(e) => setDataNetwork(e.target.value)}>
                  <option>MTN</option><option>GLO</option><option>9MOBILE</option><option>AIRTEL</option>
                </select>
              </label>
              <label>Recipient phone number
                <input type="tel" inputMode="numeric" placeholder="08012345678" value={dataPhone} onChange={(e) => setDataPhone(e.target.value)} required />
              </label>
              <label>Choose data plan
                <select value={selectedPlan} onChange={(e) => setSelectedPlan(e.target.value)} disabled={plansLoading || !dataPlans.length}>
                  <option value="">{plansLoading ? "Loading all plans..." : dataPlans.length ? "Select a data plan" : "No plans loaded — catalogue import required"}</option>
                  {dataPlans.map((plan) => (
                    <option key={plan.providerPlanId} value={plan.providerPlanId}>
                      {plan.planType} | {plan.dataSize} | {plan.validity} | {formatMoney(plan.sellingPrice)}
                    </option>
                  ))}
                </select>
              </label>
              {plansLoading && <p className="data-safety-note">Loading available plans…</p>}
              {!plansLoading && dataPlans.length === 0 && <p className="data-safety-note">The data catalogue has not yet been imported into the live database.</p>}
              {selectedPlan && dataPlans.find((plan) => plan.providerPlanId === selectedPlan) && (
                <div className="data-plan-summary">
                  <strong>{dataPlans.find((plan) => plan.providerPlanId === selectedPlan).dataSize}</strong>
                  <span>{dataPlans.find((plan) => plan.providerPlanId === selectedPlan).planType} · {dataPlans.find((plan) => plan.providerPlanId === selectedPlan).validity}</span>
                  <b>{formatMoney(dataPlans.find((plan) => plan.providerPlanId === selectedPlan).sellingPrice)}</b>
                </div>
              )}
              <button className="primary-button data-buy-button" type="submit" disabled={purchaseLoading || plansLoading || !dataPlans.length || !selectedPlan}>
                {purchaseLoading ? "Submitting order..." : "Buy Data Now"}
              </button>
              <p className="data-safety-note">If an order is pending, check Transactions before submitting again.</p>
            </form>
          </section>
        )}

        <section className="section-block activity-section">
          <div className="section-heading">
            <div>
              <p className="eyebrow">YOUR ACCOUNT</p>
              <h2>
                {activeTab === "Transactions"
                  ? "Transactions"
                  : activeTab === "Support"
                    ? "Support centre"
                    : "Recent Activity"}
              </h2>
            </div>
            <button className="text-button" onClick={refreshAccount}>
              Refresh <ChevronRight size={16} />
            </button>
          </div>

          {activeTab === "Support" ? (
            <div style={{ display: "grid", gap: 16 }}>
              <form onSubmit={createSupportTicket} style={{ background: "#fff", border: "1px solid #e5eaf1", borderRadius: 14, padding: 16, display: "grid", gap: 10 }}>
                <strong>Send a message to support</strong>
                <input value={supportSubject} onChange={e => setSupportSubject(e.target.value)} placeholder="What do you need help with?" minLength={3} maxLength={120} required style={fieldStyle} />
                <textarea value={supportMessage} onChange={e => setSupportMessage(e.target.value)} placeholder="Describe your issue..." minLength={5} maxLength={3000} required rows={4} style={{ ...fieldStyle, resize: "vertical" }} />
                <button className="primary-button" type="submit" disabled={supportSending}>{supportSending ? "Sending..." : "Send to Support"}</button>
              </form>
              <div style={{ display: "grid", gap: 12 }}>
                {supportTickets.map(ticket => (
                  <article key={ticket._id} style={{ background: "#fff", border: "1px solid #e5eaf1", borderRadius: 14, padding: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                      <strong>{ticket.subject}</strong><small style={{ color: "#2563eb", textTransform: "capitalize" }}>{String(ticket.status || "open").replace("_", " ")}</small>
                    </div>
                    <div style={{ display: "grid", gap: 10, margin: "14px 0" }}>
                      {(ticket.messages?.length ? ticket.messages : [{ message: ticket.message, senderRole: "customer", createdAt: ticket.createdAt }]).map((item, index) => (
                        <div key={item._id || index} style={{ justifySelf: item.senderRole === "customer" ? "end" : "start", maxWidth: "90%", background: item.senderRole === "customer" ? "#eaf2ff" : "#f1f5f9", borderRadius: 12, padding: 12 }}>
                          <small style={{ display: "block", fontWeight: 700, marginBottom: 4 }}>{item.senderRole === "customer" ? "You" : "NupeVtu Support"}</small>
                          <span style={{ whiteSpace: "pre-wrap" }}>{item.message}</span>
                          <small style={{ display: "block", marginTop: 6, color: "#64748b" }}>{item.createdAt ? new Date(item.createdAt).toLocaleString("en-NG") : ""}</small>
                        </div>
                      ))}
                    </div>
                    <textarea rows={2} value={supportReplies[ticket._id] || ""} onChange={e => setSupportReplies(v => ({ ...v, [ticket._id]: e.target.value }))} placeholder="Write a reply..." style={{ ...fieldStyle, resize: "vertical" }} />
                    <button className="primary-button" type="button" disabled={supportSending || !String(supportReplies[ticket._id] || "").trim()} onClick={() => replyToSupport(ticket)}>Send Reply</button>
                  </article>
                ))}
                {!supportTickets.length && <div className="empty-state"><span className="empty-icon"><Headphones size={24} /></span><strong>No support messages yet</strong><p>Send a message above and our team will reply here.</p></div>}
              </div>
            </div>
          ) : transactions.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon"><History size={24} /></span>
              <strong>No transactions yet</strong>
              <p>Your account transactions will appear here when you start using NupeVtu.</p>
            </div>
          ) : (
            <div className="activity-list">
              {transactions.map((item) => (
                <div className="activity-item" key={item._id || item.reference}>
                  <span className="activity-icon"><CheckCircle2 size={19} /></span>
                  <div className="activity-description">
                    <strong>{item.description || item.type || "Transaction"}</strong>
                    <small>{item.status || "Pending"}</small>
                  </div>
                  <div className="activity-amount">
                    <strong>{formatMoney((item.amountKobo || 0) / 100)}</strong>
                    <small>
                      {item.createdAt
                        ? new Date(item.createdAt).toLocaleDateString()
                        : ""}
                    </small>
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

const centerStyle = {
  minHeight: "100vh",
  background: "#f5f7fb",
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  padding: 20,
  fontFamily: '"DM Sans", sans-serif'
};

const authCardStyle = {
  width: "100%",
  maxWidth: 420,
  padding: 30,
  background: "#fff",
  border: "1px solid #e8edf4",
  borderRadius: 20,
  boxShadow: "0 15px 40px rgba(16,42,75,.08)",
  textAlign: "center"
};

const logoStyle = {
  width: 48,
  height: 48,
  margin: "0 auto",
  display: "grid",
  placeItems: "center",
  color: "#fff",
  background: "linear-gradient(145deg,#2563eb,#10b981)",
  borderRadius: 13,
  fontSize: 25,
  fontWeight: 800
};

const fieldStyle = {
  width: "100%",
  padding: "14px",
  marginTop: 12,
  border: "1px solid #dfe6ef",
  borderRadius: 10,
  fontSize: 14,
  outline: "none",
  background: "#fff",
  color: "#14243a",
  boxSizing: "border-box"
};

const submitStyle = {
  width: "100%",
  padding: 14,
  marginTop: 18,
  border: 0,
  borderRadius: 10,
  background: "#2563eb",
  color: "#fff",
  fontSize: 14,
  fontWeight: 700,
  cursor: "pointer"
};

const switchStyle = {
  border: 0,
  background: "transparent",
  color: "#2563eb",
  fontWeight: 700,
  cursor: "pointer"
};

const errorStyle = {
  padding: 12,
  color: "#b42318",
  background: "#fef3f2",
  borderRadius: 9,
  fontSize: 13
};

const successStyle = {
  padding: 12,
  color: "#067647",
  background: "#ecfdf3",
  borderRadius: 9,
  fontSize: 13
};
