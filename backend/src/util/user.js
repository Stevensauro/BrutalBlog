import sharp from "sharp";
import { v2 as cloudinary } from "cloudinary";

cloudinary.config({ secure: true });

const avatarUploadOptions = {
  upload_preset: "brutalblog_avatar_upload",
  overwrite: true,
  invalidate: true,
};

const blogUploadOptions = {
  upload_preset: "brutalblog_blog_upload",
  overwrite: true,
  invalidate: true,
};

// Delete only an avatar ID that the server previously stored for this user.
export const deleteAvatar = (publicId) =>
  cloudinary.uploader.destroy(publicId, {
    resource_type: "image",
    invalidate: true,
  });

// Post images use the same Cloudinary image-deletion options as avatars.
export const deleteBlogImage = deleteAvatar;

const uploadAvatarMiddleware = async (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({ message: "Please choose an image." });
  }

  // Check what Sharp actually decoded before converting it to WebP.
  const image = sharp(req.file.buffer, { limitInputPixels: 20_000_000 });
  const { format } = await image.metadata();
  if (!["jpeg", "png", "webp"].includes(format)) {
    return res
      .status(415)
      .json({ message: "Upload a JPEG, PNG, or WebP image." });
  }

  const buffer = await sharp(req.file.buffer, {
    limitInputPixels: 20_000_000,
  })
    .resize(512, 512, {
      fit: "cover",
      position: "centre",
      withoutEnlargement: true,
    })
    .webp({ quality: 80 })
    .toBuffer();

  if (buffer.length > 1_000_000) {
    return res.status(422).json({
      message:
        "The processed avatar is too large. Please choose another image.",
    });
  }
  try {
    const uploadResponse = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        avatarUploadOptions,
        (error, result) => {
          if (error) return reject(error);
          if (!result)
            return reject(new Error("Cloudinary returned no result."));
          resolve(result);
        },
      );

      stream.on("error", reject);
      stream.end(buffer);
    });

    req.uploadResponse = uploadResponse;
    return next();
  } catch (error) {
    return next(error);
  }
};

const uploadBlogImagesMiddleware = async (req, res, next) => {
  if (!req.files?.length) {
    return res.status(400).json({ message: "Please choose at least one image." });
  }

  // Validate and resize the entire batch before storing anything in Cloudinary.
  const buffers = [];
  for (const file of req.files) {
    try {
      const image = sharp(file.buffer, { limitInputPixels: 20_000_000 });
      const { format } = await image.metadata();
      if (!["jpeg", "png", "webp"].includes(format)) {
        return res
          .status(415)
          .json({ message: "Upload JPEG, PNG, or WebP images only." });
      }

      const buffer = await image
        .resize(1600, 1600, {
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 80 })
        .toBuffer();

      if (buffer.length > 1_000_000) {
        return res.status(422).json({
          message: "A processed image is too large. Please choose another image.",
        });
      }
      buffers.push(buffer);
    } catch (error) {
      // Sharp rejects corrupt files and images exceeding the pixel limit.
      return res.status(415).json({ message: "One image could not be processed." });
    }
  }

  const uploaded = [];
  try {
    // Upload in selection order so the returned URLs keep that same order.
    for (const buffer of buffers) {
      const uploadResponse = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          blogUploadOptions,
          (error, result) => {
            if (error) return reject(error);
            if (!result)
              return reject(new Error("Cloudinary returned no result."));
            resolve(result);
          },
        );

        stream.on("error", reject);
        stream.end(buffer);
      });
      uploaded.push(uploadResponse);
    }

    req.uploadResponses = uploaded;
    return next();
  } catch (error) {
    // A failed batch should not leave its earlier successful uploads behind.
    const cleanup = await Promise.allSettled(
      uploaded.map(({ public_id }) =>
        cloudinary.uploader.destroy(public_id, { resource_type: "image" }),
      ),
    );
    for (const result of cleanup) {
      if (result.status === "rejected") {
        console.error("Could not clean up a failed blog image upload:", result.reason);
      }
    }
    return next(error);
  }
};

export { uploadAvatarMiddleware as uploadAvatar };
export { uploadBlogImagesMiddleware as uploadBlogImages };
