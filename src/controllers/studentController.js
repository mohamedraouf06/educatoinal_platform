import { User, Course, Lesson } from "../models/models.js";
import Progress from "../models/Progress.js";
import { withSignedVideoUrl, getBunnyVideoStatus } from "../utils/bunnyStream.js";

export const getMyCourses = async (req, res) => {
  try {
    const { userId } = req.user;
    const user = await User.findById(userId)
      .populate({
        path: "enrolledCourses",
        select:
          "title description thumbnail price instructorName instructorBio relatedCourses",
        populate: [
          { path: "lessons", select: "title duration isFreePreview order" },
          { path: "relatedCourses", select: "title thumbnail price" },
        ],
      })
      .lean();

    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const enrolledCourses = user.enrolledCourses || [];
    const courseIds = enrolledCourses.map((c) => c._id);

    const progressRecords = await Progress.find({
      userId,
      courseId: { $in: courseIds },
    })
      .select("courseId completedLessons")
      .lean();

    const completedCountByCourse = new Map(
      progressRecords.map((p) => [
        p.courseId.toString(),
        p.completedLessons.length,
      ]),
    );

    const coursesWithProgress = enrolledCourses.map((course) => {
      const totalLessons = course.lessons?.length || 0;
      const completedCount = completedCountByCourse.get(course._id.toString()) || 0;
      return {
        ...course,
        progressPercent:
          totalLessons > 0
            ? Math.round((completedCount / totalLessons) * 100)
            : 0,
      };
    });

    res.status(200).json({
      success: true,
      count: coursesWithProgress.length,
      data: coursesWithProgress,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server Error",
      error: error.message,
    });
  }
};

export const getCourseDetailsForStudent = async (req, res) => {
  const { userId } = req.user;
  try {
    const { courseId } = req.params;
    const user = await User.findById(userId).select("role enrolledCourses");

    const isEnrolled = user.enrolledCourses.includes(courseId);
    if (!isEnrolled && user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Access denied. You are not enrolled in this course.",
      });
    }

    const course = await Course.findById(courseId)
      .populate("lessons")
      .lean();

    if (!course) {
      return res
        .status(404)
        .json({ success: false, message: "Course not found" });
    }

    let lessons = course.lessons || [];
    if (user.role !== "admin") {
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
            console.warn(`⚠️ Could not refresh Bunny status for lesson ${lesson._id}:`, err.message);
          }
        }),
      );
      lessons = lessons.filter((l) => l.status === "ready");
    }

    const course_ = {
      ...course,
      lessons: lessons.map(withSignedVideoUrl),
    };

    res.status(200).json({
      success: true,
      data: course_,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server Error",
      error: error.message,
    });
  }
};
