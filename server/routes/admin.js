
const express = require("express");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const { protect, adminOnly, superAdminOnly } = require("../middleware/auth");
const User = require("../models/User");
const Transaction = require("../models/Transaction");
const DataPlan = require("../models/DataPlan");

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
      pendingTransactions,
      walletTotals,
      serviceTotals,
      pendingServiceTotals,
      dataCosts
    ] = await Promise.all([
      User.countDocuments({ role: "customer" }),
      User.countDocuments({ role: { $in: ["admin", "super_admin"] } }),
      User.countDocuments({ role: "customer", isActive: true }),
      Transaction.countDocuments(),
      Transaction.countDocuments({ status: "successful" }),
      Transaction.countDocuments({ status: "pending" }),
      req.user?.role === "super_admin"
        ? User.aggregate([{ $match: { role: "customer" } }, { $group: { _id: null, totalWalletBalance: { $sum: "$walletBalance" } } }])
        : Promise.resolve([]),
      req.user?.role === "super_admin"
        ? Transaction.aggregate([
            { $match: { status: "successful", type: { $in: ["data", "airtime"] } } },
            { $group: { _id: null, salesKobo: { $sum: "$amountKobo" }, orders: { $sum: 1 } } }
          ])
        : Promise.resolve([]),
      req.user?.role === "super_admin"
        ? Transaction.aggregate([
            { $match: { status: "pending", type: { $in: ["data", "airtime", "cable_tv", "electricity"] } } },
            { $group: { _id: null, pendingKobo: { $sum: "$amountKobo" }, orders: { $sum: 1 } } }
          ])
        : Promise.resolve([]),
      req.user?.role === "super_admin"
        ? Transaction.aggregate([
            { $match: { status: "successful", type: "data", "metadata.supplierCost": { $type: "number" } } },
            { $group: {
              _id: null,
              salesNaira: { $sum: { $divide: ["$amountKobo", 100] } },
              supplierCostNaira: { $sum: "$metadata.supplierCost" },
              orders: { $sum: 1 }
            } }
          ])
        : Promise.resolve([])
    ]);

    const data = dataCosts[0] || { salesNaira: 0, supplierCostNaira: 0, orders: 0 };
    return res.json({
      success: true,
      dashboard: {
        totalCustomers, totalAdmins, activeCustomers, totalTransactions,
        successfulTransactions, pendingTransactions,
        ...(req.user?.role === "super_admin" ? {
          totalWalletBalance: walletTotals[0]?.totalWalletBalance || 0,
          successfulServiceSalesNaira: (serviceTotals[0]?.salesKobo || 0) / 100,
          successfulServiceOrders: serviceTotals[0]?.orders || 0,
          pendingServiceValueNaira: (pendingServiceTotals[0]?.pendingKobo || 0) / 100,
          pendingServiceOrders: pendingServiceTotals[0]?.orders || 0,
          recordedDataSalesNaira: data.salesNaira || 0,
          recordedDataSupplierCostNaira: data.supplierCostNaira || 0,
          recordedDataGrossProfitNaira: (data.salesNaira || 0) - (data.supplierCostNaira || 0),
          recordedDataOrders: data.orders || 0
        } : {})
      }
    });
  } catch (error) {
    console.error("Admin dashboard error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load admin dashboard." });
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


const ApiProvider = require("../models/ApiProvider");
const { requirePermission } = require("../middleware/auth");

// API PROVIDER MANAGEMENT
const PROVIDER_SERVICES = ["airtime", "data", "cable_tv", "electricity", "exam_pins"];

router.get("/providers", requirePermission("providers.manage"), async (req, res) => {
  try {
    const providers = await ApiProvider.find().select("-__v").sort({ priority: 1, name: 1 }).lean();
    return res.json({ success: true, providers });
  } catch (error) {
    console.error("List API providers error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load API providers." });
  }
});

