
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
require("dotenv").config();

const authRoutes = require("./routes/auth");
const userRoutes = require("./routes/user");
const walletRoutes = require("./routes/wallet");
const paymentRoutes = require("./routes/payments");
const webhookRoutes = require("./routes/webhook");
const adminRoutes = require("./routes/admin");
const vtuRoutes = require("./routes/vtu");
const supportRoutes = require("./routes/support");
const announcementRoutes = require("./routes/announcements");

const app = express();

app.use(cors());

app.use(express.json({
  limit: "200kb",
  verify: (req, res, buffer) => {
    if (req.originalUrl === "/api/payments/webhook") {
      req.rawBody = Buffer.from(buffer);
    }
  }
}));

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Welcome to NupeVtu API"
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "NupeVtu backend is running"
  });
});

// Customer-facing maintenance switch controlled from the Super Admin settings.
const { AdminSetting } = require("./models/AdminRecord");
async function enforceMaintenanceMode(req, res, next) {
  if (req.originalUrl.startsWith("/api/payments/webhook")) return next();
  try {
    const setting = await AdminSetting.findOne({ key: "maintenanceMode" }).lean();
    if (setting?.value === true) {
      return res.status(503).json({ success: false, message: "NupeVtu is temporarily under maintenance. Please try again later." });
    }
    return next();
  } catch (error) {
    console.error("Maintenance setting check failed:", error.message);
    return res.status(503).json({ success: false, message: "Service is temporarily unavailable." });
  }
}
app.use("/api/vtu", enforceMaintenanceMode);
app.use("/api/wallet", enforceMaintenanceMode);
app.use("/api/payments", enforceMaintenanceMode);

// CUSTOMER ROUTES
app.use("/api/vtu", vtuRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/user", userRoutes);
app.use("/api/wallet", walletRoutes);

app.use("/api/support", supportRoutes);
app.use("/api/announcements", announcementRoutes);

// PAYMENT ROUTES
app.use("/api/payments", paymentRoutes);
app.use("/api/payments/webhook", webhookRoutes);

// ADMIN ROUTES
app.use("/api/admin", adminRoutes);

async function startServer() {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is missing");
    }

    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
      throw new Error("JWT_SECRET must contain at least 32 characters");
    }

    await mongoose.connect(process.env.MONGODB_URI);

    console.log("MongoDB connected successfully");

    const PORT = process.env.PORT || 5000;

    app.listen(PORT, () => {
      console.log(`NupeVtu API running on port ${PORT}`);
    });

  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
}

startServer();
