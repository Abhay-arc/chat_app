export const handleFileUpload = (req, res) => {
  if (!req.files && !req.file) {
    return res.status(400).json({ success: false, message: 'No file uploaded' });
  }

  const files = req.files || [req.file];
  const uploaded = files.map((f) => {
    const isImage = f.mimetype.startsWith('image/');
    return {
      url: `/uploads/${f.filename}`,
      name: f.originalname,
      size: f.size,
      type: f.mimetype,
      isImage,
    };
  });

  res.json({
    success: true,
    files: uploaded,
  });
};