router.post("/providers", requirePermission("providers.manage"), async (req, res) => {
  try {
    const { name, code, baseUrl, services = [], priority = 10, notes = "" } = req.body;
    if (!name || !code || !baseUrl) {
      return res.status(400).json({ success: false, message: "Provider name, code and API base URL are required." });
    }
    let parsedUrl;
    try { parsedUrl = new URL(String(baseUrl).trim()); } catch (_) {
      return res.status(400).json({ success: false, message: "Enter a valid API base URL." });
    }
    if (parsedUrl.protocol !== "https:") {
      return res.status(400).json({ success: false, message: "API base URL must use HTTPS." });
    }
    const normalizedCode = String(code).trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
    if (!normalizedCode) return res.status(400).json({ success: false, message: "Provider code is invalid." });
    if (!Array.isArray(services) || services.some(item => !PROVIDER_SERVICES.includes(item))) {
      return res.status(400).json({ success: false, message: "One or more provider services are invalid." });
    }
    const provider = await ApiProvider.create({
      name: String(name).trim(),
      code: normalizedCode,
      baseUrl: parsedUrl.toString().replace(/\/$/, ""),
      services,
      priority: Math.max(1, Math.min(999, Number(priority) || 10)),
      notes: String(notes || "").trim(),
      isActive: false,
      credentialsConfigured: false
    });
    return res.status(201).json({ success: true, message: "API provider saved. Add and verify its credentials before enabling live purchases.", provider });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: "That provider code already exists." });
    console.error("Create API provider error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to save API provider." });
  }
});

router.patch("/providers/:id/status", requirePermission("providers.manage"), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid provider ID." });
    }
    if (typeof req.body.isActive !== "boolean") {
      return res.status(400).json({ success: false, message: "isActive must be true or false." });
    }
    if (req.body.isActive) {
      return res.status(400).json({ success: false, message: "Provider cannot be enabled until its API credentials and connection have been configured and verified." });
    }
    const provider = await ApiProvider.findByIdAndUpdate(req.params.id, { $set: { isActive: false } }, { new: true }).select("-__v");
    if (!provider) return res.status(404).json({ success: false, message: "API provider not found." });
    return res.json({ success: true, message: "API provider disabled.", provider });
  } catch (error) {
    console.error("Update API provider error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to update API provider." });
  }
});


// GEODNATECH SERVER CONFIGURATION STATUS
router.get("/geodnatech-status", requirePermission("providers.manage"), (req, res) => {
  const configured = Boolean(String(process.env.GEODNATECH_API_KEY || "").trim());
  return res.json({
    success: true,
    provider: "GeoNatech",
    apiKeyConfigured: configured,
    baseUrl: "https://geodnatech.com/api",
    networkIds: { MTN: 1, GLO: 2, "9MOBILE": 3, AIRTEL: 4 },
    message: configured
      ? "GeoNatech API key is present in the backend environment."
      : "Add GEODNATECH_API_KEY in the Render backend environment."
  });
});


// IMPORT AND SYNC THE GEODNATECH PLAN CATALOGUE
// Plans missing from the uploaded file are deactivated so removed plans
// (such as MTN Gifting and Awoof) no longer appear to customers.
router.post("/data-plans/import", requirePermission("plans.manage"), async (req, res) => {
  try {
    const plans = req.body?.plans;
    if (!Array.isArray(plans) || plans.length < 1 || plans.length > 500) {
      return res.status(400).json({ success: false, message: "Upload a valid data-plan catalogue (1–500 plans)." });
    }
    const networkIds = { MTN: 1, GLO: 2, "9MOBILE": 3, AIRTEL: 4 };
    const seen = new Set();
    const operations = [];
    const providerPlanIds = [];
    for (const item of plans) {
      const id = String(item.providerPlanId || "").trim();
      const network = String(item.network || "").trim().toUpperCase();
      const cost = Number(item.supplierCost);
      const price = Number(item.sellingPrice);
      if (!id || !networkIds[network] || Number(item.providerNetworkId) !== networkIds[network] ||
          !Number.isSafeInteger(cost) || cost < 1 || !Number.isSafeInteger(price) ||
          price !== Math.ceil(cost * 1.15) || !item.planType || !item.dataSize || !item.validity) {
        return res.status(400).json({ success: false, message: "A plan has missing or invalid fields, network IDs, or pricing. No plans were changed." });
      }
      const unique = network + ":" + id;
      if (seen.has(unique)) return res.status(400).json({ success: false, message: "Duplicate provider plan ID detected. No plans were changed." });
      seen.add(unique);
      providerPlanIds.push(id);
      operations.push({
        updateOne: {
          filter: { provider: "geodnatech", providerPlanId: id },
          update: { $set: {
            provider: "geodnatech", providerPlanId: id, network,
            providerNetworkId: networkIds[network],
            planType: String(item.planType).trim(),
            dataSize: String(item.dataSize).trim(),
            validity: String(item.validity).trim(),
            supplierCost: cost, sellingPrice: price,
            markupPercent: 15, isActive: true
          } },
          upsert: true
        }
      });
    }
    const result = await DataPlan.bulkWrite(operations, { ordered: true });
    const deactivated = await DataPlan.updateMany(
      { provider: "geodnatech", providerPlanId: { $nin: providerPlanIds }, isActive: true },
      { $set: { isActive: false } }
    );
    const total = await DataPlan.countDocuments({ provider: "geodnatech", isActive: true });
    return res.json({
      success: true,
      message: "Data plan catalogue synchronized successfully.",
      received: plans.length,
      inserted: result.upsertedCount || 0,
      updated: result.modifiedCount || 0,
      deactivated: deactivated.modifiedCount || 0,
      activeCatalogueCount: total
    });
  } catch (error) {
    console.error("Import data plans error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to import data plans." });
  }
});



