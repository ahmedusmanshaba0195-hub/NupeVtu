
const jwt = require("jsonwebtoken");
const User = require("../models/User");

async function protect(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Please log in to continue."
      });
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.userId);

    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: "Your account is unavailable. Please log in again."
      });
    }

    req.user = user;
    next();

  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired login session."
    });
  }
}

// Allows administrators and Super Admins.
function adminOnly(req, res, next) {
  if (
    !req.user ||
    !["admin", "super_admin"].includes(req.user.role)
  ) {
    return res.status(403).json({
      success: false,
      message: "Administrator access only."
    });
  }

  next();
}

// Allows only the Super Admin.
function superAdminOnly(req, res, next) {
  if (!req.user || req.user.role !== "super_admin") {
    return res.status(403).json({
      success: false,
      message: "Super Admin access only."
    });
  }

  next();
}

// Checks individual staff permissions.
function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.user || !["admin", "super_admin"].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Administrator access only."
      });
    }

    if (req.user.role === "super_admin") {
      return next();
    }

    if (!req.user.permissions.includes(permission)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission for this action."
      });
    }

    next();
  };
}

module.exports = {
  protect,
  adminOnly,
  superAdminOnly,
  requirePermission
};
