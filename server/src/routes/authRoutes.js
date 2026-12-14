import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import * as auth from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';

const router = Router();

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 50, standardHeaders: true, legacyHeaders: false });

router.post('/register', authLimiter, auth.register);
router.post('/login', authLimiter, auth.login);
router.post('/logout', auth.logout);
router.get('/me', requireAuth, auth.me);
router.put('/me', requireAuth, auth.updateProfile);
router.post('/password-reset', authLimiter, auth.requestPasswordReset);
router.post('/password-reset/confirm', authLimiter, auth.resetPassword);
router.put('/password', requireAuth, auth.changePassword);
router.put('/email', requireAuth, auth.changeEmail);
router.post('/verify-email', auth.verifyEmail);
router.post('/resend-verification', requireAuth, auth.resendVerification);
router.post('/avatar', requireAuth, upload.single('avatar'), (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
  res.json({ avatarUrl: `/uploads/${req.file.filename}` });
});
router.post('/banner', requireAuth, upload.single('banner'), (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
  res.json({ bannerUrl: `/uploads/${req.file.filename}` });
});
router.delete('/me', requireAuth, auth.deleteAccount);

// GET /api/auth/providers — which sign-in methods are actually configured.
// The client renders a Google button only when credentials exist, so we never
// show a login option that cannot work.
router.get('/providers', (_req, res) => {
  res.json({
    google: !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET,
    password: true,
  });
});

export default router;
