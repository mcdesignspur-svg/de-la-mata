export default function handler(_req, res) {
  const authUrl = process.env.VITE_NEON_AUTH_URL || process.env.NEON_AUTH_BASE_URL || '';
  const dataApiUrl = process.env.VITE_NEON_DATA_API_URL || process.env.NEON_DATA_API_URL || '';
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ authUrl, dataApiUrl });
}
