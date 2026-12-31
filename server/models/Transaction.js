
const mongoose = require("mongoose");

const transactionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    reference: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },

    type: {
      type: String,
      enum: [
        "wallet_funding",
        "airtime",
        "data",
        "cable_tv",
        "electricity",
        "refund"
      ],
      required: true
    },

    amountKobo: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger
    },

    status: {
      type: String,
      enum: ["pending", "successful", "failed"],
      default: "pending",
      index: true
    },

    description: {
      type: String,
      trim: true,
      maxlength: 200
    },

    providerReference: {
      type: String,
      trim: true
    },

    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model(
  "Transaction",
  transactionSchema
);
