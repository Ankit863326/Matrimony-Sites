import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { v2 as cloudinary } from "cloudinary";
import { env } from "../config/env.js";
import { AppError } from "../utils/http.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const uploadDir = path.join(root, "uploads");
const cloudinaryReady = Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);
if (cloudinaryReady) cloudinary.config({ cloud_name: env.CLOUDINARY_CLOUD_NAME, api_key: env.CLOUDINARY_API_KEY, api_secret: env.CLOUDINARY_API_SECRET, secure: true });

export async function uploadProfileImage(file: Express.Multer.File): Promise<{ url: string; publicId?: string }> {
  if (!file.mimetype.startsWith("image/") || file.size > 5 * 1024 * 1024) throw new AppError(422, "Upload a valid image up to 5 MB.", "INVALID_IMAGE");
  if (cloudinaryReady) {
    const result = await new Promise<{ secure_url: string; public_id: string }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({ folder: "lovely-friendship-club/profiles", resource_type: "image", transformation: [{ width: 1400, height: 1400, crop: "limit" }] }, (error, value) => error || !value ? reject(error || new Error("Cloudinary upload failed")) : resolve(value));
      stream.end(file.buffer);
    });
    return { url: result.secure_url, publicId: result.public_id };
  }
  if (env.NODE_ENV === "production") throw new AppError(503, "Photo storage is not configured.", "MEDIA_UNAVAILABLE");
  await mkdir(uploadDir, { recursive: true });
  const extension = file.mimetype === "image/png" ? ".png" : file.mimetype === "image/webp" ? ".webp" : ".jpg";
  const filename = `${randomUUID()}${extension}`; await writeFile(path.join(uploadDir, filename), file.buffer);
  return { url: `/uploads/${filename}` };
}
