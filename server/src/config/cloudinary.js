import { v2 as cloudinary } from 'cloudinary';
import { env } from './env.js';

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
  });
}

export { cloudinary };

export function isCloudinaryConfigured() {
  return Object.values(env.cloudinary).every(value => value && !value.startsWith('your_'));
}
