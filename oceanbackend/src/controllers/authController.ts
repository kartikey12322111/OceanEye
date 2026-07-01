import { Request, Response } from 'express';
import User from '../models/User';
import {
  signupSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '../validators/auth';
import { validate } from '../middleware/validate';
import { env } from '../config/env';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  createOpaqueToken,
  hashToken,
} from '../utils/tokens';
import {
  sendVerificationEmail,
  sendPasswordResetEmail,
} from '../services/emailService';

const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000; // 1h

/** Shape of the user object returned to clients (never includes secrets). */
const publicUser = (user: any) => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
  isVerified: user.isVerified,
  createdAt: user.createdAt,
});

/**
 * Issue a fresh access + refresh token pair and persist the hashed refresh
 * token against the user so it can later be rotated or revoked.
 */
const issueTokens = async (user: any): Promise<{ token: string; refreshToken: string }> => {
  const token = signAccessToken(user._id.toString());
  const refreshToken = signRefreshToken(user._id.toString());
  await User.updateOne(
    { _id: user._id },
    { $push: { refreshTokens: hashToken(refreshToken) } }
  );
  return { token, refreshToken };
};

/** Best-effort: generate a verification token, store its hash, and email it. */
const dispatchVerificationEmail = async (user: any): Promise<void> => {
  const { raw, hash } = createOpaqueToken();
  user.emailVerificationToken = hash;
  user.emailVerificationExpires = new Date(Date.now() + EMAIL_VERIFY_TTL_MS);
  await user.save();
  const verifyUrl = `${env.frontendUrl}/verify-email?token=${raw}`;
  // Don't block signup on mail delivery; log failures and move on.
  sendVerificationEmail(user.email, user.name, verifyUrl).catch((e) =>
    console.error('Verification email failed:', e?.message || e)
  );
};

export const signup = [
  validate(signupSchema),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { name, email, password } = req.body;

      const existingUser = await User.findOne({ email });
      if (existingUser) {
        res.status(400).json({ message: 'User already exists with this email' });
        return;
      }

      const user: any = await User.create({ name, email, password });
      await dispatchVerificationEmail(user);
      const { token, refreshToken } = await issueTokens(user);

      res.status(201).json({
        message: 'User created successfully. Check your email to verify your account.',
        token,
        refreshToken,
        user: publicUser(user),
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Error creating user' });
    }
  },
];

export const login = [
  validate(loginSchema),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { email, password } = req.body;

      const user: any = await User.findOne({ email }).select('+password +role');
      if (!user) {
        res.status(401).json({ message: 'Invalid email or password' });
        return;
      }

      if (!user.isActive) {
        res.status(403).json({ message: 'Account is suspended' });
        return;
      }

      const isPasswordValid = await user.comparePassword(password);
      if (!isPasswordValid) {
        res.status(401).json({ message: 'Invalid email or password' });
        return;
      }

      const { token, refreshToken } = await issueTokens(user);

      res.status(200).json({
        message: 'Login successful',
        token,
        refreshToken,
        user: publicUser(user),
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Error during login' });
    }
  },
];

/**
 * Exchange a valid refresh token for a new access token, rotating the refresh
 * token (single-use) to limit the blast radius of a leaked token.
 */
export const refresh = async (req: Request, res: Response): Promise<void> => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      res.status(400).json({ message: 'Refresh token required' });
      return;
    }

    let payload: { userId: string };
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      res.status(401).json({ message: 'Invalid or expired refresh token' });
      return;
    }

    const presentedHash = hashToken(refreshToken);
    const user: any = await User.findById(payload.userId).select('+refreshTokens +role');
    if (!user || !user.refreshTokens.includes(presentedHash)) {
      // Token isn't recognised: it was already rotated/revoked, or forged.
      res.status(401).json({ message: 'Invalid or expired refresh token' });
      return;
    }
    if (!user.isActive) {
      res.status(403).json({ message: 'Account is suspended' });
      return;
    }

    // Rotate: drop the presented token, issue a brand-new pair.
    const newRefresh = signRefreshToken(user._id.toString());
    await User.updateOne(
      { _id: user._id },
      {
        $pull: { refreshTokens: presentedHash },
        $push: { refreshTokens: hashToken(newRefresh) },
      }
    );
    const token = signAccessToken(user._id.toString());

    res.status(200).json({ token, refreshToken: newRefresh, user: publicUser(user) });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error refreshing token' });
  }
};

