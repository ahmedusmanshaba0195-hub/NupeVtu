
import React, { useEffect, useState } from "react";
import {
  LayoutDashboard, Users, Receipt, Wallet,
  RefreshCw, LogOut, Search, ShieldCheck,
  Menu, X, Activity, Clock, CheckCircle
} from "lucide-react";

const API_URL = "https://nupevtu.onrender.com";

export default function AdminDashboard({ token, user, onLogout }) {
  const [tab, setTab] = useState("Dashboard");
  const [stats, setStats] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  const navigation = [
    { name: "Dashboard", icon: LayoutDashboard },
    { name: "Customers", icon: Users },
    { name: "Transactions", icon: Receipt }
  ];

  async function request(path) {
    const response = await fetch(`${API_URL}${path}`, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Unable to load information.");
    }

    return data;
  }

  async function loadDashboard() {
    setLoading(true);
    setError("");

    try {
      const data = await request("/api/admin/dashboard");
      setStats(data.dashboard);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadCustomers() {
    setLoading(true);
    setError("");

    try {
      const data = await request(
        `/api/admin/customers?search=${encodeURIComponent(search)}`
      );
      setCustomers(data.customers || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadTransactions() {
    setLoading(true);
    setError("");

    try {
      const data = await request("/api/admin/transactions");
      setTransactions(data.transactions || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (tab === "Dashboard") loadDashboard();
    if (tab === "Customers") loadCustomers();
    if (tab === "Transactions") loadTransactions();
  }, [tab, token]);

  function money(kobo) {
    return (Number(kobo || 0) / 100).toLocaleString("en-NG", {
      style: "currency",
      currency: "NGN"
    });
  }

  const styles = {
    page: {
      minHeight: "100vh",
      background: "#f4f7fb",
      fontFamily: "Arial, sans-serif",
      color: "#172b4d"
    },
    header: {
      background: "#102442",
      color: "white",
      padding: "17px 22px",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12
    },
    brand: {
      fontSize: 21,
      fontWeight: 800
    },
    layout: {
      display: "flex",
      minHeight: "calc(100vh - 60px)"
    },
    sidebar: {
      width: 230,
      background: "#fff",
      padding: 18,
      borderRight: "1px solid #e5eaf1",
      flexShrink: 0
    },
    content: {
      flex: 1,
      padding: 25,
      minWidth: 0
    },
    nav: {
      width: "100%",
      display: "flex",
      alignItems: "center",
      gap: 12,
      padding: 13,
      marginBottom: 7,
      border: 0,
      borderRadius: 9,
      background: "transparent",
      color: "#52627a",
      textAlign: "left",
      cursor: "pointer",
      fontWeight: 600
    },
    activeNav: {
      background: "#eaf1ff",
      color: "#2563eb"
    },
    grid: {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))",
      gap: 15,
      marginTop: 24
    },
    card: {
      background: "#fff",
      border: "1px solid #e7edf5",
      borderRadius: 13,
      padding: 20
    },
    value: {
      fontSize: 28,
      fontWeight: 800,
      marginTop: 12
    },
    tableWrap: {
      overflowX: "auto",
      background: "#fff",
      borderRadius: 12,
      border: "1px solid #e5eaf1",
      marginTop: 20
    },
    table: {
      width: "100%",
      borderCollapse: "collapse",
      minWidth: 650,
      textAlign: "left"
    },
    cell: {
      padding: 14,
      borderBottom: "1px solid #edf0f5",
      fontSize: 13
    },
    button: {
      border: 0,
      borderRadius: 8,
      padding: "10px 14px",
      background: "#2563eb",
      color: "white",
      fontWeight: 700,
      cursor: "pointer"
    }
  };

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div style={styles.brand}>
          Nupe<span style={{ color: "#60a5fa" }}>Vtu</span>
          <small style={{
            display: "block",
            fontSize: 10,
            color: "#b9c8dc",
            letterSpacing: 2
          }}>
            ADMINISTRATION
          </small>
        </div>

        <div style={{
          display: "flex",
          alignItems: "center",
          gap: 12
        }}>
          <span style={{ fontSize: 12 }}>
            {user?.role === "super_admin" ? "Super Admin" : "Administrator"}
          </span>

          <button
            onClick={onLogout}
            style={{
              ...styles.button,
              background: "#263e60"
            }}
          >
            <LogOut size={15} /> Logout
          </button>

          <button
            onClick={() => setMenuOpen(!menuOpen)}
            style={{
              ...styles.button,
              display: "none"
            }}
          >
            <Menu />
          </button>
        </div>
      </header>

      <div style={styles.layout}>
        <aside style={styles.sidebar}>
          <p style={{
            fontSize: 11,
            color: "#98a4b5",
            fontWeight: 700,
            letterSpacing: 1
          }}>
            MAIN MENU
          </p>

          {navigation.map(item => (
            <button
              key={item.name}
              onClick={() => {
                setTab(item.name);
                setMenuOpen(false);
              }}
              style={{
                ...styles.nav,
                ...(tab === item.name ? styles.activeNav : {})
              }}
            >
              <item.icon size={19} />
              {item.name}
            </button>
          ))}

          <div style={{
            marginTop: 35,
            padding: 13,
            background: "#f0f5ff",
            borderRadius: 10
          }}>
            <ShieldCheck color="#2563eb" size={22} />
            <p style={{ fontSize: 12, fontWeight: 700 }}>
              Secure Administration
            </p>
            <small style={{ color: "#64748b" }}>
              Logged in as {user?.fullName}
            </small>
          </div>
        </aside>

        <main style={styles.content}>
          <div style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap"
          }}>
            <div>
              <h1 style={{ margin: 0, fontSize: 25 }}>{tab}</h1>
              <p style={{ color: "#8491a5", fontSize: 13 }}>
                NupeVtu administration centre
              </p>
            </div>

            <button
              style={styles.button}
              onClick={() => {
                if (tab === "Dashboard") loadDashboard();
                if (tab === "Customers") loadCustomers();
                if (tab === "Transactions") loadTransactions();
              }}
            >
              <RefreshCw size={15} /> Refresh
            </button>
          </div>

          {error && (
            <div style={{
              background: "#fff0f0",
              color: "#b42318",
              padding: 14,
              borderRadius: 9,
              marginTop: 20
            }}>
              {error}
            </div>
          )}

          {loading && (
            <p style={{ padding: 20 }}>Loading information...</p>
          )}

          {!loading && tab === "Dashboard" && stats && (
            <>
              <div style={styles.grid}>
                {[
                  ["Total Customers", stats.totalCustomers, Users],
                  ["Active Customers", stats.activeCustomers, CheckCircle],
                  ["Administrators", stats.totalAdmins, ShieldCheck],
                  ["Total Transactions", stats.totalTransactions, Receipt],
                  ["Successful Transactions", stats.successfulTransactions, Activity],
                  ["Pending Transactions", stats.pendingTransactions, Clock]
                ].map(([label, value, Icon]) => (
                  <div style={styles.card} key={label}>
                    <Icon color="#2563eb" size={23} />
                    <p style={{
                      color: "#78869a",
                      fontSize: 13,
                      marginBottom: 0
                    }}>
                      {label}
                    </p>
                    <div style={styles.value}>
                      {Number(value || 0).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{
                ...styles.card,
                marginTop: 22
              }}>
                <h3>Welcome to NupeVtu Admin</h3>
                <p style={{ color: "#718096", fontSize: 14 }}>
                  Your administration dashboard is connected to the
                  NupeVtu backend. Use the menu to view customers and
                  transaction records.
                </p>
              </div>
            </>
          )}

          {!loading && tab === "Customers" && (
            <>
              <div style={{
                display: "flex",
                gap: 10,
                marginTop: 20
              }}>
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search name, email or phone..."
                  style={{
                    flex: 1,
                    minWidth: 0,
                    padding: 12,
                    border: "1px solid #dce3ed",
                    borderRadius: 8
                  }}
                />
                <button
                  style={styles.button}
                  onClick={loadCustomers}
                >
                  <Search size={15} /> Search
                </button>
              </div>

              <div style={styles.tableWrap}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      {["Customer", "Email", "Phone", "Wallet", "Status"].map(x => (
                        <th style={styles.cell} key={x}>{x}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map(customer => (
                      <tr key={customer._id}>
                        <td style={styles.cell}>{customer.fullName}</td>
                        <td style={styles.cell}>{customer.email}</td>
                        <td style={styles.cell}>{customer.phone}</td>
                        <td style={styles.cell}>
                          {money(customer.walletBalance * 100)}
                        </td>
                        <td style={styles.cell}>
                          {customer.isActive ? "Active" : "Inactive"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {customers.length === 0 && (
                  <p style={{ padding: 20 }}>No customers found.</p>
                )}
              </div>
            </>
          )}

          {!loading && tab === "Transactions" && (
            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    {["Reference", "Customer", "Type", "Amount", "Status", "Date"].map(x => (
                      <th style={styles.cell} key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {transactions.map(transaction => (
                    <tr key={transaction._id || transaction.reference}>
                      <td style={styles.cell}>{transaction.reference}</td>
                      <td style={styles.cell}>
                        {transaction.user?.fullName || "Unknown"}
                      </td>
                      <td style={styles.cell}>{transaction.type}</td>
                      <td style={styles.cell}>
                        {money(transaction.amountKobo)}
                      </td>
                      <td style={styles.cell}>{transaction.status}</td>
                      <td style={styles.cell}>
                        {transaction.createdAt
                          ? new Date(transaction.createdAt).toLocaleDateString()
                          : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {transactions.length === 0 && (
                <p style={{ padding: 20 }}>No transactions found.</p>
              )}
            </div>
          )}
        </main>
      </div>

      <style>{`
        @media(max-width:700px) {
          .admin-sidebar {
            display:none;
          }
        }
      `}</style>
    </div>
  );
}
