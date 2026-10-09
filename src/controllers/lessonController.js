import jwt from "jsonwebtoken";
import { Lesson, User } from "../models/models.js";
import {
  createBunnyVideo,
  uploadVideoToBunny,
  deleteBunnyVideo,
  withSignedVideoUrl,
  getBunnyVideoStatus,
  getBunnyVideoInfo,
} from "../utils/bunnyStream.js";
import { cacheGet, cacheSet, cacheDelPattern } from "../utils/redisClient.js";

const JWT_SECRET = process.env.JWT_SECRET;

function getOptionalUser(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ") || !JWT_SECRET) {
    return null;
  }
  try {
    return jwt.verify(authHeader.split(" ")[1], JWT_SECRET);
  } catch {
    return null;
  }
}

async function refreshProcessingLessons(lessons) {
  await Promise.all(
    lessons.map(async (lesson) => {
      if (lesson.status === "ready") return;
      try {
        const liveStatus = await getBunnyVideoStatus(lesson.videoUrl);
        if (liveStatus !== lesson.status) {
          lesson.status = liveStatus;
          await Lesson.updateOne({ _id: lesson._id }, { status: liveStatus });
        }
      } catch (err) {
        console.warn(
          `⚠️ Could not refresh Bunny status for lesson ${lesson._id}:`,
          err.message,
        );
      }
    }),
  );
  return lessons;
}

export const createLesson = async (req, res) => {
  try {
    const { title, courseId, duration, isFreePreview, order } = req.body;

    if (!title || !courseId) {
      return res.status(400).json({
        message: "Please provide title and courseId for the lesson.",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        message: "Please upload a video file for this lesson.",
      });
    }

    const videoId = await createBunnyVideo(title);
    console.log(`Created new Bunny video with ID: ${videoId}`);

    await uploadVideoToBunny(videoId, req.file.buffer);
    console.log(`Uploaded video for lesson "${title}" to Bunny Stream.`);
    const newLesson = new Lesson({
      title,
      videoUrl: videoId,
      courseId,
      duration: duration ? Number(duration) : 0,
      isFreePreview: isFreePreview === "true" || isFreePreview === true,
      order: order ? Number(order) : 0,
    });

    await newLesson.save();
    await cacheDelPattern(`lessons:preview:${courseId}`);

    res
      .status(201)
      .json({ message: "Lesson created successfully!", lesson: newLesson });
  } catch (err) {
    console.error("❌ BUNNY UPLOAD CRASH:", err);
    res.status(500).json({
      message: "Server error while creating lesson",
      error: err.message,
    });
  }
};

export const getLessonsByCourse = async (req, res) => {
  try {
    const { courseId } = req.params;

    const decoded = getOptionalUser(req);
    const userId = decoded?.userId;
    const userRole = decoded?.role;

    const previewCacheKey = `lessons:preview:${courseId}`;
    const isPrivilegedRequest = userRole === "admin" || !!userId;

    if (!isPrivilegedRequest) {
      const cached = await cacheGet(previewCacheKey);
      if (cached) {
        return res.status(200).json(cached);
      }
    }

    let allLessons = await Lesson.find({ courseId }).sort({ order: 1 }).lean();

    if (userRole === "admin") {
      allLessons = await refreshProcessingLessons(allLessons);
      return res.status(200).json({
        lessons: allLessons.map(withSignedVideoUrl),
        isEnrolled: true,
      });
    }

    allLessons = await refreshProcessingLessons(allLessons);
    const readyLessons = allLessons.filter((l) => l.status === "ready");

    const previewableLessons = readyLessons.map((lesson) =>
      lesson.isFreePreview
        ? withSignedVideoUrl(lesson)
        : { ...lesson, videoUrl: undefined },
    );
    const previewPayload = { lessons: previewableLessons, isEnrolled: false };

    if (!userId) {
      await cacheSet(previewCacheKey, previewPayload, 60);
      return res.status(200).json(previewPayload);
    }

    const user = await User.findById(userId).select("enrolledCourses");

    if (!user) {
      return res.status(200).json(previewPayload);
    }

    const hasAccess =
      user.enrolledCourses && user.enrolledCourses.includes(courseId);

    if (hasAccess) {
      return res.status(200).json({
        lessons: readyLessons.map(withSignedVideoUrl),
        isEnrolled: true,
      });
    }

    return res.status(200).json(previewPayload);
  } catch (err) {
    console.error("CRITICAL SERVER ERROR:", err.message);
    res.status(500).json({ message: "Server error", error: err.message });
  }
};

export const deleteLesson = async (req, res) => {
  try {
    const { id } = req.params;
    const deletedLesson = await Lesson.findByIdAndDelete(id);

    if (deletedLesson?.videoUrl) {
      await deleteBunnyVideo(deletedLesson.videoUrl).catch((bunnyErr) =>
        console.warn("⚠️ Failed to delete Bunny video:", bunnyErr.message),
      );
    }

    if (deletedLesson?.courseId) {
      await cacheDelPattern(`lessons:preview:${deletedLesson.courseId}`);
    }

    res.status(200).json({
      deletedLesson,
      message: "lesson has been deleted",
    });
  } catch (error) {
    return res
      .status(500)
      .json({ message: "Server Error", error: error.message });
  }
};

export const updateLesson = async (req, res) => {
  try {
    const { id } = req.params;
    const updatedLesson = await Lesson.findByIdAndUpdate(id, req.body, {
      new: true,
      runValidators: true,
    });

    if (updatedLesson?.courseId) {
      await cacheDelPattern(`lessons:preview:${updatedLesson.courseId}`);
    }

    res.status(200).json({
      updatedLesson,
      message: "lesson has been updated",
    });
  } catch (error) {
    return res
      .status(500)
      .json({ message: "Server Error", error: error.message });
  }
};

export const getLessonProcessingStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const lesson = await Lesson.findById(id).select("status videoUrl");

    if (!lesson) {
      return res.status(404).json({ message: "Lesson not found" });
    }

    if (lesson.status === "ready") {
      return res.status(200).json({ status: "ready", encodeProgress: 100 });
    }

    const info = await getBunnyVideoInfo(lesson.videoUrl);
    if (info.status !== lesson.status) {
      lesson.status = info.status;
      await lesson.save();
    }

    return res.status(200).json(info);
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
};
