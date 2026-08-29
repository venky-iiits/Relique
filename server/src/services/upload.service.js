import { cloudinary, isCloudinaryConfigured } from '../config/cloudinary.js';
import { AppError } from '../utils/AppError.js';

export async function uploadToCloudinary(buffer, folder, resourceType = 'image') {
  if (!isCloudinaryConfigured()) {
    return {
      url: `https://placehold.co/600x400?text=Relique`,
      publicId: `local/${Date.now()}`,
    };
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: `relique/${folder}`, resource_type: resourceType },
      (err, result) => {
        if (err) reject(new AppError('Upload failed', 500, 'UPLOAD_FAILED'));
        else resolve({ url: result.secure_url, publicId: result.public_id });
      }
    );
    stream.end(buffer);
  });
}

export async function uploadMultipleFiles(files, folder, resourceType = 'image') {
  const results = [];
  for (const file of files) {
    const uploaded = await uploadToCloudinary(file.buffer, folder, resourceType);
    results.push({
      ...uploaded,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
    });
  }
  return results;
}

export async function deleteFromCloudinary(publicId) {
  if (!isCloudinaryConfigured() || !publicId) return;
  await cloudinary.uploader.destroy(publicId);
}
