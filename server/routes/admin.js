
const express = require("express");
const { protect, adminOnly } = require("../middleware/auth");
const User = require("../models/User");
const Transaction = require("../models/Transaction");

const router = express.Router();

// All routes below require administrator login.
router.use(protect, adminOnly);

// ADMIN DASHBOARD STATISTICS
router.get("/dashboard", async (req, res) => {
  try {
    const [
      totalCustomers,
      totalAdmins,
      activeCustomers,
      totalTransactions,
      successfulTransactions,
      pendingTransactions
    ] = await Promise.all([
      User.countDocuments({ role: "customer" }),
      User.countDocuments({
        role: { $in: ["admin", "super_admin"] }
      }),
      User.countDocuments({
        role: "customer",
        isActive: true
      }),
      Transaction.countDocuments(),
      Transaction.countDocuments({ status: "successful" }),
      Transaction.countDocuments({ status: "pending" })
    ]);

    return res.json({
      success: true,
      dashboard: {
        totalCustomers,
        totalAdmins,
        activeCustomers,
        totalTransactions,
        successfulTransactions,
        pendingTransactions
      }
    });

  } catch (error) {
    console.error("Admin dashboard error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to load admin dashboard."
    });
  }
});

// GET CUSTOMER LIST
router.get("/customers", async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const search = String(req.query.search || "").trim();

    const filter = { role: "customer" };

    if (search) {
      const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.$or = [
        { fullName: { $regex: safeSearch, $options: "i" } },
        { email: { $regex: safeSearch, $options: "i" } },
        { phone: { $regex: safeSearch, $options: "i" } }
      ];
    }

    const [customers, total] = await Promise.all([
      User.find(filter)
        .select("fullName email phone walletBalance isActive createdAt")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      User.countDocuments(filter)
    ]);

    return res.json({
      success: true,
      customers,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    console.error("Admin customers error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to load customers."
    });
  }
});

// GET ALL RECENT TRANSACTIONS
router.get("/transactions", async (req, res) => {
  try {
    const transactions = await Transaction.find()
      .populate("user", "fullName email phone")
      .select(
        "reference type amountKobo status description createdAt user"
      )
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    return res.json({
      success: true,
      count: transactions.length,
      transactions
    });

  } catch (error) {
    console.error("Admin transactions error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to load transactions."
    });
  }
});

module.exports = router;