// EXTENDED ADMIN WORKSPACES
const { SupportTicket, Announcement, WalletAdjustment, AdminSetting } = require("../models/AdminRecord");

router.patch("/customers/:id/status", requirePermission("customers.manage"), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || typeof req.body.isActive !== "boolean") {
      return res.status(400).json({ success: false, message: "A valid customer and status are required." });
    }
    const customer = await User.findOneAndUpdate(
      { _id: req.params.id, role: "customer" },
      { $set: { isActive: req.body.isActive } },
      { new: true }
    ).select("fullName email phone isActive");
    if (!customer) return res.status(404).json({ success: false, message: "Customer not found." });
    return res.json({ success: true, customer, message: req.body.isActive ? "Customer activated." : "Customer suspended." });
  } catch (error) {
    console.error("Customer status update error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to update customer status." });
  }
});

router.get("/orders", requirePermission("orders.manage"), async (req, res) => {
  try {
    const filter = { type: { $in: ["airtime", "data", "cable_tv", "electricity"] } };
    if (["pending", "successful", "failed"].includes(req.query.status)) filter.status = req.query.status;
    if (req.query.type && ["airtime", "data", "cable_tv", "electricity"].includes(req.query.type)) filter.type = req.query.type;
    const orders = await Transaction.find(filter).populate("user", "fullName email phone")
      .select("reference type amountKobo status description providerReference metadata createdAt updatedAt")
      .sort({ createdAt: -1 }).limit(200).lean();
    return res.json({ success: true, orders, count: orders.length });
  } catch (error) {
    console.error("Admin orders error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load orders." });
  }
});

router.get("/wallets", requirePermission("wallets.manage"), async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();
    const filter = { role: "customer" };
    if (search) {
      const safe = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [{ fullName: { $regex: safe, $options: "i" } }, { email: { $regex: safe, $options: "i" } }, { phone: { $regex: safe, $options: "i" } }];
    }
    const customers = await User.find(filter).select("fullName email phone walletBalance isActive").sort({ updatedAt: -1 }).limit(200).lean();
    const adjustments = await WalletAdjustment.find().populate("user", "fullName email").populate("admin", "fullName")
      .sort({ createdAt: -1 }).limit(100).lean();
    return res.json({ success: true, customers, adjustments });
  } catch (error) {
    console.error("Admin wallets error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load wallets." });
  }
});

