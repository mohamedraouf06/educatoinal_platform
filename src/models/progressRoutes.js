import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import {
  getCourseProgress,
  toggleLessonCompletion,
  updateLastAccessed,
} from "../controllers/progressController.js";

const router = express.Router();

router.get("/:courseId", authMiddleware, getCourseProgress);

router.post("/toggle-lesson", authMiddleware, toggleLessonCompletion);

router.post("/update-last-accessed", authMiddleware, updateLastAccessed);

export default router;
