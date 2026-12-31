const express = require("express");
const { Announcement } = require("../models/AdminRecord");

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const announcements = await Announcement.find({ isActive: true, audience: { $in: ["all", "customers"] } })
      .select("title message createdAt").sort({ createdAt: -1 }).limit(20).lean();
    return res.json({ success: true, announcements });
  } catch (error) {
    console.error("Public announcements error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load announcements." });
  }
});

module.exports = router;
