
const express = require("express");
const crypto = require("crypto");
const { protect } = require("../middleware/auth");
const Transaction = require("../models/Transaction");

const router = express.Router();

// INITIALIZE WALLET FUNDING
router.post("/initialize", protect, async (req, res) => {
  try {
    const { amount } = req.body;

    if (
      !Number.isSafeInteger(amount) ||
      amount < 1 ||
      amount > 1000000
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid amount between ₦1 and ₦1,000,000."
      });
    }

    const secretKey = process.env.PAYSTACK_SECRET_KEY;

    if (!secretKey) {
      return res.status(500).json({
        success: false,
        message: "Payment service is not configured."
      });
    }

    const reference = `NUPEVTU_${crypto.randomUUID()}`;
    const amountKobo = amount * 100;

    await Transaction.create({
      user: req.user._id,
      reference,
      type: "wallet_funding",
      amountKobo,
      status: "pending",
      description: "NupeVtu wallet funding"
    });

    const response = await fetch(
      "https://api.paystack.co/transaction/initialize",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          email: req.user.email,
          amount: amountKobo,
          reference,
          metadata: {
            userId: String(req.user._id),
            purpose: "wallet_funding"
          }
        })
      }
    );

    const result = await response.json();

    if (!response.ok || !result.status) {
      await Transaction.updateOne(
        { reference, status: "pending" },
        { $set: { status: "failed" } }
      );

      return res.status(502).json({
        success: false,
        message: "Unable to initialize payment. Please try again."
      });
    }

    return res.json({
      success: true,
      message: "Payment initialized.",
      authorizationUrl: result.data.authorization_url,
      reference: result.data.reference
    });

  } catch (error) {
    console.error("Payment initialization error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to start wallet funding."
    });
  }
});

module.exports = router;
