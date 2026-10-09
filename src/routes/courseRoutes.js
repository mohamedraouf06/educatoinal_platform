import express from "express";
import {
  createCourse,
  deleteCourse,
  getAllCourses,
  getCourseById,
  updateCourse,
} from "../controllers/courseController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";
import multer from "multer";

const router = express.Router();

const storage = multer.memoryStorage();

const uploadImage = multer({
  storage: storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(
        new Error("Only image files are allowed for the course thumbnail!"),
        false,
      );
    }
  },
});

router.post(
  "/create",
  authMiddleware,
  adminMiddleware,
  uploadImage.single("thumbnail"),
  createCourse,
);

router.get("/all", getAllCourses);
router.get("/:id", getCourseById);
router.delete("/:id", authMiddleware, adminMiddleware, deleteCourse);
router.put("/:id", authMiddleware, adminMiddleware, updateCourse);

export default router;
