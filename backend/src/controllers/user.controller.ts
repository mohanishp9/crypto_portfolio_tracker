import { Request, Response } from "express";
import crypto from "crypto";
import User from "../models/User.model";
import Transaction from "../models/Transaction.model";
import WatchlistItem from "../models/WatchlistItem.model";
import PriceAlert from "../models/PriceAlert.model";
import PortfolioSnapshot from "../models/PortfolioSnapshot.model";
import RefreshToken from "../models/RefreshToken.model";
import { redis } from "../config/redis";
import { getPostHogClient } from "../utils/posthog";
import {
    updateNameSchema,
    initiateEmailChangeSchema,
    changePasswordSchema,
    initiateAccountDeletionSchema,
    verifyActionOtpSchema,
} from "../utils/validation";
import { sendTransactionalEmail } from "../services/email.service";
import { asyncHandler } from "../utils/asyncHandler";



// Utility for throwing async errors inside asyncHandler
const throwError = (res: Response, status: number, message: string) => {
    res.status(status);
    throw new Error(message);
};

// ---------------------------------------------------------
// CHECK NAME AVAILABILITY
// GET /api/users/me/check-name?name=xyz
// ---------------------------------------------------------
export const checkNameController = asyncHandler(async (req: Request, res: Response) => {
    const { name } = req.query;
    if (!name || typeof name !== 'string') {
        res.status(400).json({ available: false, message: "Name query parameter is required" });
        return;
    }

    // Check exact name without lowercase if it's display name, but user wanted uniqueness. Let's assume unique case-insensitive or not. Wait, MongoDB name isn't lowercase by default. We'll use case-insensitive query.
    // Escape regex characters to prevent ReDoS
    const escapedName = name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const userExists = await User.findOne({ name: { $regex: new RegExp(`^${escapedName}$`, 'i') } });
    res.status(200).json({ available: !userExists });
});

// ---------------------------------------------------------
// UPDATE NAME
// PUT /api/users/me/name
// ---------------------------------------------------------
export const updateNameController = asyncHandler(async (req: Request, res: Response) => {
    const validatedData = updateNameSchema.safeParse(req.body);
    if (!validatedData.success) {
        res.status(400).json({
            success: false,
            message: "Validation Error",
            errors: validatedData.error.flatten().fieldErrors,
        });
        return;
    }

    const { name } = validatedData.data;

    if (!req.user || !req.user._id) {
        return throwError(res, 401, "Not authorized");
    }

    const escapedName = name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const existingUser = await User.findOne({ name: { $regex: new RegExp(`^${escapedName}$`, 'i') } });
    if (existingUser && existingUser._id?.toString() !== req.user._id.toString()) {
        res.status(409).json({ success: false, message: "Name is already taken." });
        return;
    }

    const updatedUser = await User.findByIdAndUpdate(
        req.user._id,
        { name: name.trim() },
        { new: true }
    ).select("-password");

    if (!updatedUser) {
        return throwError(res, 404, "User not found");
    }

    res.status(200).json({ success: true, user: updatedUser });
});

// ---------------------------------------------------------
// CHANGE PASSWORD
// PUT /api/users/me/password
// ---------------------------------------------------------
export const changePasswordController = asyncHandler(async (req: Request, res: Response) => {
    const validatedData = changePasswordSchema.safeParse(req.body);
    if (!validatedData.success) {
        res.status(400).json({
            success: false,
            message: "Validation Error",
            errors: validatedData.error.flatten().fieldErrors,
        });
        return;
    }

    const { currentPassword, newPassword } = validatedData.data;

    if (!req.user || !req.user._id) {
        return throwError(res, 401, "Not authorized");
    }

    const user = await User.findById(req.user._id);
    if (!user) {
        return throwError(res, 404, "User not found");
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
        res.status(401).json({ success: false, message: "Invalid current password" });
        return;
    }

    // Assign new password, pre-save hook will hash it
    user.password = newPassword;
    await user.save();

    // Invalidate all other refresh tokens for security
    const refreshToken = req.cookies.refreshToken;
    if (refreshToken) {
        await RefreshToken.deleteMany({ userId: user._id.toString(), tokenHash: { $ne: refreshToken } }); // Just wipe all to be safe, tokenHash logic is slightly different
        await RefreshToken.deleteMany({ userId: user._id.toString() }); // Let's just revoke all sessions
    } else {
        await RefreshToken.deleteMany({ userId: user._id.toString() });
    }

    res.status(200).json({ success: true, message: "Password updated successfully. Please log in again." });
});

