import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { supabaseAdmin } from "../config/supabase.js";
import { env } from "../config/env.js";
import { HttpError } from "../utils/httpError.js";
import { createOtp, verifyOtp } from "../services/otpService.js";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6)
});

const issueToken = (user) =>
  jwt.sign(
    {
      sub: user.id,
      role: user.role,
      hospitalId: user.hospital_id
    },
    env.JWT_SECRET,
    { expiresIn: "12h" }
  );

export const login = async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);

    const { data: user, error } = await supabaseAdmin
      .from("app_users")
      .select("id, email, role, hospital_id, password_hash")
      .eq("email", body.email)
      .maybeSingle();

    if (error) throw new HttpError(500, error.message);
    if (!user) throw new HttpError(401, "Invalid credentials");

    const passwordOk =
      user.password_hash?.startsWith("$2")
        ? await bcrypt.compare(body.password, user.password_hash)
        : user.password_hash === body.password;

    if (!passwordOk) throw new HttpError(401, "Invalid credentials");

    const token = issueToken(user);

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        hospitalId: user.hospital_id
      }
    });
  } catch (error) {
    next(error);
  }
};

const otpRequestSchema = z.object({
  phone: z.string().min(10)
});

export const requestOtp = async (req, res, next) => {
  try {
    const body = otpRequestSchema.parse(req.body);
    const result = await createOtp(body.phone);

    res.json({
      message: "OTP generated",
      sessionToken: result.token,
      expiresAt: result.expiresAt,
      devOtp: process.env.NODE_ENV === "production" ? undefined : result.code
    });
  } catch (error) {
    next(error);
  }
};

const otpVerifySchema = z.object({
  phone: z.string().min(10),
  sessionToken: z.string().min(8),
  otpCode: z.string().length(6)
});

export const verifyOtpCode = async (req, res, next) => {
  try {
    const body = otpVerifySchema.parse(req.body);

    await verifyOtp({
      phone: body.phone,
      token: body.sessionToken,
      code: body.otpCode
    });

    res.json({ verified: true });
  } catch (error) {
    next(error);
  }
};
