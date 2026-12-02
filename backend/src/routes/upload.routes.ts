
import { Router } from "express";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import multer from "multer";

import { uploadImage } from "../controllers/upload.controller.js";
import { uploadClip } from "../controllers/clip-upload.controller.js";
import {
  authenticate,
  type AuthenticatedRequest,
} from "../middleware/auth.middleware.js";

const router = Router();

const clipsDirectory = path.resolve(
  process.cwd(),
  "uploads",
  "clips",
);

const MAX_CLIP_SIZE = 50 * 1024 * 1024;

const supportedMimeTypes = [
  "video/mp4",
  "video/webm",
];

const clipUpload = multer({
  storage: multer.diskStorage({
    destination(_request, _file, callback) {
      try {
        fs.mkdirSync(clipsDirectory, { recursive: true });
        callback(null, clipsDirectory);
      } catch (error) {
        callback(
          error instanceof Error
            ? error
            : new Error("Could not create Clips upload directory"),
          clipsDirectory,
        );
      }
    },

    filename(request, file, callback) {
      const authenticatedRequest =
        request as AuthenticatedRequest;

      const userId = authenticatedRequest.userId;

      if (!userId || !/^[a-zA-Z0-9_-]+$/.test(userId)) {
        callback(new Error("Invalid authenticated user"), "");
        return;
      }

      const extension =
        file.mimetype === "video/mp4"
          ? ".mp4"
          : ".webm";

      const filename =
        `${userId}-${crypto.randomUUID()}${extension}`;

      callback(null, filename);
    },
  }),

  limits: {
    fileSize: MAX_CLIP_SIZE,
    files: 1,
  },

  fileFilter(_request, file, callback) {
    if (!supportedMimeTypes.includes(file.mimetype)) {
      callback(
        new Error("Only MP4 and WebM videos are supported"),
      );
      return;
    }

    callback(null, true);
  },
});

// Existing image upload route.
router.post("/", uploadImage);

// Authenticated video upload route.
router.post(
  "/clips",
  authenticate,
  (request, response, next) => {
    clipUpload.single("video")(
      request,
      response,
      (error) => {
        if (error instanceof multer.MulterError) {
          response.status(400).json({
            success: false,
            message:
              error.code === "LIMIT_FILE_SIZE"
                ? "Video must be 50MB or smaller"
                : error.message,
          });
          return;
        }

        if (error) {
          response.status(400).json({
            success: false,
            message:
              error instanceof Error
                ? error.message
                : "Video upload failed",
          });
          return;
        }

        next();
      },
    );
  },
  uploadClip,
);

export default router;
