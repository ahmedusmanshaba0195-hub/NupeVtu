
const express = require("express");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const { protect, adminOnly, superAdminOnly } = require("../middleware/auth");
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


// STAFF MANAGEMENT
const STAFF_PERMISSIONS = [
  "customers.read", "customers.manage", "transactions.read",
  "wallets.manage", "providers.manage", "plans.manage",
  "orders.manage", "support.manage", "announcements.manage",
  "reports.read", "settings.manage"
];

router.get("/staff", async (req, res) => {
  try {
    const staff = await User.find({ role: "admin" })
      .select("fullName email phone permissions isActive createdAt")
      .sort({ createdAt: -1 }).lean();
    return res.json({ success: true, staff });
  } catch (error) {
    console.error("Admin staff list error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load staff." });
  }
});

router.post("/staff", superAdminOnly, async (req, res) => {
  try {
    const { fullName, email, phone, password, permissions = [] } = req.body;
    if (!fullName || !email || !phone || !password) {
      return res.status(400).json({ success: false, message: "Name, email, phone and password are required." });
    }
    if (String(password).length < 12) {
      return res.status(400).json({ success: false, message: "Staff password must contain at least 12 characters." });
    }
    if (!Array.isArray(permissions) || permissions.some(p => !STAFF_PERMISSIONS.includes(p))) {
      return res.status(400).json({ success: false, message: "One or more staff permissions are invalid." });
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    const normalizedPhone = String(phone).trim();
    const existing = await User.findOne({ $or: [{ email: normalizedEmail }, { phone: normalizedPhone }] }).select("_id");
    if (existing) {
      return res.status(409).json({ success: false, message: "An account with that email or phone already exists." });
    }
    const hashedPassword = await bcrypt.hash(String(password), 12);
    const staff = await User.create({
      fullName: String(fullName).trim(), email: normalizedEmail,
      phone: normalizedPhone, password: hashedPassword,
      role: "admin", permissions, isActive: true
    });
    return res.status(201).json({
      success: true, message: "Staff account created successfully.",
      staff: {
        id: staff._id, fullName: staff.fullName, email: staff.email,
        phone: staff.phone, permissions: staff.permissions,
        isActive: staff.isActive, createdAt: staff.createdAt
      }
    });
  } catch (error) {
    console.error("Create staff error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to create staff account." });
  }
});

router.patch("/staff/:id/status", superAdminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid staff account ID." });
    }
    if (typeof req.body.isActive !== "boolean") {
      return res.status(400).json({ success: false, message: "isActive must be true or false." });
    }
    const staff = await User.findOneAndUpdate(
      { _id: req.params.id, role: "admin" },
      { $set: { isActive: req.body.isActive } },
      { new: true }
    ).select("fullName email isActive");
    if (!staff) return res.status(404).json({ success: false, message: "Staff account not found." });
    return res.json({
      success: true,
      message: req.body.isActive ? "Staff account activated." : "Staff account suspended.",
      staff
    });
  } catch (error) {
    console.error("Update staff status error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to update staff status." });
  }
});

module.exports = router;
