import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";
import {
  createLesson,
  getLessonsByCourse,
  updateLesson,
  deleteLesson,
  getLessonProcessingStatus,
} from "../controllers/lessonController.js";
import upload from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.post(
  "/create",
  authMiddleware,
  adminMiddleware,
  upload.single("video"),
  createLesson,
);
router.get("/course/:courseId", getLessonsByCourse);

router.put("/:id", authMiddleware, adminMiddleware, updateLesson);
router.delete("/:id", authMiddleware, adminMiddleware, deleteLesson);

router.get("/:id/status", authMiddleware, adminMiddleware, getLessonProcessingStatus);

export default router;
