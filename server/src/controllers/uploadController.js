import path from 'path';
import { put } from '@vercel/blob';
import { useBlobUpload } from '../middlewares/upload.js';

export const handleFileUpload = async (req, res, next) => {
  try {
    if (!req.files && !req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    const files = req.files || [req.file];

    if (useBlobUpload) {
      const uploaded = await Promise.all(
        files.map(async (f) => {
          const ext = path.extname(f.originalname);
          const baseName = path.basename(f.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
          const safeName = `${baseName}-${Date.now()}${ext}`;
          const blob = await put(`teamspace/uploads/${safeName}`, f.buffer, {
            access: 'private',
            addRandomSuffix: true,
            contentType: f.mimetype || 'application/octet-stream',
          });
          return {
            url: `/uploads/blob?pathname=${encodeURIComponent(blob.pathname)}`,
            name: f.originalname,
            size: f.size,
            type: f.mimetype,
            isImage: f.mimetype.startsWith('image/'),
          };
        })
      );

      return res.json({ success: true, files: uploaded });
    }

    const uploaded = files.map((f) => ({
      url: `/uploads/${f.filename}`,
      name: f.originalname,
      size: f.size,
      type: f.mimetype,
      isImage: f.mimetype.startsWith('image/'),
    }));

    return res.json({ success: true, files: uploaded });
  } catch (err) {
    return next(err);
  }
};