router.post("/wallets/:id/adjust", superAdminOnly, async (req, res) => {
  try {
    const amount = Number(req.body.amount);
    const direction = String(req.body.direction || "");
    const reason = String(req.body.reason || "").trim();
    if (!mongoose.isValidObjectId(req.params.id) || !Number.isSafeInteger(amount) || amount < 1 || amount > 1000000 ||
        !["credit", "debit"].includes(direction) || reason.length < 5 || reason.length > 300) {
      return res.status(400).json({ success: false, message: "Enter a valid amount, direction and reason (at least 5 characters)." });
    }
    const delta = direction === "credit" ? amount : -amount;
    const filter = { _id: req.params.id, role: "customer" };
    if (direction === "debit") filter.walletBalance = { $gte: amount };
    const customer = await User.findOneAndUpdate(filter, { $inc: { walletBalance: delta } }, { new: true })
      .select("fullName email phone walletBalance");
    if (!customer) return res.status(404).json({ success: false, message: direction === "debit" ? "Customer not found or wallet balance is insufficient." : "Customer not found." });
    try {
      await WalletAdjustment.create({
        user: customer._id, admin: req.user._id, amount, direction, reason,
        balanceBefore: customer.walletBalance - delta, balanceAfter: customer.walletBalance
      });
    } catch (auditError) {
      await User.updateOne({ _id: customer._id }, { $inc: { walletBalance: -delta } });
      throw auditError;
    }
    return res.json({ success: true, customer, message: "Wallet adjusted and audit record saved." });
  } catch (error) {
    console.error("Wallet adjustment error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to adjust wallet. No unlogged adjustment was retained." });
  }
});

router.get("/support", requirePermission("support.manage"), async (req, res) => {
  try {
    const filter = {};
    if (["open", "in_progress", "resolved", "closed"].includes(req.query.status)) filter.status = req.query.status;
    const tickets = await SupportTicket.find(filter).populate("user", "fullName email phone")
      .populate("messages.sender", "fullName role").populate("handledBy", "fullName").sort({ updatedAt: -1 }).limit(200).lean();
    return res.json({ success: true, tickets, count: tickets.length });
  } catch (error) {
    console.error("Admin support list error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load support tickets." });
  }
});

router.patch("/support/:id", requirePermission("support.manage"), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid ticket ID." });
    const updates = {};
    if (["open", "in_progress", "resolved", "closed"].includes(req.body.status)) updates.status = req.body.status;
    if (typeof req.body.adminReply === "string" && req.body.adminReply.trim()) updates.adminReply = req.body.adminReply.trim().slice(0, 3000);
    if (!Object.keys(updates).length) return res.status(400).json({ success: false, message: "Provide a valid status or reply." });
    updates.handledBy = req.user._id;
    const ticket = await SupportTicket.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true, runValidators: true })
      .populate("user", "fullName email phone").populate("handledBy", "fullName");
    if (!ticket) return res.status(404).json({ success: false, message: "Support ticket not found." });
    return res.json({ success: true, ticket, message: "Support ticket updated." });
  } catch (error) {
    console.error("Support update error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to update support ticket." });
  }
});


// ADMIN REPLIES TO A CUSTOMER SUPPORT CONVERSATION
router.post("/support/:id/messages", requirePermission("support.manage"), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid ticket ID." });
    const message = String(req.body.message || "").trim();
    if (!message || message.length > 3000) return res.status(400).json({ success: false, message: "Enter a reply (maximum 3000 characters)." });
    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ success: false, message: "Support ticket not found." });
    ticket.messages.push({ sender: req.user._id, senderRole: "admin", message });
    ticket.adminReply = message;
    ticket.handledBy = req.user._id;
    if (ticket.status === "closed" || ticket.status === "resolved") ticket.status = "in_progress";
    await ticket.save();
    const saved = await SupportTicket.findById(ticket._id)
      .populate("user", "fullName email phone")
      .populate("messages.sender", "fullName role")
      .populate("handledBy", "fullName");
    return res.status(201).json({ success: true, ticket: saved, message: "Reply sent to customer." });
  } catch (error) {
    console.error("Admin support reply error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to send support reply." });
  }
});

router.get("/announcements", requirePermission("announcements.manage"), async (req, res) => {
  try {
    const announcements = await Announcement.find().populate("createdBy", "fullName").sort({ createdAt: -1 }).limit(100).lean();
    return res.json({ success: true, announcements });
  } catch (error) {
    console.error("Admin announcements error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load announcements." });
  }
});

