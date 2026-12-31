
const express = require("express");
const crypto = require("crypto");
const mongoose = require("mongoose");

const Transaction = require("../models/Transaction");
const User = require("../models/User");

const router = express.Router();

router.post("/", async (req, res) => {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;

  if (!secretKey) {
    return res.sendStatus(500);
  }

  try {
    const signature = req.headers["x-paystack-signature"];

    if (!signature || !req.rawBody) {
      return res.sendStatus(401);
    }

    const expectedSignature = crypto
      .createHmac("sha512", secretKey)
      .update(req.rawBody)
      .digest("hex");

    const received = Buffer.from(signature, "hex");
    const expected = Buffer.from(expectedSignature, "hex");

    if (
      received.length !== expected.length ||
      !crypto.timingSafeEqual(received, expected)
    ) {
      return res.sendStatus(401);
    }

    const event = req.body;

    if (event.event !== "charge.success") {
      return res.sendStatus(200);
    }

    const payment = event.data;

    if (
      !payment ||
      payment.status !== "success" ||
      payment.currency !== "NGN" ||
      !payment.reference ||
      !Number.isSafeInteger(payment.amount)
    ) {
      return res.sendStatus(400);
    }

    const session = await mongoose.startSession();

    try {
      await session.withTransaction(async () => {
        const transaction = await Transaction.findOne({
          reference: payment.reference
        }).session(session);

        if (!transaction) {
          throw new Error("Transaction not found");
        }

        if (transaction.status === "successful") {
          return;
        }

        if (
          transaction.status !== "pending" ||
          transaction.type !== "wallet_funding" ||
          transaction.amountKobo !== payment.amount
        ) {
          throw new Error("Payment does not match pending transaction");
        }

        const updated = await Transaction.updateOne(
          {
            _id: transaction._id,
            status: "pending"
          },
          {
            $set: {
              status: "successful",
              providerReference: payment.reference
            }
          },
          { session }
        );

        if (updated.modifiedCount !== 1) {
          throw new Error("Transaction already processed");
        }

        const userUpdate = await User.updateOne(
          { _id: transaction.user, isActive: true },
          {
            $inc: {
              walletBalance: transaction.amountKobo / 100
            }
          },
          { session }
        );

        if (userUpdate.modifiedCount !== 1) {
          throw new Error("Customer account unavailable");
        }
      });
    } finally {
      await session.endSession();
    }

    return res.sendStatus(200);

  } catch (error) {
    console.error("Paystack webhook error:", error.message);
    return res.sendStatus(500);
  }
});

module.exports = router;
