const express = require("express");
const { protect } = require("../middleware/auth");
const { SupportTicket } = require("../models/AdminRecord");

const router = express.Router();

router.use(protect);

router.get("/mine", async (req, res) => {
  try {
    const tickets = await SupportTicket.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50).lean();
    return res.json({ success: true, tickets });
  } catch (error) {
    console.error("Customer support history error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load support history." });
  }
});

router.post("/", async (req, res) => {
  try {
    const subject = String(req.body.subject || "").trim();
    const message = String(req.body.message || "").trim();
    if (subject.length < 3 || subject.length > 120 || message.length < 5 || message.length > 3000) {
      return res.status(400).json({ success: false, message: "Enter a subject and message within the allowed lengths." });
    }
    const ticket = await SupportTicket.create({ user: req.user._id, subject, message });
    return res.status(201).json({ success: true, ticket, message: "Support request submitted." });
  } catch (error) {
    console.error("Create support ticket error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to submit support request." });
  }
});

module.exports = router;
