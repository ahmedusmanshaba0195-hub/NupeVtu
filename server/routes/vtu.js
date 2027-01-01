const express = require("express");
const crypto = require("crypto");
const { protect } = require("../middleware/auth");
const User = require("../models/User");
const Transaction = require("../models/Transaction");
const DataPlan = require("../models/DataPlan");
const { getGeoNatechConfig, getGeoNatechNetwork, purchaseData, purchaseAirtime } = require("../services/geodnatech");

const router = express.Router();

function validNigerianPhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  return /^(0[789][01]\d{8}|234[789][01]\d{8})$/.test(digits);
}

function redactProviderResponse(value, depth = 0) {
  if (depth > 8) return "[nested response omitted]";
  if (Array.isArray(value)) return value.slice(0, 100).map(item => redactProviderResponse(item, depth + 1));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).slice(0, 100).map(([key, item]) => {
      if (/secret|token|password|authorization|api.?key|credential/i.test(key)) return [key, "[REDACTED]"];
      return [key, redactProviderResponse(item, depth + 1)];
    }));
  }
  if (typeof value === "string") return value.slice(0, 3000);
  return value;
}

router.get("/plans", async (req, res) => {
  try {
    const network = String(req.query.network || "").trim().toUpperCase();
    const filter = { provider: "geodnatech", isActive: true };
    if (network) {
      if (!getGeoNatechNetwork(network)) return res.status(400).json({ success: false, message: "Unsupported network." });
      filter.network = network;
    }
    const plans = await DataPlan.find(filter)
      .select("providerPlanId network planType dataSize validity sellingPrice")
      .sort({ network: 1, planType: 1, sellingPrice: 1 })
      .lean();
    return res.json({ success: true, count: plans.length, plans });
  } catch (error) {
    console.error("Load data plans error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load data plans." });
  }
});

