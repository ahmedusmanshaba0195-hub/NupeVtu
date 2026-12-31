const mongoose = require("mongoose");

const apiProviderSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  code: { type: String, required: true, trim: true, lowercase: true, unique: true, maxlength: 40 },
  baseUrl: { type: String, required: true, trim: true },
  services: [{ type: String, enum: ["airtime", "data", "cable_tv", "electricity", "exam_pins"] }],
  priority: { type: Number, default: 10, min: 1, max: 999 },
  notes: { type: String, default: "", maxlength: 500 },
  isActive: { type: Boolean, default: false },
  credentialsConfigured: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.models.ApiProvider || mongoose.model("ApiProvider", apiProviderSchema);
