
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { AdminSetting } = require("../models/AdminRecord");

const router = express.Router();

const crypto = require("crypto");
const PasswordReset = require("../models/PasswordReset");

function appBaseUrl() {
  let base = String(process.env.APP_URL || "https://nupevtu-13zb.vercel.app");
  while (base.endsWith("/")) base = base.slice(0, -1);
  return base;
}

// Basic per-process throttling. Reset tokens are single-use and expire after 30 minutes.
const resetRequests = new Map();
function allowResetRequest(key) {
  const now = Date.now();
  const previous = resetRequests.get(key) || 0;
  if (now - previous < 60_000) return false;
  resetRequests.set(key, now);
  if (resetRequests.size > 5000) {
    for (const [entry, time] of resetRequests) if (now - time > 60_000) resetRequests.delete(entry);
  }
  return true;
}


// CUSTOMER REGISTRATION
router.post("/register", async (req, res) => {
  try {
    const registrationSetting = await AdminSetting.findOne({ key: "newRegistrations" }).lean();
    if (registrationSetting && registrationSetting.value === false) {
      return res.status(403).json({ success: false, message: "New customer registration is temporarily unavailable." });
    }

    const { fullName, email, phone, password } = req.body;

    if (
      !fullName ||
      !email ||
      !phone ||
      !password ||
      typeof fullName !== "string" ||
      typeof email !== "string" ||
      typeof phone !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "All fields are required."
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.trim();
    const normalizedName = fullName.trim();

    if (!normalizedName || !normalizedEmail || !normalizedPhone) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid registration details."
      });
    }

    const existingUser = await User.findOne({
      $or: [
        { email: normalizedEmail },
        { phone: normalizedPhone }
      ]
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email or phone number already registered."
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    // Registration always creates a customer.
    // Users cannot choose their own administrator role.
    const user = await User.create({
      fullName: normalizedName,
      email: normalizedEmail,
      phone: normalizedPhone,
      password: hashedPassword,
      role: "customer"
    });

    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    return res.status(201).json({
      success: true,
      message: "Account created successfully.",
      token,
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        walletBalance: user.walletBalance,
        role: user.role,
        permissions: user.permissions || []
      }
    });

  } catch (error) {
    console.error("Registration error:", error.message);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email or phone number already registered."
      });
    }

    return res.status(500).json({
      success: false,
      message: "Registration failed. Please try again."
    });
  }
});


 // REQUEST PASSWORD RESET
router.post("/forgot-password", async (req, res) => {
  const genericMessage = "If an account exists for that email, a password reset link will be sent.";
  try {
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!email || email.length > 254 || !/^\\S+@\\S+\\.\\S+$/.test(email)) {
      return res.status(200).json({ success: true, message: genericMessage });
    }
    const key = `${req.ip || "unknown"}:${email}`;
    if (!allowResetRequest(key)) return res.status(200).json({ success: true, message: genericMessage });

    const user = await User.findOne({ email, isActive: true });
    if (user && process.env.RESEND_API_KEY && process.env.PASSWORD_RESET_FROM) {
      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      await PasswordReset.deleteMany({ user: user._id });
      await PasswordReset.create({
        user: user._id,
        tokenHash,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000)
      });
      const resetUrl = `${appBaseUrl()}/?resetToken=${rawToken}`;
      const emailResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: process.env.PASSWORD_RESET_FROM,
          to: [user.email],
          subject: "Reset your NupeVtu password",
          html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto"><h2>Reset your NupeVtu password</h2><p>Hello ${String(user.fullName || "Customer").replace(/[&<>"]/g, "")},</p><p>We received a request to reset your NupeVtu password. Use the button below to choose a new password. This link expires in 30 minutes and can only be used once.</p><p><a href="${resetUrl}" style="display:inline-block;background:#2563eb;color:#fff;padding:13px 20px;border-radius:8px;text-decoration:none">Reset password</a></p><p>If you did not request this, you can ignore this email.</p></div>`
        })
      });
      if (!emailResponse.ok) {
        const details = await emailResponse.text().catch(() => "");
        console.error("Password reset email delivery failed:", emailResponse.status, details.slice(0, 500));
        await PasswordReset.deleteMany({ user: user._id });
      }
    } else if (user) {
      console.error("Password recovery email is not configured: set RESEND_API_KEY and PASSWORD_RESET_FROM in Render.");
    }
    return res.status(200).json({ success: true, message: genericMessage });
  } catch (error) {
    console.error("Forgot password error:", error.message);
    return res.status(200).json({ success: true, message: genericMessage });
  }
});

// RESET PASSWORD
router.post("/reset-password", async (req, res) => {
  try {
    const { token, password } = req.body || {};
    if (typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token) ||
        typeof password !== "string" || password.length < 8 || password.length > 128) {
      return res.status(400).json({ success: false, message: "Use a valid reset link and a password of at least 8 characters." });
    }
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const reset = await PasswordReset.findOne({ tokenHash, expiresAt: { $gt: new Date() } });
    if (!reset) return res.status(400).json({ success: false, message: "This password reset link is invalid or has expired. Request a new one." });

    const hashedPassword = await bcrypt.hash(password, 12);
    const user = await User.findOneAndUpdate(
      { _id: reset.user, isActive: true },
      { $set: { password: hashedPassword } },
      { new: true }
    );
    await PasswordReset.deleteMany({ user: reset.user });
    if (!user) return res.status(400).json({ success: false, message: "This account is unavailable. Contact NupeVtu support." });
    return res.json({ success: true, message: "Password updated successfully. You can now log in." });
  } catch (error) {
    console.error("Password reset error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to reset password. Please try again." });
  }
});

// LOGIN
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      !email ||
      !password ||
      typeof email !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required."
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase()
    }).select("+password");

    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: "Invalid login details."
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password
    );

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid login details."
      });
    }

    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    return res.json({
      success: true,
      message: "Login successful.",
      token,
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        walletBalance: user.walletBalance,
        role: user.role,
        permissions: user.permissions || []
      }
    });

  } catch (error) {
    console.error("Login error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Login failed. Please try again."
    });
  }
});

module.exports = router;
