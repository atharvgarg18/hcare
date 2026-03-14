import { z } from "zod";
import { supabaseAdmin } from "../config/supabase.js";
import { HttpError } from "../utils/httpError.js";

const hospitalSchema = z.object({
  name: z.string().min(2),
  city: z.string().min(2),
  latitude: z.coerce.number(),
  longitude: z.coerce.number(),
  address: z.string().min(5)
});

export const listHospitals = async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from("hospitals")
      .select("id, name, city, address, is_active, reliability_score, current_load")
      .order("name");

    if (error) throw new HttpError(500, error.message);
    res.json(data);
  } catch (error) {
    next(error);
  }
};

export const createHospital = async (req, res, next) => {
  try {
    const body = hospitalSchema.parse(req.body);

    const { data, error } = await supabaseAdmin
      .from("hospitals")
      .insert({
        name: body.name,
        city: body.city,
        latitude: body.latitude,
        longitude: body.longitude,
        address: body.address,
        is_active: false
      })
      .select("id, name")
      .single();

    if (error) throw new HttpError(500, error.message);
    res.status(201).json(data);
  } catch (error) {
    next(error);
  }
};

export const approveHospital = async (req, res, next) => {
  try {
    const hospitalId = req.params.hospitalId;
    const { error } = await supabaseAdmin.from("hospitals").update({ is_active: true }).eq("id", hospitalId);

    if (error) throw new HttpError(500, error.message);
    res.json({ approved: true });
  } catch (error) {
    next(error);
  }
};