router.post("/data/purchase", protect, async (req, res) => {
  let transaction;
  let debited = false;
  try {
    const { network, phone, planId, idempotencyKey } = req.body || {};
    const normalizedNetwork = String(network || "").trim().toUpperCase();
    const mapped = getGeoNatechNetwork(normalizedNetwork);
    if (!mapped) return res.status(400).json({ success: false, message: "Choose a valid network." });
    if (!validNigerianPhone(phone)) return res.status(400).json({ success: false, message: "Enter a valid Nigerian phone number." });
    if (!/^[a-f0-9-]{36}$/i.test(String(idempotencyKey || ""))) {
      return res.status(400).json({ success: false, message: "A valid purchase request ID is required." });
    }
    if (!getGeoNatechConfig().configured) {
      return res.status(503).json({ success: false, message: "GeoNatech is not configured on the server yet." });
    }

    const plan = await DataPlan.findOne({
      provider: "geodnatech",
      providerPlanId: String(planId || ""),
      network: normalizedNetwork,
      isActive: true
    }).lean();
    if (!plan) return res.status(404).json({ success: false, message: "This data plan is unavailable." });

    const reference = `NVP-DATA-${String(idempotencyKey).toLowerCase()}`;
    const existing = await Transaction.findOne({ reference }).lean();
    if (existing) {
      return res.status(200).json({
        success: existing.status === "successful",
        message: existing.status === "successful" ? "This purchase was already completed." : "This purchase request already exists. Check transaction history.",
        transaction: existing
      });
    }

    transaction = await Transaction.create({
      user: req.user._id,
      reference,
      type: "data",
      amountKobo: plan.sellingPrice * 100,
      status: "pending",
      description: `${normalizedNetwork} ${plan.dataSize} data for ${phone}`,
      metadata: {
        provider: "geodnatech",
        providerPlanId: plan.providerPlanId,
        network: normalizedNetwork,
        providerNetworkId: mapped.geodnatechId,
        phone: String(phone),
        planType: plan.planType,
        supplierCost: plan.supplierCost,
        sellingPrice: plan.sellingPrice
      }
    });

    const debit = await User.findOneAndUpdate(
      { _id: req.user._id, walletBalance: { $gte: plan.sellingPrice } },
      { $inc: { walletBalance: -plan.sellingPrice } },
      { new: true }
    ).select("walletBalance");
    if (!debit) {
      await Transaction.deleteOne({ _id: transaction._id });
      transaction = null;
      return res.status(400).json({ success: false, message: "Insufficient wallet balance." });
    }
    debited = true;

    let providerResult;
    try {
      providerResult = await purchaseData({
        network: normalizedNetwork,
        phone: String(phone).replace(/\D/g, "").replace(/^234/, "0"),
        planId: plan.providerPlanId
      });
    } catch (providerError) {
      // A timeout or connection error is ambiguous: keep the debit and pending transaction for reconciliation.
      await Transaction.updateOne({ _id: transaction._id }, {
        $set: { "metadata.providerMessage": providerError.message, "metadata.providerOutcome": "unknown" }
      });
      return res.status(202).json({ success: false, pending: true, message: "Your order is being checked. Please do not retry; check your transaction history.", reference });
    }

    const body = providerResult.data || {};
    const providerStatus = String(body.status || body.data?.status || "").toLowerCase();
    const providerAudit = {
      providerHttpStatus: Number(providerResult.status) || 0,
      providerResponseAt: new Date().toISOString(),
      providerMessage: String(body.message || body.detail || body.description || ""),
      providerRawResponse: JSON.stringify(redactProviderResponse(body)).slice(0, 12000)
    };
    const providerSucceeded = providerResult.httpOk && (
      body.success === true ||
      ["success", "successful", "completed"].includes(providerStatus)
    );

    if (providerSucceeded) {
      const providerReference = body.reference || body.data?.reference || body.transaction_id || "";
      const updated = await Transaction.findByIdAndUpdate(transaction._id, {
        $set: { status: "successful", providerReference: String(providerReference), ...Object.fromEntries(Object.entries(providerAudit).map(([key, value]) => ["metadata." + key, value])), "metadata.providerOutcome": "success" }
      }, { new: true });
      return res.json({ success: true, message: "Data purchase successful.", transaction: updated });
    }

    const explicitFailure = body.success === false ||
      ["failed", "failure", "rejected", "error"].includes(providerStatus);
    if (explicitFailure) {
      await User.updateOne({ _id: req.user._id }, { $inc: { walletBalance: plan.sellingPrice } });
      debited = false;
      const updated = await Transaction.findByIdAndUpdate(transaction._id, {
        $set: { status: "failed", ...Object.fromEntries(Object.entries(providerAudit).map(([key, value]) => ["metadata." + key, value])), "metadata.providerOutcome": "failed", "metadata.providerMessage": String(body.message || body.detail || "Provider rejected the request.") }
      }, { new: true });
      return res.status(502).json({ success: false, message: "The provider rejected the order. Your wallet has been refunded.", transaction: updated });
    }

    await Transaction.updateOne({ _id: transaction._id }, {
      $set: { ...Object.fromEntries(Object.entries(providerAudit).map(([key, value]) => ["metadata." + key, value])), "metadata.providerOutcome": "unknown" }
    });
    return res.status(202).json({ success: false, pending: true, message: "The provider response is not conclusive. Your order is pending verification; please do not retry.", reference });
  } catch (error) {
    console.error("Data purchase error:", error.message);
    if (transaction && !debited) {
      await Transaction.updateOne({ _id: transaction._id }, { $set: { status: "failed" } }).catch(() => {});
    }
    return res.status(500).json({ success: false, message: "Unable to process data purchase. Check transaction history before retrying." });
  }
});


