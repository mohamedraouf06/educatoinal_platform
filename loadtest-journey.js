import http from "k6/http";
import { check, sleep } from "k6";

const BASE_URL = "https://educatoinal-platform.onrender.com";

const TEST_ACCOUNTS = Array.from({ length: 5 }, (_, i) => ({
  name: `k6 Load Test ${i}`,
  email: `k6.loadtest.${i}@example.com`,
  password: "LoadTest123!",
}));

export const options = {
  stages: [
    { duration: "10s", target: 50 },
    { duration: "10s", target: 100 },
    { duration: "10s", target: 300 },
    { duration: "10s", target: 0 },
  ],
};

export function setup() {
  console.log("Warming up server + logging in test accounts once...");
  http.get(`${BASE_URL}/api/courses/all`);

  const tokens = [];
  TEST_ACCOUNTS.forEach((acc) => {
    http.post(`${BASE_URL}/api/auth/register`, JSON.stringify(acc), {
      headers: { "Content-Type": "application/json" },
    });

    const loginRes = http.post(
      `${BASE_URL}/api/auth/login`,
      JSON.stringify({ email: acc.email, password: acc.password }),
      { headers: { "Content-Type": "application/json" } },
    );

    try {
      tokens.push(loginRes.json("token") || null);
    } catch {
      tokens.push(null);
    }
  });

  console.log(`Logged in ${tokens.filter(Boolean).length} / ${TEST_ACCOUNTS.length} test accounts.`);
  return { tokens };
}

export default function (data) {
  const token = data.tokens[__VU % data.tokens.length];
  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

  const catalogRes = http.get(`${BASE_URL}/api/courses/all`, {
    tags: { name: "1_catalog_cached" },
  });
  check(catalogRes, { "catalog: status 200": (r) => r.status === 200 });

  let courseId = null;
  try {
    const courses = catalogRes.json("courses");
    if (courses && courses.length > 0) {
      courseId = courses[Math.floor(Math.random() * courses.length)]._id;
    }
  } catch {
  }

  sleep(0.3);

  if (courseId) {
    const detailRes = http.get(`${BASE_URL}/api/courses/${courseId}`, {
      tags: { name: "2_course_detail_cached" },
    });
    check(detailRes, { "detail: status 200": (r) => r.status === 200 });

    sleep(0.2);

    const lessonsRes = http.get(`${BASE_URL}/api/lessons/course/${courseId}`, {
      headers: authHeaders,
      tags: { name: "3_lessons_partial_cache" },
    });
    check(lessonsRes, { "lessons: status 200": (r) => r.status === 200 });
  }

  sleep(0.3);

  if (token) {
    const myCoursesRes = http.get(`${BASE_URL}/api/student/my-courses`, {
      headers: authHeaders,
      tags: { name: "4_my_courses_uncached" },
    });
    check(myCoursesRes, { "my-courses: status 200": (r) => r.status === 200 });
  }

  sleep(0.5);
}
