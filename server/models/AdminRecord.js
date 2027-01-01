const mongoose = require("mongoose");

const supportTicketSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  subject: { type: String, required: true, trim: true, maxlength: 120 },
  message: { type: String, required: true, trim: true, maxlength: 3000 },
  status: { type: String, enum: ["open", "in_progress", "resolved", "closed"], default: "open", index: true },
  priority: { type: String, enum: ["low", "normal", "high"], default: "normal" },
  adminReply: { type: String, trim: true, maxlength: 3000, default: "" },
  messages: [{
    sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    senderRole: { type: String, enum: ["customer", "admin", "super_admin"], required: true },
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    createdAt: { type: Date, default: Date.now }
  }],
  handledBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
}, { timestamps: true });

const announcementSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 140 },
  message: { type: String, required: true, trim: true, maxlength: 4000 },
  audience: { type: String, enum: ["all", "customers"], default: "all" },
  isActive: { type: Boolean, default: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

const walletAdjustmentSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  admin: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  amount: { type: Number, required: true },
  direction: { type: String, enum: ["credit", "debit"], required: true },
  reason: { type: String, required: true, trim: true, maxlength: 300 },
  balanceBefore: { type: Number, required: true },
  balanceAfter: { type: Number, required: true }
}, { timestamps: true });

const adminSettingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: { type: mongoose.Schema.Types.Mixed, default: null },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
}, { timestamps: true });

module.exports = {
  SupportTicket: mongoose.models.SupportTicket || mongoose.model("SupportTicket", supportTicketSchema),
  Announcement: mongoose.models.Announcement || mongoose.model("Announcement", announcementSchema),
  WalletAdjustment: mongoose.models.WalletAdjustment || mongoose.model("WalletAdjustment", walletAdjustmentSchema),
  AdminSetting: mongoose.models.AdminSetting || mongoose.model("AdminSetting", adminSettingSchema)
};
