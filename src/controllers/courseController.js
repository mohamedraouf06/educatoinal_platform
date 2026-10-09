import { Course, User } from "../models/models.js";
import { v2 as cloudinary } from "cloudinary";
import dotenv from "dotenv";
import path from "path";
import { cacheGet, cacheSet, cacheDelPattern } from "../utils/redisClient.js";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export const createCourse = async (req, res) => {
  try {
    const {
      title,
      description,
      price,
      category,
      instructorName,
      instructorBio,
      whatYouWillLearn,
      relatedCourses,
    } = req.body;

    let thumbnailUrl = `https://via.placeholder.com/300x200.png?text=${encodeURIComponent(title)}`;

    if (req.file) {
      const fileBase64 = `data:${req.file.mimetype};base64,${req.file.buffer.toString("base64")}`;
      const uploadResponse = await cloudinary.uploader.upload(fileBase64, {
        folder: "course_thumbnails",
        resource_type: "image",
      });
      thumbnailUrl = uploadResponse.secure_url;
    }

    const newCourse = new Course({
      title,
      description,
      price: Number(price),
      category,
      thumbnail: thumbnailUrl,
      instructorName: instructorName || undefined,
      instructorBio: instructorBio || undefined,
      whatYouWillLearn: whatYouWillLearn
        ? whatYouWillLearn
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean)
        : [],
      relatedCourses: relatedCourses
        ? relatedCourses
            .split(",")
            .map((id) => id.trim())
            .filter(Boolean)
        : [],
    });

    await newCourse.save();

    await cacheDelPattern("courses:list:*");

    return res
      .status(201)
      .json({ message: "Course created successfully!", course: newCourse });
  } catch (error) {
    return res
      .status(500)
      .json({ message: "Server Error", error: error.message });
  }
};

export const getAllCourses = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 50));
    const skip = (page - 1) * limit;

    const cacheKey = `courses:list:${page}:${limit}`;
    const cached = await cacheGet(cacheKey);
    if (cached) {
      return res.status(200).json(cached);
    }

    const courses = await Course.find()
      .select("title price thumbnail category instructorName")
      .skip(skip)
      .limit(limit)
      .lean();

    const payload = { courses, pagination: { page, limit } };

    await cacheSet(cacheKey, payload, 60);

    return res.status(200).json(payload);
  } catch (error) {
    return res
      .status(500)
      .json({ message: "Server Error", error: error.message });
  }
};

export const getCourseById = async (req, res) => {
  try {
    const { id } = req.params;

    const cacheKey = `courses:detail:${id}`;
    const cached = await cacheGet(cacheKey);
    if (cached) {
      return res.status(200).json(cached);
    }

    const course = await Course.findById(id)
      .populate("relatedCourses", "title thumbnail price")
      .lean();

    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    const payload = { course };
    await cacheSet(cacheKey, payload, 60);

    return res.status(200).json(payload);
  } catch (error) {
    return res
      .status(500)
      .json({ message: "Server Error", error: error.message });
  }
};

export const deleteCourse = async (req, res) => {
  try {
    const { id } = req.params;
    const deletedCourse = await Course.findByIdAndDelete(id);

    await Promise.all([
      cacheDelPattern(`courses:detail:${id}`),
      cacheDelPattern("courses:list:*"),
    ]);

    res.status(200).json({ deletedCourse, message: "Course has been deleted" });
  } catch (error) {
    return res
      .status(500)
      .json({ message: "Server Error", error: error.message });
  }
};

export const updateCourse = async (req, res) => {
  try {
    const { id } = req.params;
    const updatedCourse = await Course.findByIdAndUpdate(id, req.body, {
      new: true,
      runValidators: true,
    });

    await Promise.all([
      cacheDelPattern(`courses:detail:${id}`),
      cacheDelPattern("courses:list:*"),
    ]);

    res.status(200).json({ updatedCourse, message: "Course has been updated" });
  } catch (error) {
    return res
      .status(500)
      .json({ message: "Server Error", error: error.message });
  }
};
