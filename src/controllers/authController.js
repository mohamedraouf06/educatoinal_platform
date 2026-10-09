import "dotenv/config";
import { randomBytes, createHash } from "node:crypto";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { Resend } from "resend";
import { User } from "../models/models.js";

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error(
    "❌ JWT_SECRET is not defined in the environment variables (.env). Server cannot start without it.",
  );
}

const resend = new Resend(process.env.RESEND_API_KEY);

const CLIENT_URL =
  process.env.CLIENT_URL || "https://educatoinal-platform-frontend.vercel.app";

export const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    const existingUser = await User.findOne({ email }).select("_id").lean();
    if (existingUser) {
      return res
        .status(400)
        .json({ message: "This email is already registered!" });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = new User({
      name,
      email,
      password: hashedPassword,
      role: "student",
    });

    await newUser.save();

    res
      .status(201)
      .json({ message: "User registered successfully!", status: "success" });
  } catch (error) {
    res.status(500).json({ message: "Server Error", error: error.message });
  }
};

export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: "Invalid Email or Password!" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid Email or Password!" });
    }

    const token = jwt.sign({ userId: user._id, role: user.role }, JWT_SECRET, {
      expiresIn: "7d",
    });

    res.status(200).json({
      message: "Logged in successfully!",
      status: "success",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Server Error", error: error.message });
  }
};

export const getUserProfile = async (req, res) => {
  try {
    const currentuser = await User.findById(req.user.userId)
      .select("-password")
      .lean();
    if (!currentuser) {
      return res.status(404).json({ message: "User not found" });
    }
    res.status(200).json({ status: "success", user: currentuser });
  } catch (error) {
    res.status(500).json({ message: "Server Error", error: error.message });
  }
};

export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });

    if (!user) {
      return res.json({
        success: true,
        message: "لو الإيميل مسجل عندنا، هتوصلك رسالة بالتعليمات.",
      });
    }

    const resetToken = randomBytes(32).toString("hex");
    const hashedToken = createHash("sha256").update(resetToken).digest("hex");

    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpires = Date.now() + 15 * 60 * 1000;
    await user.save();

    const resetUrl = `${CLIENT_URL}/reset-password/${resetToken}`;

    try {
      const { error: sendError } = await resend.emails.send({
        from: "German Academy <onboarding@resend.dev>",
        to: [user.email],
        subject: "Reset your password",
        html: `
          <div style="font-family: sans-serif; line-height: 1.6;">
            <h2>Password Reset Request</h2>
            <p>Hi ${user.name || "there"},</p>
            <p>We received a request to reset your password. This link expires in 15 minutes.</p>
            <p>
              <a href="${resetUrl}" style="background:#7c3aed;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none;">
                Reset Password
              </a>
            </p>
            <p>If you didn't request this, you can safely ignore this email.</p>
          </div>
        `,
      });

      if (sendError) {
        console.error("❌ Resend API returned an error:", sendError);
      }
    } catch (emailError) {
      console.error("❌ Failed to send reset email via Resend:", emailError);
    }

    res.json({
      success: true,
      message:
        "لو الإيميل مسجل عندنا، هتوصلك رسالة بالتعليمات لإعادة تعيين كلمة السر.",
    });
  } catch (err) {
    console.error("Forgot Password Error:", err);
    res.status(500).json({ success: false, message: "حدث خطأ في السيرفر" });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const { token } = req.params;
    const { newPassword } = req.body;

    const hashedToken = createHash("sha256").update(token).digest("hex");

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: Date.now() },
    });

    if (!user) {
      return res
        .status(400)
        .json({ success: false, message: "الرابط غير صالح أو انتهت صلاحيته." });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    res.json({
      success: true,
      message: "تم تغيير كلمة السر بنجاح! يمكنك التسجيل الآن.",
    });
  } catch (err) {
    console.error("Reset Password Error:", err);
    res.status(500).json({ success: false, message: "حدث خطأ في السيرفر" });
  }
};
