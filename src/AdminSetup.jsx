
import { useState } from "react";

const API_URL = "https://nupevtu.onrender.com";

export default function AdminSetup() {
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    setupSecret: ""
  });

  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  function updateField(event) {
    setForm({
      ...form,
      [event.target.name]: event.target.value
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/admin/setup`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(form)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Setup failed.");
      }

      setMessage(
        "Super Admin account created successfully. Keep your login details safe."
      );

      setForm({
        fullName: "",
        email: "",
        phone: "",
        password: "",
        setupSecret: ""
      });

    } catch (error) {
      setMessage(error.message || "Unable to connect to the server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="admin-setup-page">
      <form className="admin-setup-card" onSubmit={handleSubmit}>
        <h1>NupeVtu</h1>
        <h2>Create Super Admin</h2>
        <p>Create the first administrator account.</p>

        <input
          name="fullName"
          placeholder="Full name"
          value={form.fullName}
          onChange={updateField}
          required
        />

        <input
          name="email"
          type="email"
          placeholder="Email address"
          value={form.email}
          onChange={updateField}
          required
        />

        <input
          name="phone"
          type="tel"
          placeholder="Phone number"
          value={form.phone}
          onChange={updateField}
          required
        />

        <input
          name="password"
          type="password"
          placeholder="Password (minimum 12 characters)"
          value={form.password}
          onChange={updateField}
          minLength={12}
          autoComplete="new-password"
          required
        />

        <input
          name="setupSecret"
          type="password"
          placeholder="Private setup secret"
          value={form.setupSecret}
          onChange={updateField}
          autoComplete="off"
          required
        />

        <button type="submit" disabled={loading}>
          {loading ? "Creating account..." : "Create Super Admin"}
        </button>

        {message && <p role="status">{message}</p>}
      </form>
    </main>
  );
}
