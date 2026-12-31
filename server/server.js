
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
require("dotenv").config();

const authRoutes = require("./routes/auth");
const userRoutes = require("./routes/user");
const walletRoutes = require("./routes/wallet");
const paymentRoutes = require("./routes/payments");
const webhookRoutes = require("./routes/webhook");

const app = express();

app.use(cors());

// Preserve the original request body for Paystack signature verification.
app.use(express.json({
  limit: "10kb",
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

// Customer authentication
app.use("/api/auth", authRoutes);

// Customer account and wallet
app.use("/api/user", userRoutes);
app.use("/api/wallet", walletRoutes);

// Paystack payment routes
app.use("/api/payments", paymentRoutes);
app.use("/api/payments/webhook", webhookRoutes);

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
