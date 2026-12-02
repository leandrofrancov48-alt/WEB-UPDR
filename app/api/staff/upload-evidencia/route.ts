import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-auth";

const cloudinary = (require("cloudinary") as any).v2;

if (process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
  cloudinary.config({
    cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
}

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const ALLOWED_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "heic",
  "heif",
  "avif",
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
]);

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/pjpeg",
  "image/png",
  "image/x-png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "image/avif",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/octet-stream",
]);

export async function POST(req: Request) {
  try {
    const ctx = await getStaffContext();
    if (!ctx.isStaff && !ctx.isAdminPagos) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No se recibió ningún archivo" }, { status: 400 });
    }

    if (file.size === 0) {
      return NextResponse.json({ error: "El archivo está vacío" }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "El archivo supera el límite máximo de 10 MB" },
        { status: 400 }
      );
    }

    const hasDot = file.name.includes(".");
    const ext = hasDot ? (file.name.split(".").pop() || "").toLowerCase().trim() : "";
    const mime = (file.type || "").toLowerCase().trim();

    // Si tiene extensión, debe estar en la lista permitida.
    // Si un celular/galería sube una foto sin extensión en el nombre, validar por MIME explícito (no octet-stream).
    const validByExt = hasDot && ALLOWED_EXTENSIONS.has(ext);
    const validByMime = Boolean(mime && mime !== "application/octet-stream" && ALLOWED_MIME_TYPES.has(mime));

    if (hasDot && !validByExt) {
      return NextResponse.json(
        {
          error:
            "Formato de archivo no permitido. Solo se aceptan imágenes (JPG, PNG, WEBP, GIF, HEIC), PDF, Word o Excel.",
        },
        { status: 400 }
      );
    }

    if (!hasDot && !validByMime) {
      return NextResponse.json(
        {
          error:
            "Formato de archivo no permitido. Solo se aceptan imágenes (JPG, PNG, WEBP, GIF, HEIC), PDF, Word o Excel.",
        },
        { status: 400 }
      );
    }

    if (mime && !ALLOWED_MIME_TYPES.has(mime)) {
      return NextResponse.json(
        {
          error:
            "Tipo de archivo no permitido. Solo se aceptan imágenes (JPG, PNG, WEBP, GIF, HEIC), PDF, Word o Excel.",
        },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const uploadResult = await new Promise<any>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: "staff-evidencias",
          resource_type: "auto",
          use_filename: true,
          unique_filename: true,
        },
        (error: any, result: any) => {
          if (error) reject(error);
          else resolve(result);
        }
      );
      stream.end(buffer);
    });

    return NextResponse.json({
      url: uploadResult.secure_url,
      publicId: uploadResult.public_id,
      format: uploadResult.format || null,
      resourceType: uploadResult.resource_type || null,
      originalFilename: file.name,
    });
  } catch (err: any) {
    console.error("[upload-evidencia] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Error al subir la evidencia a Cloudinary" },
      { status: 500 }
    );
  }
}