/** Revoke a single refresh token (logout of the current device). */
export const logout = async (req: Request, res: Response): Promise<void> => {
  try {
    const { refreshToken } = req.body;
    if (refreshToken) {
      await User.updateOne(
        { refreshTokens: hashToken(refreshToken) },
        { $pull: { refreshTokens: hashToken(refreshToken) } }
      );
    }
    res.status(200).json({ message: 'Logged out' });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error during logout' });
  }
};

/** Confirm an email-verification token. */
export const verifyEmail = async (req: Request, res: Response): Promise<void> => {
  try {
    const token = (req.body?.token || req.query?.token) as string | undefined;
    if (!token) {
      res.status(400).json({ message: 'Verification token required' });
      return;
    }

    const user: any = await User.findOne({
      emailVerificationToken: hashToken(token),
      emailVerificationExpires: { $gt: new Date() },
    }).select('+emailVerificationToken +emailVerificationExpires');

    if (!user) {
      res.status(400).json({ message: 'Verification link is invalid or has expired' });
      return;
    }

    user.isVerified = true;
    user.emailVerificationToken = undefined;
    user.emailVerificationExpires = undefined;
    await user.save();

    res.status(200).json({ message: 'Email verified successfully' });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error verifying email' });
  }
};

/** Re-send a verification email for the authenticated user. */
export const resendVerification = async (req: Request, res: Response): Promise<void> => {
  try {
    const authUser = (req as any).user;
    if (!authUser) {
      res.status(401).json({ message: 'Authentication required' });
      return;
    }
    const user: any = await User.findById(authUser._id).select(
      '+emailVerificationToken +emailVerificationExpires'
    );
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }
    if (user.isVerified) {
      res.status(400).json({ message: 'Email is already verified' });
      return;
    }
    await dispatchVerificationEmail(user);
    res.status(200).json({ message: 'Verification email sent' });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Error sending verification email' });
  }
};

/**
 * Start a password reset. Always responds 200 with the same message regardless
 * of whether the email exists, so the endpoint can't be used to enumerate users.
 */
export const forgotPassword = [
  validate(forgotPasswordSchema),
  async (req: Request, res: Response): Promise<void> => {
    const genericResponse = {
      message: 'If an account exists for that email, a reset link has been sent.',
    };
    try {
      const { email } = req.body;
      const user: any = await User.findOne({ email });
      if (user) {
        const { raw, hash } = createOpaqueToken();
        user.passwordResetToken = hash;
        user.passwordResetExpires = new Date(Date.now() + PASSWORD_RESET_TTL_MS);
        await user.save();
        const resetUrl = `${env.frontendUrl}/reset-password?token=${raw}`;
        sendPasswordResetEmail(user.email, user.name, resetUrl).catch((e) =>
          console.error('Password reset email failed:', e?.message || e)
        );
      }
      res.status(200).json(genericResponse);
    } catch (error: any) {
      // Even on error, avoid leaking whether the account exists.
      res.status(200).json(genericResponse);
    }
  },
];

/** Complete a password reset using the emailed token. */
export const resetPassword = [
  validate(resetPasswordSchema),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { token, password } = req.body;

      const user: any = await User.findOne({
        passwordResetToken: hashToken(token),
        passwordResetExpires: { $gt: new Date() },
      }).select('+passwordResetToken +passwordResetExpires');

      if (!user) {
        res.status(400).json({ message: 'Reset link is invalid or has expired' });
        return;
      }

      user.password = password; // pre-save hook hashes it
      user.passwordResetToken = undefined;
      user.passwordResetExpires = undefined;
      // Invalidate every existing session: a reset should log out all devices.
      user.refreshTokens = [];
      await user.save();

      res.status(200).json({ message: 'Password has been reset. Please log in.' });
    } catch (error: any) {
      res.status(500).json({ message: error.message || 'Error resetting password' });
    }
  },
];
