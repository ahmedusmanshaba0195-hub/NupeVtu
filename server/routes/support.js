const express = require("express");
const { protect } = require("../middleware/auth");
const { SupportTicket } = require("../models/AdminRecord");

const router = express.Router();

router.use(protect);

router.get("/mine", async (req, res) => {
  try {
    const tickets = await SupportTicket.find({ user: req.user._id }).populate("messages.sender", "fullName role").sort({ updatedAt: -1 }).limit(50).lean();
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
    const ticket = await SupportTicket.create({ user: req.user._id, subject, message, messages: [{ sender: req.user._id, senderRole: "customer", message }] });
    return res.status(201).json({ success: true, ticket, message: "Support request submitted." });
  } catch (error) {
    console.error("Create support ticket error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to submit support request." });
  }
});


// CUSTOMER REPLIES TO AN EXISTING SUPPORT CONVERSATION
router.post("/:id/messages", async (req, res) => {
  try {
    const message = String(req.body.message || "").trim();
    if (message.length < 1 || message.length > 3000) {
      return res.status(400).json({ success: false, message: "Enter a message (maximum 3000 characters)." });
    }
    const ticket = await SupportTicket.findOne({ _id: req.params.id, user: req.user._id });
    if (!ticket) return res.status(404).json({ success: false, message: "Support conversation not found." });
    ticket.messages.push({ sender: req.user._id, senderRole: "customer", message });
    if (ticket.status === "resolved" || ticket.status === "closed") ticket.status = "open";
    await ticket.save();
    return res.status(201).json({ success: true, ticket, message: "Your reply was sent to support." });
  } catch (error) {
    console.error("Customer support reply error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to send your reply." });
  }
});

module.exports = router;