// ---------------------------------------------------------
// INITIATE EMAIL CHANGE
// POST /api/users/me/email/initiate
// ---------------------------------------------------------
export const initiateEmailChangeController = asyncHandler(async (req: Request, res: Response) => {
    const validatedData = initiateEmailChangeSchema.safeParse(req.body);
    if (!validatedData.success) {
        res.status(400).json({
            success: false,
            message: "Validation Error",
            errors: validatedData.error.flatten().fieldErrors,
        });
        return;
    }

    const { currentPassword, newEmail } = validatedData.data;

    if (!req.user || !req.user._id) {
        return throwError(res, 401, "Not authorized");
    }

    const user = await User.findById(req.user._id);
    if (!user) {
        return throwError(res, 404, "User not found");
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
        res.status(401).json({ success: false, message: "Invalid current password" });
        return;
    }

    const existingUserWithEmail = await User.findOne({ email: newEmail.toLowerCase() });
    if (existingUserWithEmail) {
        res.status(409).json({ success: false, message: "Email is already in use by another account." });
        return;
    }

    // Generate OTP
    const otp = crypto.randomInt(100000, 1000000).toString();

    const redisKey = `email_change:otp:${req.user._id}`;
    if (!redis) {
        return throwError(res, 500, "Redis is not connected.");
    }

    const payload = JSON.stringify({
        newEmail: newEmail.toLowerCase(),
        otp,
        attempts: 3
    });

    await redis.set(redisKey, payload, 'EX', 600); // 10 minutes

    if (process.env.NODE_ENV === "development") {
        console.log(`[Development OTP] Email Update OTP for ${newEmail}: ${otp}`);
    }

    // Send Email to NEW email
    const emailSent = await sendTransactionalEmail({
        to: newEmail,
        recipientName: user.name,
        subject: "Verify Your New Email Address - CypherSight",
        htmlContent: `
            <div style="font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #fafafa; padding: 40px 20px; color: #171717;">
                <div style="max-width: 500px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 6px; padding: 32px;">
                    <h1 style="font-size: 20px; font-weight: 600; margin-top: 0; margin-bottom: 24px; color: #171717;">CypherSight</h1>
                    <h2 style="font-size: 18px; font-weight: 600; margin-top: 0; margin-bottom: 16px;">Verify your new email</h2>
                    <p style="font-size: 14px; color: #52525b; line-height: 1.6; margin-bottom: 24px;">You recently requested to change your CypherSight account email to this address. Use the verification code below to confirm this change.</p>
                    <div style="background-color: #f4f4f5; border: 1px solid #e4e4e7; border-radius: 6px; padding: 24px; text-align: center; margin-bottom: 24px;">
                        <span style="font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 32px; font-weight: 600; letter-spacing: 0.25em; color: #171717;">${otp}</span>
                    </div>
                    <p style="font-size: 12px; color: #71717a; margin-bottom: 4px;">This code will expire in 10 minutes.</p>
                    <p style="font-size: 12px; color: #71717a; margin-bottom: 0;">If you did not request this change, you can safely ignore this email.</p>
                    <hr style="border: none; border-top: 1px solid #e4e4e7; margin: 32px 0 24px 0;" />
                    <p style="font-size: 12px; color: #71717a; margin: 0; text-align: center;">Sent from CypherSight Crypto Tracker</p>
                </div>
            </div>
        `
    });

    if (!emailSent) {
        await redis.del(redisKey);
        res.status(500);
        throw new Error("Failed to send verification email. Please try again later.");
    }

    res.status(200).json({ success: true, message: "Verification OTP sent to your new email." });
});

