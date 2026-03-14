import crypto from "crypto";
import dayjs from "dayjs";
import { supabaseAdmin } from "../config/supabase.js";
import { env } from "../config/env.js";
import { HttpError } from "../utils/httpError.js";

const makeOtpCode = () => String(Math.floor(100000 + Math.random() * 900000));

export const createOtp = async (phone) => {
  const code = makeOtpCode();
  const token = crypto.randomBytes(24).toString("hex");
  const expiresAt = dayjs().add(env.OTP_EXPIRY_MINUTES, "minute").toISOString();

  const { error } = await supabaseAdmin.from("otp_verifications").insert({
    phone,
    otp_code: code,
    session_token: token,
    expires_at: expiresAt,
    is_verified: false
  });

  if (error) {
    throw new HttpError(500, `Failed to create OTP: ${error.message}`);
  }

  return { code, token, expiresAt };
};

export const verifyOtp = async ({ phone, token, code }) => {
  const { data, error } = await supabaseAdmin
    .from("otp_verifications")
    .select("id, expires_at, is_verified")
    .eq("phone", phone)
    .eq("session_token", token)
    .eq("otp_code", code)
    .maybeSingle();

  if (error) {
    throw new HttpError(500, `Failed to verify OTP: ${error.message}`);
  }

  if (!data) {
    throw new HttpError(400, "Invalid OTP details");
  }

  if (dayjs(data.expires_at).isBefore(dayjs())) {
    throw new HttpError(400, "OTP has expired");
  }

  if (data.is_verified) {
    return true;
  }

  const { error: updateError } = await supabaseAdmin
    .from("otp_verifications")
    .update({ is_verified: true, verified_at: dayjs().toISOString() })
    .eq("id", data.id);

  if (updateError) {
    throw new HttpError(500, `Failed to update OTP status: ${updateError.message}`);
  }

  return true;
};

export const assertVerifiedOtpSession = async ({ phone, token }) => {
  const { data, error } = await supabaseAdmin
    .from("otp_verifications")
    .select("id, is_verified, expires_at")
    .eq("phone", phone)
    .eq("session_token", token)
    .maybeSingle();

  if (error) {
    throw new HttpError(500, `Failed to validate OTP session: ${error.message}`);
  }

  if (!data || !data.is_verified || dayjs(data.expires_at).isBefore(dayjs())) {
    throw new HttpError(400, "Phone number is not verified");
  }
};
