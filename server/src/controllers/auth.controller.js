import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import * as authService from '../services/auth.service.js';

export const register = asyncHandler(async (req, res) => {
  const result = await authService.registerUser(req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Account created successfully',
    data: result,
  });
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.loginUser(req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Logged in successfully',
    data: result,
  });
});

export const me = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    statusCode: 200,
    data: { user: req.user.toJSON() },
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const user = await authService.updateUserProfile(req.user._id, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Profile updated successfully',
    data: { user },
  });
});

export const logout = asyncHandler(async (_req, res) => {
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Logged out successfully',
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const result = await authService.requestPasswordReset(req.body.email);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'If an account with that email exists, reset instructions have been generated.',
    data: result,
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  await authService.resetUserPassword(req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Password has been reset successfully',
  });
});