// ---------------------------------------------------------
// VERIFY EMAIL CHANGE
// PUT /api/users/me/email/verify
// ---------------------------------------------------------
export const verifyEmailChangeController = asyncHandler(async (req: Request, res: Response) => {
    const validatedData = verifyActionOtpSchema.safeParse(req.body);
    if (!validatedData.success) {
        res.status(400).json({
            success: false,
            message: "Validation Error",
            errors: validatedData.error.flatten().fieldErrors,
        });
        return;
    }

    const { otp } = validatedData.data;

    if (!req.user || !req.user._id) {
        return throwError(res, 401, "Not authorized");
    }

    if (!redis) {
        return throwError(res, 500, "Redis is not connected.");
    }

    const redisKey = `email_change:otp:${req.user._id}`;
    
    // OPTIMISTIC LOCKING
    await redis.watch(redisKey);
    const dataStr = await redis.get(redisKey);

    if (!dataStr) {
        await redis.unwatch();
        res.status(400).json({ success: false, message: "OTP expired or invalid." });
        return;
    }

    const data = JSON.parse(dataStr);

    if (data.otp !== otp) {
        const remainingAttempts = data.attempts - 1;
        if (remainingAttempts <= 0) {
            const multi = redis.multi();
            multi.del(redisKey);
            await multi.exec();
            res.status(400).json({ success: false, message: "Too many failed attempts. OTP invalidated." });
            return;
        } else {
            data.attempts = remainingAttempts;
            const multi = redis.multi();
            multi.set(redisKey, JSON.stringify(data), 'KEEPTTL');
            const execResult = await multi.exec();

            if (!execResult) {
                res.status(409).json({ success: false, message: "Conflict occurred. Please try again." });
                return;
            }
            res.status(400).json({ success: false, message: `Invalid OTP. ${remainingAttempts} attempts remaining.` });
            return;
        }
    }

    // Success - delete key and update user
    const multi = redis.multi();
    multi.del(redisKey);
    const execResult = await multi.exec();

    if (!execResult) {
        res.status(409).json({ success: false, message: "Conflict occurred. Please try again." });
        return;
    }

    const oldEmail = req.user.email;
    
    const updatedUser = await User.findByIdAndUpdate(
        req.user._id,
        { email: data.newEmail },
        { new: true }
    ).select("-password");

    if (!updatedUser) {
        return throwError(res, 404, "User not found");
    }

    const ph = getPostHogClient();
    if (ph) {
        ph.capture({
            distinctId: req.user._id.toString(),
            event: 'Email Changed'
        });
    }

    // Generate Rollback Token
    const rollbackToken = crypto.randomBytes(32).toString('hex');
    await redis.set(`rollback:${rollbackToken}`, JSON.stringify({ userId: req.user._id, oldEmail }), 'EX', 7 * 24 * 60 * 60);

    const revertUrl = `${req.protocol}://${req.get('host')}/api/users/me/revert-email/${rollbackToken}`;

    await sendTransactionalEmail({
        to: oldEmail,
        recipientName: updatedUser.name,
        subject: "Security Alert: Email Address Changed",
        htmlContent: `
            <div style="font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #fafafa; padding: 40px 20px; color: #171717;">
                <div style="max-width: 500px; margin: 0 auto; background: #ffffff; border: 1px solid #fca5a5; border-radius: 6px; padding: 32px;">
                    <h1 style="font-size: 20px; font-weight: 600; margin-top: 0; margin-bottom: 24px; color: #171717;">CypherSight</h1>
                    <h2 style="font-size: 18px; font-weight: 600; margin-top: 0; margin-bottom: 16px; color: #dc2626;">Security Alert</h2>
                    <p style="font-size: 14px; color: #52525b; line-height: 1.6; margin-bottom: 16px;">Your CypherSight account email was just changed to <strong>${data.newEmail}</strong>.</p>
                    <p style="font-size: 14px; color: #52525b; line-height: 1.6; margin-bottom: 24px;">If you made this change, you can safely ignore this email.</p>
                    <div style="background-color: #fef2f2; border: 1px solid #fca5a5; border-radius: 6px; padding: 24px; margin-bottom: 24px;">
                        <h3 style="font-size: 16px; font-weight: 600; color: #b91c1c; margin-top: 0; margin-bottom: 8px;">Wasn't you?</h3>
                        <p style="font-size: 14px; color: #991b1b; line-height: 1.6; margin-bottom: 16px;">If you did not authorize this change, your account may be compromised. Click the button below immediately to revert this change and secure your account.</p>
                        <a href="${revertUrl}" style="display: inline-block; background-color: #dc2626; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 4px; font-weight: 500; font-size: 14px;">Revert & Lock Account</a>
                    </div>
                    <hr style="border: none; border-top: 1px solid #e4e4e7; margin: 32px 0 24px 0;" />
                    <p style="font-size: 12px; color: #71717a; margin: 0; text-align: center;">Sent from CypherSight Crypto Tracker</p>
                </div>
            </div>
        `,
        type: 'alert'
    });

    res.status(200).json({ success: true, message: "Email updated successfully.", user: updatedUser });
});