router.post("/airtime/purchase", protect, async (req, res) => {
  let transaction;
  let debited = false;
  try {
    const { network, phone, amount, idempotencyKey } = req.body || {};
    const normalizedNetwork = String(network || "").trim().toUpperCase();
    const mapped = getGeoNatechNetwork(normalizedNetwork);
    const faceValue = Number(amount);
    if (!mapped) return res.status(400).json({ success: false, message: "Choose a valid network." });
    if (!validNigerianPhone(phone)) return res.status(400).json({ success: false, message: "Enter a valid Nigerian phone number." });
    if (!Number.isSafeInteger(faceValue) || faceValue < 50 || faceValue > 50000) {
      return res.status(400).json({ success: false, message: "Enter an airtime amount between ₦50 and ₦50,000." });
    }
    if (!/^[a-f0-9-]{36}$/i.test(String(idempotencyKey || ""))) {
      return res.status(400).json({ success: false, message: "A valid purchase request ID is required." });
    }
    if (!getGeoNatechConfig().configured) {
      return res.status(503).json({ success: false, message: "GeoNatech is not configured on the server yet." });
    }

    const sellingPrice = Math.ceil(faceValue * 1.15);
    const reference = `NVP-AIRTIME-${String(idempotencyKey).toLowerCase()}`;
    const existing = await Transaction.findOne({ reference }).lean();
    if (existing) {
      return res.status(200).json({
        success: existing.status === "successful",
        pending: existing.status === "pending",
        message: existing.status === "successful" ? "This airtime order was already completed." : "This request already exists. Check transaction history before retrying.",
        transaction: existing
      });
    }

    transaction = await Transaction.create({
      user: req.user._id,
      reference,
      type: "airtime",
      amountKobo: sellingPrice * 100,
      status: "pending",
      description: `${normalizedNetwork} ₦${faceValue} airtime for ${phone}`,
      metadata: {
        provider: "geodnatech",
        network: normalizedNetwork,
        providerNetworkId: mapped.geodnatechId,
        phone: String(phone),
        faceValue,
        markupPercent: 15,
        sellingPrice
      }
    });

    const debit = await User.findOneAndUpdate(
      { _id: req.user._id, walletBalance: { $gte: sellingPrice } },
      { $inc: { walletBalance: -sellingPrice } },
      { new: true }
    ).select("walletBalance");
    if (!debit) {
      await Transaction.deleteOne({ _id: transaction._id });
      transaction = null;
      return res.status(400).json({ success: false, message: "Insufficient wallet balance." });
    }
    debited = true;

    let providerResult;
    try {
      providerResult = await purchaseAirtime({
        network: normalizedNetwork,
        phone: String(phone).replace(/\D/g, "").replace(/^234/, "0"),
        amount: faceValue
      });
    } catch (providerError) {
      await Transaction.updateOne({ _id: transaction._id }, {
        $set: { "metadata.providerMessage": providerError.message, "metadata.providerOutcome": "unknown" }
      });
      return res.status(202).json({ success: false, pending: true, message: "Your airtime order is being checked. Do not submit again; check Transactions.", reference });
    }

    const body = providerResult.data || {};
    const providerStatus = String(body.status || body.data?.status || "").toLowerCase();
    const providerAudit = {
      providerHttpStatus: Number(providerResult.status) || 0,
      providerResponseAt: new Date().toISOString(),
      providerMessage: String(body.message || body.detail || body.description || ""),
      providerRawResponse: JSON.stringify(redactProviderResponse(body)).slice(0, 12000)
    };
    const providerSucceeded = providerResult.httpOk && (
      body.success === true ||
      ["success", "successful", "completed"].includes(providerStatus)
    );
    if (providerSucceeded) {
      const providerReference = body.reference || body.data?.reference || body.transaction_id || "";
      const updated = await Transaction.findByIdAndUpdate(transaction._id, {
        $set: { status: "successful", providerReference: String(providerReference), ...Object.fromEntries(Object.entries(providerAudit).map(([key, value]) => ["metadata." + key, value])), "metadata.providerOutcome": "success" }
      }, { new: true });
      return res.json({ success: true, message: "Airtime purchase successful.", transaction: updated });
    }

    const definiteClientRejection = body.success === false ||
      ["failed", "failure", "rejected", "error"].includes(providerStatus);
    if (definiteClientRejection) {
      await User.updateOne({ _id: req.user._id }, { $inc: { walletBalance: sellingPrice } });
      debited = false;
      const updated = await Transaction.findByIdAndUpdate(transaction._id, {
        $set: { status: "failed", ...Object.fromEntries(Object.entries(providerAudit).map(([key, value]) => ["metadata." + key, value])), "metadata.providerOutcome": "failed", "metadata.providerMessage": String(body.message || body.detail || "Provider rejected the airtime request.") }
      }, { new: true });
      return res.status(502).json({ success: false, message: "GeoNatech rejected the airtime request. Your wallet has been refunded.", transaction: updated });
    }

    await Transaction.updateOne({ _id: transaction._id }, {
      $set: { ...Object.fromEntries(Object.entries(providerAudit).map(([key, value]) => ["metadata." + key, value])), "metadata.providerOutcome": "unknown" }
    });
    return res.status(202).json({ success: false, pending: true, message: "Airtime response is uncertain. Your order is pending verification; do not retry.", reference });
  } catch (error) {
    console.error("Airtime purchase error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to process airtime. Check transaction history before retrying." });
  }
});

module.exports = router;
