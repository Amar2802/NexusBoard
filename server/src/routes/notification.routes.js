import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import * as notificationService from '../services/notification.service.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const notifications = await notificationService.listUserNotifications(req.user._id);
    return sendSuccess(res, { data: { notifications } });
  })
);

router.patch(
  '/read-all',
  asyncHandler(async (req, res) => {
    await notificationService.markAllNotificationsRead(req.user._id);
    return sendSuccess(res, { message: 'All notifications marked as read' });
  })
);

router.patch(
  '/:notificationId/read',
  asyncHandler(async (req, res) => {
    const notification = await notificationService.markNotificationRead(
      req.params.notificationId,
      req.user._id
    );
    return sendSuccess(res, { data: { notification } });
  })
);

export default router;