// ---------------------------------------------------------
// REVERT EMAIL CHANGE (Emergency Rollback)
// GET /api/users/revert-email/:token
// ---------------------------------------------------------
export const revertEmailChangeController = asyncHandler(async (req: Request, res: Response) => {
    const { token } = req.params;

    if (!redis) {
        res.status(500).send("Service temporarily unavailable.");
        return;
    }

    const redisKey = `rollback:${token}`;
    const dataStr = await redis.get(redisKey);

    if (!dataStr) {
        res.status(400).send(`
            <div style="font-family: sans-serif; text-align: center; margin-top: 50px;">
                <h1>Link Expired or Invalid</h1>
                <p>This rollback link is no longer valid. If you believe your account is compromised, please contact support.</p>
            </div>
        `);
        return;
    }

    const data = JSON.parse(dataStr);

    // Revert email in DB
    await User.findByIdAndUpdate(data.userId, { email: data.oldEmail });

    // Invalidate all sessions globally to kick out attacker
    await RefreshToken.deleteMany({ userId: data.userId });

    // Mark token as used
    await redis.del(redisKey);

    res.status(200).send(`
        <div style="font-family: sans-serif; text-align: center; margin-top: 50px; background-color: #09090b; color: #fafafa; padding: 40px; min-height: 100vh;">
            <h1 style="color: #10b981;">Account Secured</h1>
            <p>Your email has been reverted to <strong>${data.oldEmail}</strong>.</p>
            <p>All active sessions have been terminated for your security.</p>
            <p>Please log in and change your password immediately.</p>
            <a href="${process.env.FRONTEND_URL || 'http://localhost:5173'}/login" style="display: inline-block; margin-top: 20px; color: #60a5fa;">Go to Login</a>
        </div>
    `);
});

// ---------------------------------------------------------
// INITIATE ACCOUNT DELETION
// POST /api/users/me/delete/initiate
// ---------------------------------------------------------
export const initiateAccountDeletionController = asyncHandler(async (req: Request, res: Response) => {
    const validatedData = initiateAccountDeletionSchema.safeParse(req.body);
    if (!validatedData.success) {
        res.status(400).json({
            success: false,
            message: "Validation Error",
            errors: validatedData.error.flatten().fieldErrors,
        });
        return;
    }

    const { currentPassword } = validatedData.data;

    if (!req.user || !req.user._id) {
        return throwError(res, 401, "Not authorized");
    }

    const user = await User.findById(req.user._id);
    if (!user) {
        return throwError(res, 404, "User not found");
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
        res.status(401).json({ success: false, message: "Invalid current password" });
        return;
    }

    // Generate OTP
    const otp = crypto.randomInt(100000, 1000000).toString();

    const redisKey = `delete:otp:${req.user._id}`;
    if (!redis) {
        return throwError(res, 500, "Redis is not connected.");
    }

    const payload = JSON.stringify({
        otp,
        attempts: 3
    });

    await redis.set(redisKey, payload, 'EX', 600); // 10 minutes

    if (process.env.NODE_ENV === "development") {
        console.log(`[Development OTP] Account Deletion OTP for ${user.email}: ${otp}`);
    }

    // Send Email to CURRENT email
    const emailSent = await sendTransactionalEmail({
        to: user.email,
        recipientName: user.name,
        subject: "Confirm Account Deletion - CypherSight",
        htmlContent: `
            <div style="font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #fafafa; padding: 40px 20px; color: #171717;">
                <div style="max-width: 500px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 6px; padding: 32px;">
                    <h1 style="font-size: 20px; font-weight: 600; margin-top: 0; margin-bottom: 24px; color: #171717;">CypherSight</h1>
                    <h2 style="font-size: 18px; font-weight: 600; margin-top: 0; margin-bottom: 16px; color: #dc2626;">Confirm Account Deletion</h2>
                    <p style="font-size: 14px; color: #52525b; line-height: 1.6; margin-bottom: 24px;">We received a request to permanently delete your CypherSight account. This action cannot be undone and all your portfolio data will be lost. Use the verification code below to confirm this action.</p>
                    <div style="background-color: #fef2f2; border: 1px solid #fca5a5; border-radius: 6px; padding: 24px; text-align: center; margin-bottom: 24px;">
                        <span style="font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 32px; font-weight: 600; letter-spacing: 0.25em; color: #dc2626;">${otp}</span>
                    </div>
                    <p style="font-size: 12px; color: #71717a; margin-bottom: 4px;">This code will expire in 10 minutes.</p>
                    <p style="font-size: 12px; color: #71717a; margin-bottom: 0;">If you did not request to delete your account, change your password immediately.</p>
                    <hr style="border: none; border-top: 1px solid #e4e4e7; margin: 32px 0 24px 0;" />
                    <p style="font-size: 12px; color: #71717a; margin: 0; text-align: center;">Sent from CypherSight Crypto Tracker</p>
                </div>
            </div>
        `
    });

    if (!emailSent) {
        await redis.del(redisKey);
        res.status(500);
        throw new Error("Failed to send verification email. Please try again later.");
    }

    res.status(200).json({ success: true, message: "Verification OTP sent to your email." });
});

