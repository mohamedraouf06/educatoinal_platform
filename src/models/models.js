import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ["student", "admin"], default: "student" },

  enrolledCourses: [{ type: mongoose.Schema.Types.ObjectId, ref: "Course" }],

  resetPasswordToken: { type: String },
  resetPasswordExpires: { type: Date },
});

const courseSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    description: { type: String },
    price: { type: Number, required: true },
    thumbnail: { type: String },

    instructorName: { type: String },
    instructorBio: { type: String },
    whatYouWillLearn: [{ type: String }],

    relatedCourses: [{ type: mongoose.Schema.Types.ObjectId, ref: "Course" }],
  },
  {
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

courseSchema.virtual("lessons", {
  ref: "Lesson",
  localField: "_id",
  foreignField: "courseId",
});

const lessonSchema = new mongoose.Schema({
  courseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Course",
    required: true,
  },
  title: { type: String, required: true },
  videoUrl: { type: String, required: true },
  duration: { type: Number, default: 0 },
  isFreePreview: { type: Boolean, default: false },
  order: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ["processing", "ready", "error"],
    default: "processing",
  },
});

lessonSchema.index({ courseId: 1 });

const emailSchema = new mongoose.Schema(
  {
    from: {
      type: String,
      required: true,
    },
    to: {
      type: String,
      required: true,
    },
    subject: {
      type: String,
      default: "",
    },
    message: {
      type: String,
      default: "",
    },
    direction: {
      type: String,
      enum: ["inbound", "outbound"],
      required: true,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    receivedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  },
);

emailSchema.index({ direction: 1 });

export const User = mongoose.model("User", userSchema);
export const Course = mongoose.model("Course", courseSchema);
export const Lesson = mongoose.model("Lesson", lessonSchema);
export const Email = mongoose.model("Email", emailSchema);