router.post("/announcements", requirePermission("announcements.manage"), async (req, res) => {
  try {
    const title = String(req.body.title || "").trim();
    const message = String(req.body.message || "").trim();
    if (title.length < 3 || title.length > 140 || message.length < 3 || message.length > 4000) {
      return res.status(400).json({ success: false, message: "Enter a title and message within the allowed lengths." });
    }
    const announcement = await Announcement.create({
      title, message,
      audience: req.body.audience === "customers" ? "customers" : "all",
      isActive: req.body.isActive !== false,
      createdBy: req.user._id
    });
    return res.status(201).json({ success: true, announcement, message: "Announcement published." });
  } catch (error) {
    console.error("Create announcement error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to publish announcement." });
  }
});

router.patch("/announcements/:id", requirePermission("announcements.manage"), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || typeof req.body.isActive !== "boolean") {
      return res.status(400).json({ success: false, message: "Valid announcement ID and status are required." });
    }
    const announcement = await Announcement.findByIdAndUpdate(req.params.id, { $set: { isActive: req.body.isActive } }, { new: true });
    if (!announcement) return res.status(404).json({ success: false, message: "Announcement not found." });
    return res.json({ success: true, announcement, message: "Announcement status updated." });
  } catch (error) {
    console.error("Announcement status error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to update announcement." });
  }
});

router.get("/reports", requirePermission("reports.read"), async (req, res) => {
  try {
    const [byStatus, byType, daily, walletTotals] = await Promise.all([
      Transaction.aggregate([{ $group: { _id: "$status", count: { $sum: 1 }, amountKobo: { $sum: "$amountKobo" } } }]),
      Transaction.aggregate([{ $group: { _id: "$type", count: { $sum: 1 }, amountKobo: { $sum: "$amountKobo" } } }]),
      Transaction.aggregate([
        { $match: { createdAt: { $gte: new Date(Date.now() - 30 * 86400000) } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, count: { $sum: 1 }, amountKobo: { $sum: "$amountKobo" } } },
        { $sort: { _id: 1 } }
      ]),
      User.aggregate([{ $match: { role: "customer" } }, { $group: { _id: null, customerWalletBalance: { $sum: "$walletBalance" }, customers: { $sum: 1 } } }])
    ]);
    return res.json({ success: true, generatedAt: new Date(), byStatus, byType, daily, walletTotals: walletTotals[0] || { customerWalletBalance: 0, customers: 0 } });
  } catch (error) {
    console.error("Admin reports error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to generate reports." });
  }
});

const DEFAULT_ADMIN_SETTINGS = {
  maintenanceMode: false,
  newRegistrations: true,
  supportEmail: ""
};

router.get("/settings", superAdminOnly, async (req, res) => {
  try {
    const saved = await AdminSetting.find({ key: { $in: Object.keys(DEFAULT_ADMIN_SETTINGS) } }).lean();
    const settings = { ...DEFAULT_ADMIN_SETTINGS };
    for (const item of saved) settings[item.key] = item.value;
    return res.json({ success: true, settings });
  } catch (error) {
    console.error("Admin settings load error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load settings." });
  }
});

router.patch("/settings", superAdminOnly, async (req, res) => {
  try {
    const allowed = {
      maintenanceMode: value => typeof value === "boolean",
      newRegistrations: value => typeof value === "boolean",
      supportEmail: value => typeof value === "string" && value.length <= 160 && (!value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
    };
    const entries = Object.entries(req.body || {});
    if (!entries.length || entries.some(([key, value]) => !allowed[key] || !allowed[key](value))) {
      return res.status(400).json({ success: false, message: "One or more settings are invalid." });
    }
    await Promise.all(entries.map(([key, value]) => AdminSetting.findOneAndUpdate(
      { key }, { $set: { value, updatedBy: req.user._id } }, { upsert: true, new: true, runValidators: true }
    )));
    const saved = await AdminSetting.find({ key: { $in: Object.keys(DEFAULT_ADMIN_SETTINGS) } }).lean();
    const settings = { ...DEFAULT_ADMIN_SETTINGS };
    for (const item of saved) settings[item.key] = item.value;
    return res.json({ success: true, settings, message: "Settings saved." });
  } catch (error) {
    console.error("Admin settings save error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to save settings." });
  }
});

module.exports = router;