// ---------------------------------------------------------
// VERIFY ACCOUNT DELETION
// DELETE /api/users/me
// ---------------------------------------------------------
export const deleteAccountController = asyncHandler(async (req: Request, res: Response) => {
    const validatedData = verifyActionOtpSchema.safeParse(req.body);
    if (!validatedData.success) {
        res.status(400).json({
            success: false,
            message: "Validation Error",
            errors: validatedData.error.flatten().fieldErrors,
        });
        return;
    }

    const { otp } = validatedData.data;

    if (!req.user || !req.user._id) {
        return throwError(res, 401, "Not authorized");
    }

    if (!redis) {
        return throwError(res, 500, "Redis is not connected.");
    }

    const redisKey = `delete:otp:${req.user._id}`;
    
    // OPTIMISTIC LOCKING
    await redis.watch(redisKey);
    const dataStr = await redis.get(redisKey);

    if (!dataStr) {
        await redis.unwatch();
        res.status(400).json({ success: false, message: "OTP expired or invalid." });
        return;
    }

    const data = JSON.parse(dataStr);

    if (data.otp !== otp) {
        const remainingAttempts = data.attempts - 1;
        if (remainingAttempts <= 0) {
            const multi = redis.multi();
            multi.del(redisKey);
            await multi.exec();
            res.status(400).json({ success: false, message: "Too many failed attempts. OTP invalidated." });
            return;
        } else {
            data.attempts = remainingAttempts;
            const multi = redis.multi();
            multi.set(redisKey, JSON.stringify(data), 'KEEPTTL');
            const execResult = await multi.exec();

            if (!execResult) {
                res.status(409).json({ success: false, message: "Conflict occurred. Please try again." });
                return;
            }
            res.status(400).json({ success: false, message: `Invalid OTP. ${remainingAttempts} attempts remaining.` });
            return;
        }
    }

    // Success - cascade delete
    const multi = redis.multi();
    multi.del(redisKey);
    const execResult = await multi.exec();

    if (!execResult) {
        res.status(409).json({ success: false, message: "Conflict occurred. Please try again." });
        return;
    }

    // Proceed with cascade deletion
    const userIdString = req.user._id.toString();

    // 1. Delete user's portfolios (transactions)
    await Transaction.deleteMany({ userId: userIdString });
    
    // 2. Delete user's watchlists
    await WatchlistItem.deleteMany({ userId: userIdString });

    // 3. Delete user's price alerts
    await PriceAlert.deleteMany({ userId: userIdString });

    // 4. Delete user's portfolio snapshots
    await PortfolioSnapshot.deleteMany({ userId: userIdString });

    // 5. Delete user's refresh tokens
    await RefreshToken.deleteMany({ userId: userIdString });

    // 6. Delete user
    await User.findByIdAndDelete(req.user._id);

    // Track deletion in PostHog
    const ph = getPostHogClient();
    if (ph) {
        ph.capture({
            distinctId: userIdString,
            event: 'Account Deleted'
        });
    }

    // 7. Clear cookie
    res.clearCookie("refreshToken", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "strict",
    });

    res.status(200).json({ success: true, message: "Account deleted successfully." });
});

export const getShareConfigController = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
        return throwError(res, 401, "Not authenticated");
    }

    const user = await User.findById(req.user._id).select("shareConfig").lean();
    res.status(200).json({
        success: true,
        shareConfig: {
            enabled: user?.shareConfig?.enabled ?? false,
            shareId: user?.shareConfig?.shareId ?? null,
            hideBalances: user?.shareConfig?.hideBalances ?? true,
        },
    });
});

export const updateShareConfigController = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
        return throwError(res, 401, "Not authenticated");
    }

    const { enabled, hideBalances, regenerate } = req.body as {
        enabled?: boolean;
        hideBalances?: boolean;
        regenerate?: boolean;
    };

    const user = await User.findById(req.user._id);
    if (!user) {
        return throwError(res, 404, "User not found");
    }

    const current = user.shareConfig ?? { enabled: false, hideBalances: true };
    const nextShareId =
        regenerate || (!current.shareId && (enabled ?? current.enabled))
            ? crypto.randomBytes(8).toString("hex")
            : current.shareId;

    user.shareConfig = {
        enabled: typeof enabled === "boolean" ? enabled : current.enabled,
        hideBalances: typeof hideBalances === "boolean" ? hideBalances : current.hideBalances,
        ...(nextShareId ? { shareId: nextShareId } : {}),
    };

    await user.save();

    res.status(200).json({
        success: true,
        shareConfig: {
            enabled: user.shareConfig.enabled,
            shareId: user.shareConfig.shareId ?? null,
            hideBalances: user.shareConfig.hideBalances,
        },
    });
});
