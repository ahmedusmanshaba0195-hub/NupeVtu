
const express = require("express");
const { protect } = require("../middleware/auth");
const Transaction = require("../models/Transaction");

const router = express.Router();

// GET WALLET BALANCE
router.get("/balance", protect, async (req, res) => {
  try {
    return res.json({
      success: true,
      walletBalance: req.user.walletBalance
    });

  } catch (error) {
    console.error("Wallet balance error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to load wallet balance."
    });
  }
});

// GET CUSTOMER TRANSACTION HISTORY
router.get("/transactions", protect, async (req, res) => {
  try {
    const transactions = await Transaction.find({
      user: req.user._id
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .select(
        "reference type amountKobo status description providerReference createdAt updatedAt"
      )
      .lean();

    return res.json({
      success: true,
      count: transactions.length,
      transactions
    });

  } catch (error) {
    console.error("Transaction history error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to load transaction history."
    });
  }
});

module.exports = router;
