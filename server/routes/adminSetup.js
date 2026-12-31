
const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const User = require("../models/User");

const router = express.Router();

router.post("/setup", async (req, res) => {
  let session;

  try {
    const {
      fullName,
      email,
      phone,
      password,
      setupSecret
    } = req.body;

    if (!fullName || !email || !phone || !password || !setupSecret) {
      return res.status(400).json({
        success: false,
        message: "All fields are required."
      });
    }

    const expectedSecret = process.env.SUPER_ADMIN_SETUP_SECRET;

    if (!expectedSecret) {
      return res.status(503).json({
        success: false,
        message: "Admin setup is not configured."
      });
    }

    const supplied = Buffer.from(String(setupSecret));
    const expected = Buffer.from(expectedSecret);

    if (
      supplied.length !== expected.length ||
      !crypto.timingSafeEqual(supplied, expected)
    ) {
      return res.status(403).json({
        success: false,
        message: "Invalid setup credentials."
      });
    }

    const cleanName = String(fullName).trim();
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanPhone = String(phone).trim();

    if (
      cleanName.length < 2 ||
      cleanName.length > 80 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ||
      cleanPhone.length < 7 ||
      cleanPhone.length > 20 ||
      String(password).length < 12
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid details. Password must contain at least 12 characters."
      });
    }

    if (await User.exists({ $or: [
      { email: cleanEmail },
      { phone: cleanPhone }
    ] })) {
      return res.status(409).json({
        success: false,
        message: "Email or phone number is already registered."
      });
    }

    const hashedPassword = await bcrypt.hash(String(password), 12);

    session = await mongoose.startSession();

    let createdUser;

    await session.withTransaction(async () => {
      const existingSuperAdmin = await User.countDocuments({
        role: "super_admin"
      }).session(session);

      if (existingSuperAdmin > 0) {
        throw new Error("SUPER_ADMIN_ALREADY_EXISTS");
      }

      createdUser = new User({
        fullName: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        password: hashedPassword,
        role: "super_admin",
        permissions: [],
        isActive: true
      });

      await createdUser.save({ session });

      // This unique lock prevents a second initial setup.
      await mongoose.connection
        .collection("adminsetuplocks")
        .insertOne(
          {
            _id: "initial-super-admin",
            completedAt: new Date(),
            userId: createdUser._id
          },
          { session }
        );
    });

    const token = jwt.sign(
      { userId: createdUser._id },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    return res.status(201).json({
      success: true,
      message: "Super Admin account created successfully.",
      token,
      user: {
        id: createdUser._id,
        fullName: createdUser.fullName,
        email: createdUser.email,
        role: createdUser.role
      }
    });

  } catch (error) {
    if (error.message === "SUPER_ADMIN_ALREADY_EXISTS") {
      return res.status(409).json({
        success: false,
        message: "Initial Super Admin setup has already been completed."
      });
    }

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Setup has already been completed or these details are already registered."
      });
    }

    console.error("Super Admin setup error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Super Admin setup failed. Please try again."
    });

  } finally {
    if (session) {
      await session.endSession();
    }
  }
});

module.exports = router;
