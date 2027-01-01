import React, { useEffect, useState } from "react";
import {
  LayoutDashboard, Users, Receipt, RefreshCw, LogOut, Search,
  ShieldCheck, Activity, Clock, CheckCircle, UserPlus, UserCog, PlugZap,
  Wallet, ShoppingBag, Headset, Megaphone, BarChart3, Settings, Bell
} from "lucide-react";

const API_URL = "https://nupevtu.onrender.com";
const PERMISSIONS = [
  ["customers.read", "View customers"],
  ["customers.manage", "Manage customers"],
  ["transactions.read", "View transactions"],
  ["wallets.manage", "Manage wallets"],
  ["providers.manage", "Manage API providers"],
  ["plans.manage", "Manage data plans"],
  ["orders.manage", "Manage orders"],
  ["support.manage", "Manage support"],
  ["announcements.manage", "Manage announcements"],
  ["reports.read", "View reports"],
  ["settings.manage", "Manage settings"]
];

export default function AdminDashboard({ token, user, onLogout }) {
  const [tab, setTab] = useState("Dashboard");
  const [stats, setStats] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [staff, setStaff] = useState([]);
  const [providers, setProviders] = useState([]);
  const [orders, setOrders] = useState([]);
  const [investigationOrder, setInvestigationOrder] = useState(null);
  const [wallets, setWallets] = useState([]);
  const [walletAdjustments, setWalletAdjustments] = useState([]);
  const [walletTarget, setWalletTarget] = useState("");
  const [walletAmount, setWalletAmount] = useState("");
  const [walletDirection, setWalletDirection] = useState("credit");
  const [walletReason, setWalletReason] = useState("");
  const [supportTickets, setSupportTickets] = useState([]);
  const [supportDrafts, setSupportDrafts] = useState({});
  const [announcements, setAnnouncements] = useState([]);
  const [announcementForm, setAnnouncementForm] = useState({ title: "", message: "", audience: "all" });
  const [reports, setReports] = useState(null);
  const [settings, setSettings] = useState({ maintenanceMode: false, newRegistrations: true, supportEmail: "" });

  const [geoStatus, setGeoStatus] = useState(null);
  const [planFile, setPlanFile] = useState(null);
  const [planImporting, setPlanImporting] = useState(false);
  const [providerForm, setProviderForm] = useState({ name: "", code: "", baseUrl: "", services: ["airtime", "data"], priority: 10, notes: "" });
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", password: "", permissions: [] });
  const isSuperAdmin = user?.role === "super_admin";

  async function request(path, options = {}) {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {})
      }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Unable to complete request.");
    return data;
  }

  async function loadDashboard() {
    setLoading(true); setError("");
    try { const data = await request("/api/admin/dashboard"); setStats(data.dashboard); }
    catch (e) { setError(e.message); } finally { setLoading(false); }
  }
  async function loadCustomers() {
    setLoading(true); setError("");
    try {
      const data = await request(`/api/admin/customers?search=${encodeURIComponent(search)}`);
      setCustomers(data.customers || []);
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }
  async function loadTransactions() {
    setLoading(true); setError("");
    try { const data = await request("/api/admin/transactions"); setTransactions(data.transactions || []); }
    catch (e) { setError(e.message); } finally { setLoading(false); }
  }
  async function changeCustomerStatus(customer) {
    setError(""); setNotice("");
    try {
      const data = await request(`/api/admin/customers/${customer._id}/status`, {
        method: "PATCH", body: JSON.stringify({ isActive: !customer.isActive })
      });
      setNotice(data.message || "Customer status updated."); await loadCustomers();
    } catch (e) { setError(e.message); }
  }

  async function loadProviders() {
    setLoading(true); setError("");
    try { const [data, status] = await Promise.all([request("/api/admin/providers"), request("/api/admin/geodnatech-status")]); setProviders(data.providers || []); setGeoStatus(status); }
    catch (e) { setError(e.message); } finally { setLoading(false); }
  }
  async function createProvider(event) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const data = await request("/api/admin/providers", { method: "POST", body: JSON.stringify(providerForm) });
      setNotice(data.message || "Provider saved.");
      setProviderForm({ name: "", code: "", baseUrl: "", services: ["airtime", "data"], priority: 10, notes: "" });
      await loadProviders();
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  }
  function toggleProviderService(service) {
    setProviderForm(current => ({ ...current, services: current.services.includes(service) ? current.services.filter(x => x !== service) : [...current.services, service] }));
  }
  async function disableProvider(provider) {
    setError(""); setNotice("");
    try {
      const data = await request(`/api/admin/providers/${provider._id}/status`, { method: "PATCH", body: JSON.stringify({ isActive: false }) });
      setNotice(data.message || "Provider disabled."); await loadProviders();
    } catch (e) { setError(e.message); }
  }

  async function importDataPlans() {
    if (!planFile) { setError("Choose the NupeVtu data-plan CSV file first."); return; }
    setPlanImporting(true); setError(""); setNotice("");
    try {
      const raw = (await planFile.text()).replace(/^\uFEFF/, "").trim();
      // Parse quoted CSV fields correctly; plan descriptions can contain commas.
      function parseCsvLine(line) {
        const cells = [];
        let value = "";
        let quoted = false;
        for (let i = 0; i < line.length; i += 1) {
          const char = line[i];
          if (char === '"' && quoted && line[i + 1] === '"') {
            value += '"';
            i += 1;
          } else if (char === '"') {
            quoted = !quoted;
          } else if (char === "," && !quoted) {
            cells.push(value);
            value = "";
          } else {
            value += char;
          }
        }
        cells.push(value);
        if (quoted) throw new Error("The CSV contains an unfinished quoted field.");
        return cells;
      }
      const lines = raw.split(/\r?\n/).filter(line => line.trim());
      const headers = parseCsvLine(lines.shift()).map(x => x.trim());
      const index = key => headers.indexOf(key);
      const required = ["providerPlanId","network","providerNetworkId","planType","dataSize","validity","supplierCost","sellingPrice"];
      if (required.some(key => index(key) < 0)) throw new Error("This is not the NupeVtu GeoNatech plan CSV.");
      const plans = lines.map((line, rowIndex) => {
        const cells = parseCsvLine(line);
        if (cells.length !== headers.length) {
          throw new Error(`CSV row ${rowIndex + 2} has ${cells.length} columns; expected ${headers.length}. Check the file formatting.`);
        }
        return Object.fromEntries(required.map(key => [key, key === "providerNetworkId" || key === "supplierCost" || key === "sellingPrice" ? Number(String(cells[index(key)]).trim()) : String(cells[index(key)] || "").trim()]));
      });
      if (!plans.length || plans.length > 500) throw new Error("The CSV must contain between 1 and 500 plans.");
      const data = await request("/api/admin/data-plans/import", { method: "POST", body: JSON.stringify({ plans }) });
      setNotice(`Catalogue synced: ${data.received} plans active, ${data.deactivated || 0} old plans deactivated. Customers will no longer see plans removed from this file.`);
      setPlanFile(null);
    } catch (e) { setError(e.message); }
    finally { setPlanImporting(false); }
  }

  async function loadOrders() {
    setLoading(true); setError("");
    try { const data = await request("/api/admin/orders"); setOrders(data.orders || []); }
    catch (e) { setError(e.message); } finally { setLoading(false); }
  }
  async function loadWallets() {
    setLoading(true); setError("");
    try { const data = await request("/api/admin/wallets"); setWallets(data.customers || []); setWalletAdjustments(data.adjustments || []); }
    catch (e) { setError(e.message); } finally { setLoading(false); }
  }
  async function loadSupport(silent = false) {
    if (!silent) setLoading(true);
    if (!silent) setError("");
    try { const data = await request("/api/admin/support"); setSupportTickets(data.tickets || []); }
    catch (e) { if (!silent) setError(e.message); } finally { if (!silent) setLoading(false); }
  }
  async function loadAnnouncements() {
    setLoading(true); setError("");
    try { const data = await request("/api/admin/announcements"); setAnnouncements(data.announcements || []); }
    catch (e) { setError(e.message); } finally { setLoading(false); }
  }
  async function loadReports() {
    setLoading(true); setError("");
    try { setReports(await request("/api/admin/reports")); }
    catch (e) { setError(e.message); } finally { setLoading(false); }
  }
  async function loadSettings() {
    setLoading(true); setError("");
    try { const data = await request("/api/admin/settings"); setSettings(data.settings); }
    catch (e) { setError(e.message); } finally { setLoading(false); }
  }
  async function adjustWallet(event) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const data = await request(`/api/admin/wallets/${walletTarget}/adjust`, {
        method: "POST", body: JSON.stringify({ amount: Number(walletAmount), direction: walletDirection, reason: walletReason })
      });
      setNotice(data.message || "Wallet updated.");
      setWalletAmount(""); setWalletReason(""); await loadWallets();
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  }
  async function updateSupport(ticket) {
    setError(""); setNotice("");
    const draft = supportDrafts[ticket._id] || {};
    try {
      if (String(draft.reply || "").trim()) {
        const replyResult = await request("/api/admin/support/" + ticket._id + "/messages", { method: "POST", body: JSON.stringify({ message: draft.reply.trim() }) });
        setNotice(replyResult.message || "Reply sent to customer.");
      }
      if (draft.status && draft.status !== ticket.status) await request("/api/admin/support/" + ticket._id, { method: "PATCH", body: JSON.stringify({ status: draft.status }) });
      setSupportDrafts(current => ({ ...current, [ticket._id]: { ...current[ticket._id], reply: "" } }));
      if (!draft.reply && (!draft.status || draft.status === ticket.status)) setNotice("No changes to save.");
      await loadSupport();
    } catch (e) { setError(e.message); }
  }
  async function createAnnouncement(event) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const data = await request("/api/admin/announcements", { method: "POST", body: JSON.stringify(announcementForm) });
      setNotice(data.message || "Announcement published.");
      setAnnouncementForm({ title: "", message: "", audience: "all" }); await loadAnnouncements();
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  }
  async function toggleAnnouncement(item) {
    setError(""); setNotice("");
    try {
      const data = await request(`/api/admin/announcements/${item._id}`, { method: "PATCH", body: JSON.stringify({ isActive: !item.isActive }) });
      setNotice(data.message || "Announcement updated."); await loadAnnouncements();
    } catch (e) { setError(e.message); }
  }
  async function saveSettings(event) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const data = await request("/api/admin/settings", { method: "PATCH", body: JSON.stringify(settings) });
      setSettings(data.settings); setNotice(data.message || "Settings saved.");
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  }

  async function loadStaff() {
    setLoading(true); setError("");
    try { const data = await request("/api/admin/staff"); setStaff(data.staff || []); }
    catch (e) { setError(e.message); } finally { setLoading(false); }
  }

  useEffect(() => {
    if (tab === "Dashboard") loadDashboard();
    if (tab === "Customers") loadCustomers();
    if (tab === "Transactions") loadTransactions();
    if (tab === "Staff") loadStaff();
    if (tab === "API Providers") loadProviders();
    if (tab === "Orders") loadOrders();
    if (tab === "Wallets") loadWallets();
    if (tab === "Support") loadSupport();
    if (tab === "Announcements") loadAnnouncements();
    if (tab === "Reports") loadReports();
    if (tab === "Settings") loadSettings();
  }, [tab, token]);

  useEffect(() => {
    if (tab !== "Support") return;
    const interval = window.setInterval(() => loadSupport(true), 15000);
    return () => window.clearInterval(interval);
  }, [tab, token]);

  function money(kobo) {
    return (Number(kobo || 0) / 100).toLocaleString("en-NG", { style: "currency", currency: "NGN" });
  }
  function togglePermission(permission) {
    setForm(current => ({
      ...current,
      permissions: current.permissions.includes(permission)
        ? current.permissions.filter(item => item !== permission)
        : [...current.permissions, permission]
    }));
  }
  async function createStaff(event) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const data = await request("/api/admin/staff", {
        method: "POST", body: JSON.stringify(form)
      });
      setNotice(data.message || "Staff account created.");
      setForm({ fullName: "", email: "", phone: "", password: "", permissions: [] });
      await loadStaff();
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  }
  async function changeStaffStatus(member) {
    setError(""); setNotice("");
    try {
      const data = await request(`/api/admin/staff/${member._id}/status`, {
        method: "PATCH", body: JSON.stringify({ isActive: !member.isActive })
      });
      setNotice(data.message || "Staff status updated.");
      await loadStaff();
    } catch (e) { setError(e.message); }
  }

  const nav = [
    ["Dashboard", LayoutDashboard], ["Customers", Users],
    ["Transactions", Receipt], ["Orders", ShoppingBag], ["Wallets", Wallet],
    ["Data Plans", Activity], ["API Providers", PlugZap], ["Support", Headset],
    ["Announcements", Megaphone], ["Reports", BarChart3], ["Staff", UserCog], ["Settings", Settings]
  ];
  const button = { border: 0, borderRadius: 8, padding: "10px 14px", background: "#2563eb", color: "#fff", fontWeight: 700, cursor: "pointer" };
  const card = { background: "#fff", border: "1px solid #e7edf5", borderRadius: 13, padding: 18 };
  const cell = { padding: 13, borderBottom: "1px solid #edf0f5", fontSize: 13, textAlign: "left" };
  const tableWrap = { overflowX: "auto", background: "#fff", borderRadius: 12, border: "1px solid #e5eaf1", marginTop: 18 };

  async function refresh() {
    if (tab === "Dashboard") return loadDashboard();
    if (tab === "Customers") return loadCustomers();
    if (tab === "Transactions") return loadTransactions();
    if (tab === "Staff") return loadStaff();
    if (tab === "API Providers") return loadProviders();
    if (tab === "Orders") return loadOrders();
    if (tab === "Wallets") return loadWallets();
    if (tab === "Support") return loadSupport();
    if (tab === "Announcements") return loadAnnouncements();
    if (tab === "Reports") return loadReports();
    if (tab === "Settings") return loadSettings();
  }

  return (
    <div style={{ minHeight: "100vh", background: "#f4f7fb", color: "#172b4d", fontFamily: "Arial,sans-serif" }}>
      <header style={{ background: "#102442", color: "#fff", padding: "16px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div style={{ fontSize: 21, fontWeight: 800 }}>Nupe<span style={{ color: "#60a5fa" }}>Vtu</span><small style={{ display: "block", fontSize: 10, color: "#b9c8dc", letterSpacing: 2 }}>ADMINISTRATION</small></div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 12 }}>
          {isSuperAdmin ? "Super Admin" : "Administrator"}
          <button onClick={onLogout} style={{ ...button, background: "#263e60" }}><LogOut size={14} /> Logout</button>
        </div>
      </header>

      <div className="nupe-admin-layout" style={{ display: "flex", minHeight: "calc(100vh - 60px)" }}>
        <aside style={{ width: 220, flexShrink: 0, background: "#fff", padding: 16, borderRight: "1px solid #e5eaf1" }}>
          <p style={{ fontSize: 11, color: "#98a4b5", fontWeight: 700, letterSpacing: 1 }}>MAIN MENU</p>
          {nav.map(([name, Icon]) => (
            <button key={name} onClick={() => setTab(name)} style={{ width: "100%", display: "flex", alignItems: "center", gap: 11, padding: 12, marginBottom: 6, border: 0, borderRadius: 9, background: tab === name ? "#eaf1ff" : "transparent", color: tab === name ? "#2563eb" : "#52627a", textAlign: "left", cursor: "pointer", fontWeight: 600 }}>
              <Icon size={18} /> {name}
            </button>
          ))}
          <div style={{ marginTop: 28, padding: 13, background: "#f0f5ff", borderRadius: 10 }}>
            <ShieldCheck color="#2563eb" size={22} /><p style={{ fontSize: 12, fontWeight: 700 }}>Secure Administration</p><small style={{ color: "#64748b" }}>{user?.fullName}</small>
          </div>
        </aside>

        <main style={{ flex: 1, minWidth: 0, padding: "22px clamp(14px,3vw,28px)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <div><h1 style={{ margin: 0, fontSize: 25 }}>{tab}</h1><p style={{ color: "#8491a5", fontSize: 13 }}>NupeVtu administration centre</p></div>
            <button style={button} onClick={refresh}><RefreshCw size={14} /> Refresh</button>
          </div>

          {error && <div style={{ background: "#fff0f0", color: "#b42318", padding: 13, borderRadius: 9, marginTop: 16 }}>{error}</div>}
          {notice && <div style={{ background: "#ecfdf3", color: "#067647", padding: 13, borderRadius: 9, marginTop: 16 }}>{notice}</div>}
          {loading && <p style={{ padding: 20 }}>Loading information...</p>}

          {!loading && tab === "Dashboard" && stats && <>
            {isSuperAdmin && <section style={{ ...card, marginTop: 22, padding: 20, background: "linear-gradient(135deg,#102442 0%,#1d3d67 100%)", color: "#fff", border: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <div><div style={{ fontSize: 11, letterSpacing: 1.5, color: "#b8c9df", fontWeight: 800 }}>FINANCIAL OVERVIEW</div><h2 style={{ margin: "7px 0 3px", fontSize: 21 }}>Wallet & business performance</h2><p style={{ margin: 0, color: "#c8d5e5", fontSize: 12 }}>Live figures calculated from recorded customer wallets and successful transactions.</p></div>
                <span style={{ fontSize: 11, padding: "7px 10px", borderRadius: 20, background: "rgba(255,255,255,.12)" }}>SUPER ADMIN · READ ONLY</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12, marginTop: 20 }}>
                {[
                  ["Total wallet remaining", money(Number(stats.totalWalletBalance || 0) * 100), "Combined balance owed to customers", Wallet],
                  ["Successful airtime & data sales", money(Number(stats.successfulServiceSalesNaira || 0) * 100), (stats.successfulServiceOrders || 0) + " completed orders", Receipt],
                  ["Recorded data gross profit", money(Number(stats.recordedDataGrossProfitNaira || 0) * 100), "Data sales less saved GeoNatech cost", BarChart3],
                  ["Pending service orders", money(Number(stats.pendingServiceValueNaira || 0) * 100), (stats.pendingServiceOrders || 0) + " orders awaiting final status", Clock]
                ].map(([label, value, hint, Icon]) => <div key={label} style={{ background: "rgba(255,255,255,.09)", border: "1px solid rgba(255,255,255,.13)", borderRadius: 11, padding: 15, minWidth: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, color: "#d2deed", fontSize: 12 }}><span>{label}</span><Icon size={17}/></div>
                  <div style={{ fontSize: 22, fontWeight: 800, margin: "12px 0 5px", overflowWrap: "anywhere" }}>{value}</div>
                  <small style={{ color: "#bdcce0" }}>{hint}</small>
                </div>)}
              </div>
              <div style={{ display: "flex", gap: 9, flexWrap: "wrap", marginTop: 17 }}>
                <button onClick={() => setTab("Wallets")} style={{ ...button, background: "#fff", color: "#163354" }}> <Wallet size={15}/> View customer wallets</button>
                <button onClick={() => setTab("Reports")} style={{ ...button, background: "rgba(255,255,255,.13)", border: "1px solid rgba(255,255,255,.25)" }}><BarChart3 size={15}/> Open financial reports</button>
                <button onClick={() => setTab("Transactions")} style={{ ...button, background: "rgba(255,255,255,.13)", border: "1px solid rgba(255,255,255,.25)" }}><Receipt size={15}/> View transactions</button>
              </div>
              <p style={{ color: "#c2d0e1", fontSize: 11, margin: "14px 0 0" }}>Profit is currently calculated only for successful data orders with a saved supplier cost. Airtime and other services are excluded until their actual supplier costs are recorded. This is gross margin, not net profit.</p>
            </section>}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 14, marginTop: 16 }}>
              {[
                ["Total Customers", stats.totalCustomers, Users], ["Active Customers", stats.activeCustomers, CheckCircle],
                ["Administrators", stats.totalAdmins, ShieldCheck], ["Total Transactions", stats.totalTransactions, Receipt],
                ["Successful Transactions", stats.successfulTransactions, Activity], ["Pending Transactions", stats.pendingTransactions, Clock]
              ].map(([label, value, Icon]) => <div key={label} style={card}><Icon color="#2563eb" size={22} /><p style={{ color: "#78869a", fontSize: 13, marginBottom: 0 }}>{label}</p><div style={{ fontSize: 27, fontWeight: 800, marginTop: 10 }}>{Number(value || 0).toLocaleString()}</div></div>)}
            </div>
          </>}

          {!loading && tab === "Customers" && <>
            <div style={{ display: "flex", gap: 9, marginTop: 18 }}>
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, email or phone..." style={{ flex: 1, minWidth: 0, padding: 12, border: "1px solid #dce3ed", borderRadius: 8 }} />
              <button style={button} onClick={loadCustomers}><Search size={14} /> Search</button>
            </div>
            <div style={tableWrap}><table style={{ width: "100%", minWidth: 620, borderCollapse: "collapse" }}><thead><tr>{["Customer", "Email", "Phone", "Wallet", "Status", "Action"].map(x => <th key={x} style={cell}>{x}</th>)}</tr></thead><tbody>{customers.map(c => <tr key={c._id}><td style={cell}>{c.fullName}</td><td style={cell}>{c.email}</td><td style={cell}>{c.phone}</td><td style={cell}>{money(c.walletBalance * 100)}</td><td style={cell}>{c.isActive ? "Active" : "Suspended"}</td><td style={cell}><button style={{...button,background:c.isActive?"#b42318":"#067647"}} onClick={() => changeCustomerStatus(c)}>{c.isActive ? "Suspend" : "Activate"}</button></td></tr>)}</tbody></table>{!customers.length && <p style={{ padding: 18 }}>No customers found.</p>}</div>
          </>}

          {!loading && tab === "Transactions" && <div style={tableWrap}><table style={{ width: "100%", minWidth: 650, borderCollapse: "collapse" }}><thead><tr>{["Reference", "Customer", "Type", "Amount", "Status", "Date"].map(x => <th key={x} style={cell}>{x}</th>)}</tr></thead><tbody>{transactions.map(t => <tr key={t._id || t.reference}><td style={cell}>{t.reference}</td><td style={cell}>{t.user?.fullName || "Unknown"}</td><td style={cell}>{t.type}</td><td style={cell}>{money(t.amountKobo)}</td><td style={cell}>{t.status}</td><td style={cell}>{t.createdAt ? new Date(t.createdAt).toLocaleDateString() : "-"}</td></tr>)}</tbody></table>{!transactions.length && <p style={{ padding: 18 }}>No transactions found.</p>}</div>}

          {!loading && tab === "Data Plans" && (
            <div style={{ ...card, marginTop: 18, maxWidth: 760 }}>
              <h3 style={{ marginTop: 0 }}>Import SwiftData-based GeoNatech plans</h3>
              <p style={{ color: "#64748b", fontSize: 13, lineHeight: 1.6 }}>
                Upload the latest NupeVtu GeoNatech CSV. Plans in the file are added or updated; plans omitted from it are deactivated. Network IDs and the agreed 15% markup are validated before saving.
              </p>
              <input type="file" accept=".csv,text/csv" onChange={e => setPlanFile(e.target.files?.[0] || null)} style={{ display: "block", margin: "16px 0" }} />
              {planFile && <p style={{ fontSize: 13 }}>Selected: {planFile.name}</p>}
              <button style={button} disabled={!planFile || planImporting} onClick={importDataPlans}>
                {planImporting ? "Importing plan catalogue..." : "Import / Update Data Plans"}
              </button>
              <p style={{ color: "#64748b", fontSize: 12, marginTop: 14 }}>This changes NupeVtu MongoDB only. It does not modify SwiftData NG.</p>
            </div>
          )}

          {!loading && tab === "API Providers" && <>
            <div style={{ ...card, marginTop: 18, borderLeft: "4px solid #2563eb" }}>
              <h3 style={{ marginTop: 0 }}>GeoNatech connection setup</h3>
              <p style={{ color: "#64748b", fontSize: 13 }}>The API key is read only from the Render backend environment. It is never displayed in this portal.</p>
              <p style={{ fontWeight: 700, color: geoStatus?.apiKeyConfigured ? "#067647" : "#b54708" }}>{geoStatus?.apiKeyConfigured ? "API key detected in backend" : "API key not configured yet"}</p>
              <p style={{ fontSize: 13, color: "#64748b" }}>{geoStatus?.message || "Unable to check provider configuration."}</p>
              <p style={{ fontSize: 12, color: "#64748b" }}>Network IDs: MTN 1 · GLO 2 · 9MOBILE 3 · AIRTEL 4</p>
            </div>
            <div style={{ ...card, marginTop: 18 }}>
              <h3 style={{ marginTop: 0 }}>Register an API provider</h3>
              <p style={{ color: "#718096", fontSize: 13 }}>Save provider details and the services it supports. Providers remain disabled until credentials and a live connection are securely configured and verified.</p>
              <form onSubmit={createProvider} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 12 }}>
                <input required placeholder="Provider name (e.g. Databills)" value={providerForm.name} onChange={e => setProviderForm({ ...providerForm, name: e.target.value })} style={inputStyle} />
                <input required placeholder="Unique code (e.g. databills)" value={providerForm.code} onChange={e => setProviderForm({ ...providerForm, code: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "") })} style={inputStyle} />
                <input required type="url" placeholder="HTTPS API base URL" value={providerForm.baseUrl} onChange={e => setProviderForm({ ...providerForm, baseUrl: e.target.value })} style={inputStyle} />
                <input type="number" min="1" max="999" placeholder="Priority (1 is highest)" value={providerForm.priority} onChange={e => setProviderForm({ ...providerForm, priority: Number(e.target.value) })} style={inputStyle} />
                <textarea placeholder="Notes (optional)" value={providerForm.notes} onChange={e => setProviderForm({ ...providerForm, notes: e.target.value })} style={{ ...inputStyle, minHeight: 70 }} />
                <div style={{ gridColumn: "1 / -1" }}><strong style={{ fontSize: 13 }}>Supported services</strong><div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 10 }}>{[["airtime","Airtime"],["data","Data"],["cable_tv","Cable TV"],["electricity","Electricity"],["exam_pins","Exam PINs"]].map(([key,label]) => <label key={key} style={{ fontSize: 13, display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={providerForm.services.includes(key)} onChange={() => toggleProviderService(key)} />{label}</label>)}</div></div>
                <div style={{ gridColumn: "1 / -1" }}><button disabled={saving} style={{ ...button, opacity: saving ? .6 : 1 }}>{saving ? "Saving..." : "Save API provider"}</button></div>
              </form>
            </div>
            <div style={tableWrap}><table style={{ width: "100%", minWidth: 700, borderCollapse: "collapse" }}><thead><tr>{["Provider","Code","API URL","Services","Priority","Connection","Status","Action"].map(x => <th key={x} style={cell}>{x}</th>)}</tr></thead><tbody>{providers.map(provider => <tr key={provider._id}><td style={cell}>{provider.name}</td><td style={cell}>{provider.code}</td><td style={{ ...cell, maxWidth: 220, overflowWrap: "anywhere" }}>{provider.baseUrl}</td><td style={cell}>{(provider.services || []).join(", ") || "None"}</td><td style={cell}>{provider.priority}</td><td style={cell}>{provider.credentialsConfigured ? "Credentials configured" : "Not configured"}</td><td style={cell}>{provider.isActive ? "Active" : "Disabled"}</td><td style={cell}><button style={{ ...button, background: "#b42318" }} onClick={() => disableProvider(provider)} disabled={!provider.isActive}>Disable</button></td></tr>)}</tbody></table>{!providers.length && <p style={{ padding: 18 }}>No API providers registered yet.</p>}</div>
          </>}

          {!loading && tab === "Orders" && <>
            <div style={{ ...card, marginTop: 18 }}>
              <h3 style={{ marginTop: 0 }}>Order investigation</h3>
              <p style={{ color: "#64748b", fontSize: 13, marginBottom: 0 }}>Select an order to inspect its supplier, provider reference, response message, HTTP status and saved API response. Never share provider credentials with customers.</p>
            </div>
            <div style={tableWrap}>
              <table style={{ width: "100%", minWidth: 850, borderCollapse: "collapse" }}><thead><tr>{["Reference","Customer","Service","Description","Amount","Status","Date","Investigation"].map(x => <th key={x} style={cell}>{x}</th>)}</tr></thead>
                <tbody>{orders.map(o => <tr key={o._id}><td style={cell}>{o.reference}</td><td style={cell}>{o.user?.fullName || "Unknown"}</td><td style={cell}>{o.type}</td><td style={cell}>{o.description || "-"}</td><td style={cell}>{money(o.amountKobo)}</td><td style={cell}>{o.status}</td><td style={cell}>{o.createdAt ? new Date(o.createdAt).toLocaleString() : "-"}</td><td style={cell}><button style={{ ...button, padding: "7px 10px" }} onClick={() => setInvestigationOrder(investigationOrder?._id === o._id ? null : o)}>{investigationOrder?._id === o._id ? "Close" : "Investigate"}</button></td></tr>)}</tbody>
              </table>{!orders.length && <p style={{ padding: 18 }}>No service orders found.</p>}
            </div>
            {investigationOrder && (() => {
              const o = orders.find(item => item._id === investigationOrder._id) || investigationOrder;
              const m = o.metadata || {};
              const outcome = String(m.providerOutcome || "not_recorded").toLowerCase();
              const diagnosis = outcome === "success" ? "Supplier reported success. If the customer did not receive the service, verify delivery with the supplier using its reference." : outcome === "failed" ? "Supplier reported a failure. Check the supplier message and confirm the wallet refund." : outcome === "unknown" ? "The supplier result is uncertain. Do not retry or refund until the supplier confirms whether it processed the order." : "No supplier outcome was saved. Check server logs and contact the provider with the order reference.";
              return <div style={{ ...card, marginTop: 18 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}><h3 style={{ marginTop: 0 }}>Investigation: {o.reference}</h3><strong>{String(o.status || "").toUpperCase()}</strong></div>
                <p><b>Customer:</b> {o.user?.fullName || "Unknown"} · {o.user?.phone || o.user?.email || ""}</p>
                <p><b>Provider:</b> {m.provider || "Not recorded"} · <b>Provider outcome:</b> {outcome}</p>
                <p><b>Provider reference:</b> {o.providerReference || "Not returned / not recorded"}</p>
                <p><b>Provider HTTP status:</b> {m.providerHttpStatus ?? "Not recorded"}</p>
                <p><b>Provider message:</b> {m.providerMessage || "No message returned"}</p>
                <p><b>Network / phone:</b> {m.network || "-"} / {m.phone || "-"}</p>
                <div style={{ background: "#f0f5ff", padding: 13, borderRadius: 9, marginTop: 12 }}><b>Investigation guidance</b><p style={{ marginBottom: 0 }}>{diagnosis}</p></div>
                <h4>Supplier API response (saved when available)</h4>
                <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 320, overflow: "auto", background: "#101828", color: "#e6edf5", padding: 14, borderRadius: 9, fontSize: 12 }}>{m.providerRawResponse || "No raw supplier response was saved for this order. Older orders may not contain this information."}</pre>
                <small style={{ color: "#64748b" }}>The supplier response helps identify the source of a problem, but an HTTP success alone does not prove that the customer's service was delivered.</small>
              </div>;
            })()}
          </>}

          {!loading && tab === "Wallets" && <>
            <div style={{ ...card, marginTop: 18 }}>
              <h3 style={{ marginTop: 0 }}>Customer wallet balances</h3>
              {isSuperAdmin ? <form onSubmit={adjustWallet} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 10 }}>
                <select required value={walletTarget} onChange={e => setWalletTarget(e.target.value)} style={inputStyle}><option value="">Choose customer</option>{wallets.map(w => <option key={w._id} value={w._id}>{w.fullName} · {w.phone}</option>)}</select>
                <select value={walletDirection} onChange={e => setWalletDirection(e.target.value)} style={inputStyle}><option value="credit">Credit wallet</option><option value="debit">Debit wallet</option></select>
                <input required type="number" min="1" max="1000000" step="1" value={walletAmount} onChange={e => setWalletAmount(e.target.value)} placeholder="Amount in ₦" style={inputStyle}/>
                <input required minLength={5} maxLength={300} value={walletReason} onChange={e => setWalletReason(e.target.value)} placeholder="Reason for adjustment" style={inputStyle}/>
                <button disabled={saving || !walletTarget} style={button}>{saving ? "Saving..." : "Apply wallet adjustment"}</button>
              </form> : <p style={{ color: "#64748b", fontSize: 13 }}>Only the Super Admin can make wallet adjustments. Your role can view balances if permission is enabled.</p>}
            </div>
            <div style={tableWrap}><table style={{ width: "100%", minWidth: 620, borderCollapse: "collapse" }}><thead><tr>{["Customer","Email","Phone","Wallet balance","Status"].map(x => <th key={x} style={cell}>{x}</th>)}</tr></thead><tbody>{wallets.map(w => <tr key={w._id}><td style={cell}>{w.fullName}</td><td style={cell}>{w.email}</td><td style={cell}>{w.phone}</td><td style={cell}>{money(w.walletBalance * 100)}</td><td style={cell}>{w.isActive ? "Active" : "Suspended"}</td></tr>)}</tbody></table></div>
            <h3 style={{ marginTop: 22 }}>Wallet adjustment audit history</h3>
            <div style={tableWrap}><table style={{ width: "100%", minWidth: 700, borderCollapse: "collapse" }}><thead><tr>{["Customer","Action","Amount","Before","After","Reason","Admin","Date"].map(x => <th key={x} style={cell}>{x}</th>)}</tr></thead><tbody>{walletAdjustments.map(a => <tr key={a._id}><td style={cell}>{a.user?.fullName || "Customer"}</td><td style={cell}>{a.direction}</td><td style={cell}>{a.amount.toLocaleString("en-NG",{style:"currency",currency:"NGN"})}</td><td style={cell}>{a.balanceBefore.toLocaleString("en-NG",{style:"currency",currency:"NGN"})}</td><td style={cell}>{a.balanceAfter.toLocaleString("en-NG",{style:"currency",currency:"NGN"})}</td><td style={cell}>{a.reason}</td><td style={cell}>{a.admin?.fullName || "-"}</td><td style={cell}>{new Date(a.createdAt).toLocaleString()}</td></tr>)}</tbody></table>{!walletAdjustments.length && <p style={{ padding: 18 }}>No manual wallet adjustments recorded.</p>}</div>
          </>}

          {!loading && tab === "Support" && <div style={{ display: "grid", gap: 14 }}>
            {supportTickets.map(t => <section key={t._id} style={{ ...card }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <div><strong>{t.subject}</strong><p style={{ margin: "5px 0", fontSize: 13 }}>{t.user?.fullName || "Customer"} · {t.user?.email || ""}</p></div>
                <select value={supportDrafts[t._id]?.status ?? t.status} onChange={e => setSupportDrafts(v => ({...v,[t._id]:{...v[t._id],status:e.target.value}}))} style={inputStyle}>{["open","in_progress","resolved","closed"].map(s => <option key={s} value={s}>{s.replace("_"," ")}</option>)}</select>
              </div>
              <div style={{ display: "grid", gap: 9, margin: "14px 0" }}>
                {(t.messages?.length ? t.messages : [{ message: t.message, senderRole: "customer", createdAt: t.createdAt }]).map((m, i) => <div key={m._id || i} style={{ justifySelf: m.senderRole === "customer" ? "start" : "end", maxWidth: "90%", background: m.senderRole === "customer" ? "#f1f5f9" : "#eaf2ff", padding: 12, borderRadius: 10 }}>
                  <strong style={{ display: "block", fontSize: 12, marginBottom: 4 }}>{m.senderRole === "customer" ? (t.user?.fullName || "Customer") : "Support team"}</strong>
                  <span style={{ whiteSpace: "pre-wrap" }}>{m.message}</span>
                  <small style={{ display: "block", color: "#64748b", marginTop: 5 }}>{m.createdAt ? new Date(m.createdAt).toLocaleString("en-NG") : ""}</small>
                </div>)}
              </div>
              <textarea value={supportDrafts[t._id]?.reply ?? ""} onChange={e => setSupportDrafts(v => ({...v,[t._id]:{...v[t._id],reply:e.target.value}}))} placeholder="Write a reply to this customer..." style={{...inputStyle,minHeight:75}}/>
              <button style={button} onClick={() => updateSupport(t)}>Send reply / Save status</button>
            </section>)}
            {!supportTickets.length && <p style={{ padding: 18 }}>No customer support tickets yet.</p>}
          </div>}

          {!loading && tab === "Announcements" && <>
            <div style={{ ...card, marginTop: 18 }}><h3 style={{ marginTop: 0 }}>Publish an announcement</h3>
              <form onSubmit={createAnnouncement} style={{ display: "grid", gap: 10 }}>
                <input required minLength={3} maxLength={140} value={announcementForm.title} onChange={e => setAnnouncementForm(v => ({...v,title:e.target.value}))} placeholder="Announcement title" style={inputStyle}/>
                <textarea required minLength={3} maxLength={4000} value={announcementForm.message} onChange={e => setAnnouncementForm(v => ({...v,message:e.target.value}))} placeholder="Write announcement for customers" style={{...inputStyle,minHeight:110}}/>
                <select value={announcementForm.audience} onChange={e => setAnnouncementForm(v => ({...v,audience:e.target.value}))} style={inputStyle}><option value="all">All visitors</option><option value="customers">Customers</option></select>
                <button disabled={saving} style={button}>{saving ? "Publishing..." : "Publish announcement"}</button>
              </form>
            </div>
            <div style={tableWrap}><table style={{ width: "100%", minWidth: 650, borderCollapse: "collapse" }}><thead><tr>{["Title","Message","Audience","Status","Date","Action"].map(x => <th key={x} style={cell}>{x}</th>)}</tr></thead><tbody>{announcements.map(a => <tr key={a._id}><td style={cell}>{a.title}</td><td style={cell}>{a.message}</td><td style={cell}>{a.audience}</td><td style={cell}>{a.isActive ? "Published" : "Hidden"}</td><td style={cell}>{new Date(a.createdAt).toLocaleDateString()}</td><td style={cell}><button style={{...button,background:a.isActive?"#b42318":"#067647"}} onClick={() => toggleAnnouncement(a)}>{a.isActive ? "Hide" : "Publish"}</button></td></tr>)}</tbody></table>{!announcements.length && <p style={{ padding: 18 }}>No announcements created yet.</p>}</div>
          </>}

          {!loading && tab === "Reports" && reports && <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12, marginTop: 18 }}>
              <div style={card}><small>Customer wallet balances</small><h2>{Number(reports.walletTotals.customerWalletBalance || 0).toLocaleString("en-NG",{style:"currency",currency:"NGN"})}</h2></div>
              <div style={card}><small>Customers included</small><h2>{reports.walletTotals.customers || 0}</h2></div>
              <div style={card}><small>Report generated</small><h3>{new Date(reports.generatedAt).toLocaleString()}</h3></div>
            </div>
            <h3>Transactions by status</h3><div style={tableWrap}><table style={{width:"100%",borderCollapse:"collapse"}}><thead><tr>{["Status","Count","Amount"].map(x=><th key={x} style={cell}>{x}</th>)}</tr></thead><tbody>{reports.byStatus.map(x=><tr key={x._id}><td style={cell}>{x._id}</td><td style={cell}>{x.count}</td><td style={cell}>{money(x.amountKobo)}</td></tr>)}</tbody></table></div>
            <h3>Transactions by service</h3><div style={tableWrap}><table style={{width:"100%",borderCollapse:"collapse"}}><thead><tr>{["Service","Count","Amount"].map(x=><th key={x} style={cell}>{x}</th>)}</tr></thead><tbody>{reports.byType.map(x=><tr key={x._id}><td style={cell}>{x._id}</td><td style={cell}>{x.count}</td><td style={cell}>{money(x.amountKobo)}</td></tr>)}</tbody></table></div>
            <h3>Daily activity (last 30 days)</h3><div style={tableWrap}><table style={{width:"100%",borderCollapse:"collapse"}}><thead><tr>{["Date","Transactions","Amount"].map(x=><th key={x} style={cell}>{x}</th>)}</tr></thead><tbody>{reports.daily.map(x=><tr key={x._id}><td style={cell}>{x._id}</td><td style={cell}>{x.count}</td><td style={cell}>{money(x.amountKobo)}</td></tr>)}</tbody></table>{!reports.daily.length && <p style={{padding:18}}>No activity in the last 30 days.</p>}</div>
          </>}

          {!loading && tab === "Settings" && <div style={{...card,marginTop:18,maxWidth:700}}>
            <h3 style={{marginTop:0}}>Platform settings</h3>
            {isSuperAdmin ? <form onSubmit={saveSettings} style={{display:"grid",gap:16}}>
              <label style={{display:"flex",gap:10,alignItems:"center"}}><input type="checkbox" checked={settings.maintenanceMode} onChange={e=>setSettings(v=>({...v,maintenanceMode:e.target.checked}))}/> Maintenance mode (setting is saved; customer-facing enforcement must be wired separately)</label>
              <label style={{display:"flex",gap:10,alignItems:"center"}}><input type="checkbox" checked={settings.newRegistrations} onChange={e=>setSettings(v=>({...v,newRegistrations:e.target.checked}))}/> Allow new customer registrations</label>
              <label>Support email<input type="email" value={settings.supportEmail || ""} onChange={e=>setSettings(v=>({...v,supportEmail:e.target.value}))} placeholder="support@example.com" style={{...inputStyle,marginTop:6}}/></label>
              <button disabled={saving} style={button}>{saving ? "Saving..." : "Save settings"}</button>
            </form> : <p>Only the Super Admin can view or change platform settings.</p>}
          </div>}
          {!loading && tab === "Staff" && <>
            <div style={{ ...card, marginTop: 18 }}>
              <h3 style={{ marginTop: 0 }}>Staff accounts</h3>
              <p style={{ color: "#718096", fontSize: 13 }}>Create administrator accounts and control whether existing staff accounts are active.</p>
              {isSuperAdmin ? <form onSubmit={createStaff} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 12 }}>
                <input required placeholder="Staff full name" value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} style={inputStyle} />
                <input required type="email" placeholder="Staff email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} style={inputStyle} />
                <input required placeholder="Phone number" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} style={inputStyle} />
                <input required type="password" minLength={12} placeholder="Temporary password (12+ characters)" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} style={inputStyle} />
                <div style={{ gridColumn: "1 / -1" }}><strong style={{ fontSize: 13 }}>Permissions</strong><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 9, marginTop: 10 }}>{PERMISSIONS.map(([key, label]) => <label key={key} style={{ fontSize: 13, display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={form.permissions.includes(key)} onChange={() => togglePermission(key)} />{label}</label>)}</div></div>
                <div style={{ gridColumn: "1 / -1" }}><button disabled={saving} style={{ ...button, opacity: saving ? .6 : 1 }}><UserPlus size={15} /> {saving ? "Creating..." : "Create staff account"}</button></div>
              </form> : <p style={{ color: "#64748b", fontSize: 13 }}>Only the Super Admin can create staff accounts or change staff access.</p>}
            </div>
            <div style={tableWrap}><table style={{ width: "100%", minWidth: 650, borderCollapse: "collapse" }}><thead><tr>{["Staff member", "Email", "Phone", "Permissions", "Status", "Action"].map(x => <th key={x} style={cell}>{x}</th>)}</tr></thead><tbody>{staff.map(member => <tr key={member._id}><td style={cell}>{member.fullName}</td><td style={cell}>{member.email}</td><td style={cell}>{member.phone}</td><td style={cell}>{(member.permissions || []).length}</td><td style={cell}>{member.isActive ? "Active" : "Suspended"}</td><td style={cell}>{isSuperAdmin && <button style={{ ...button, background: member.isActive ? "#b42318" : "#067647" }} onClick={() => changeStaffStatus(member)}>{member.isActive ? "Suspend" : "Activate"}</button>}</td></tr>)}</tbody></table>{!staff.length && <p style={{ padding: 18 }}>No staff accounts have been created yet.</p>}</div>
          </>}
        </main>
      </div>
      <style>{`@media(max-width:700px){.nupe-admin-layout{display:block!important}.nupe-admin-layout aside{width:auto!important;border-right:0!important;border-bottom:1px solid #e5eaf1;display:flex;flex-wrap:wrap;gap:5px}.nupe-admin-layout aside>p,.nupe-admin-layout aside>div{display:none}.nupe-admin-layout aside button{width:auto!important;flex:1;justify-content:center;font-size:12px;padding:10px 7px!important}}`}</style>
    </div>
  );
}

const inputStyle = { width: "100%", boxSizing: "border-box", padding: 12, border: "1px solid #dce3ed", borderRadius: 8 };
