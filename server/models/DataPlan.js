const mongoose = require("mongoose");

const dataPlanSchema = new mongoose.Schema({
  provider: { type: String, default: "geodnatech", immutable: true, index: true },
  providerPlanId: { type: String, required: true, trim: true },
  network: { type: String, required: true, enum: ["MTN", "GLO", "9MOBILE", "AIRTEL"], index: true },
  providerNetworkId: { type: Number, required: true },
  planType: { type: String, required: true, trim: true, index: true },
  dataSize: { type: String, required: true, trim: true },
  validity: { type: String, required: true, trim: true },
  supplierCost: { type: Number, required: true, min: 1 },
  sellingPrice: { type: Number, required: true, min: 1 },
  markupPercent: { type: Number, default: 15 },
  isActive: { type: Boolean, default: true, index: true }
}, { timestamps: true });

dataPlanSchema.index({ provider: 1, providerPlanId: 1 }, { unique: true });

module.exports = mongoose.models.DataPlan || mongoose.model("DataPlan", dataPlanSchema);
