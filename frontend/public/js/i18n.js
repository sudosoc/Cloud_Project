// Interface text in English and Arabic: [English, Arabic].
const TEXT = {
  appName: ["Quiz Portal", "بورتال الاختبارات"],
  tagline: ["Security awareness quizzes for students and doctors", "اختبارات التوعية الأمنية للطلبة والدكاترة"],
  username: ["Username", "اسم المستخدم"], password: ["Password", "كلمة المرور"],
  signIn: ["Sign in", "تسجيل الدخول"], signOut: ["Sign out", "خروج"],
  changePassword: ["Change password", "تغيير كلمة المرور"],
  oldPassword: ["Current password", "كلمة المرور الحالية"], newPassword: ["New password (8+ characters)", "كلمة مرور جديدة (8 حروف أو أكثر)"],
  save: ["Save", "حفظ"], cancel: ["Cancel", "إلغاء"], saved: ["Saved", "تم الحفظ"], edit: ["Edit", "تعديل"],
  delete: ["Delete", "حذف"], add: ["Add", "إضافة"], back: ["Back", "رجوع"], actions: ["Actions", "إجراءات"],
  theme: ["Light / dark", "فاتح / داكن"], loading: ["Loading…", "جاري التحميل…"], empty: ["Nothing here yet.", "لا يوجد شيء بعد."],
  admin: ["Administrator", "مدير النظام"], doctor: ["Doctor", "دكتور"], student: ["Student", "طالب"],
  dashboard: ["Dashboard", "لوحة التحكم"], users: ["Users", "المستخدمين"], courses: ["Courses", "المواد"],
  quizzes: ["Quizzes", "الاختبارات"], myQuizzes: ["My quizzes", "اختباراتي"],
  students: ["Students", "الطلبة"], doctors: ["Doctors", "الدكاترة"], attempts: ["Submissions", "التسليمات"],
  fullName: ["Full name", "الاسم بالكامل"], role: ["Role", "الدور"], status: ["Status", "الحالة"],
  active: ["Active", "مفعّل"], disabled: ["Disabled", "موقوف"], enable: ["Enable", "تفعيل"], disable: ["Disable", "إيقاف"],
  newUser: ["New user", "مستخدم جديد"], resetPassword: ["Reset password", "إعادة تعيين كلمة المرور"],
  newCourse: ["New course", "مادة جديدة"], editCourse: ["Edit course", "تعديل المادة"],
  code: ["Code", "الكود"], courseName: ["Course name", "اسم المادة"], course: ["Course", "المادة"],
  enrolled: ["Enrolled students", "الطلبة المسجلين"], manageStudents: ["Manage students", "إدارة الطلبة"],
  newQuiz: ["New quiz", "اختبار جديد"], editQuiz: ["Edit quiz", "تعديل الاختبار"],
  title: ["Title", "العنوان"], description: ["Description", "الوصف"],
  startsAt: ["Opens at", "يفتح في"], endsAt: ["Closes at", "يقفل في"],
  duration: ["Duration (minutes)", "المدة (دقيقة)"], passPercent: ["Pass mark (%)", "درجة النجاح (%)"],
  questions: ["Questions", "الأسئلة"], question: ["Question", "السؤال"],
  addMcq: ["Add multiple choice", "إضافة اختيار من متعدد"], addTf: ["Add true / false", "إضافة صح / غلط"],
  addOption: ["Add option", "إضافة اختيار"], option: ["Option", "اختيار"],
  correctHint: ["Select the circle beside the correct answer.", "اختر الدائرة بجانب الإجابة الصحيحة."],
  explanation: ["Explanation (shown after the quiz closes)", "الشرح (يظهر بعد انتهاء ميعاد الاختبار)"],
  points: ["Points", "الدرجة"], trueText: ["True", "صح"], falseText: ["False", "غلط"],
  locked: ["Questions are locked because students have already started.", "الأسئلة مقفولة لأن فيه طلبة بدأوا الاختبار."],
  publish: ["Publish", "نشر"], unpublish: ["Unpublish", "إلغاء النشر"], results: ["Results", "النتايج"],
  confirmDelete: ["Delete this quiz?", "تمسح الاختبار ده؟"],
  draft: ["Draft", "مسودة"], upcoming: ["Upcoming", "قادم"], open: ["Open now", "متاح الآن"],
  closed: ["Closed", "انتهى"], done: ["Submitted", "تم التسليم"], in_progress: ["In progress", "جاري الحل"], missed: ["Missed", "فاتك"],
  minutes: ["min", "دقيقة"], start: ["Start quiz", "ابدأ الاختبار"], resume: ["Resume", "استكمال"], view: ["View result", "عرض النتيجة"],
  confirmStart: ["The timer starts now and you have one attempt. Start?", "العداد هيبدأ دلوقتي وليك محاولة واحدة. تبدأ؟"],
  timeLeft: ["Time left", "الوقت المتبقي"], submit: ["Submit answers", "تسليم الإجابات"],
  confirmSubmit: ["Submit now? You cannot change answers afterwards.", "تسلّم دلوقتي؟ مش هتقدر تعدل بعدها."],
  answered: ["answered", "تمت الإجابة"], yourScore: ["Your score", "درجتك"], passed: ["Passed", "ناجح"], failed: ["Failed", "راسب"],
  reviewLater: ["Correct answers appear after the quiz closes:", "الإجابات الصحيحة تظهر بعد انتهاء الاختبار:"],
  correct: ["Correct answer", "الإجابة الصحيحة"], yourChoice: ["Your choice", "اختيارك"],
  score: ["Score", "الدرجة"], submittedAt: ["Submitted at", "وقت التسليم"], notTaken: ["Not taken", "لم يمتحن"],
  average: ["Average", "المتوسط"], passRate: ["Pass rate", "نسبة النجاح"], missedMost: ["Missed answers per question", "الأخطاء في كل سؤال"],
  overview: ["Overview", "نظرة عامة"], profile: ["My profile", "ملفي الشخصي"], activity: ["Activity log", "سجل النشاط"],
  grades: ["My grades", "درجاتي"], allQuizzes: ["All quizzes", "كل الاختبارات"], myCourses: ["My courses", "موادي"],
  openNow: ["Open now", "متاح الآن"], available: ["Available", "متاح للحل"], completed: ["Completed", "اتحلت"],
  passedCount: ["Passed", "نجحت فيها"], recent: ["Latest submissions", "أحدث التسليمات"], activeQuizzes: ["Active and upcoming quizzes", "الاختبارات الحالية والقادمة"],
  announcements: ["Announcements", "الإعلانات"], newAnnouncement: ["New announcement", "إعلان جديد"], message: ["Message", "نص الإعلان"],
  email: ["Email", "الإيميل"], phone: ["Phone", "التليفون"], department: ["Department", "القسم"], bio: ["About me", "نبذة"],
  memberSince: ["Member since", "تاريخ التسجيل"], lastLogin: ["Last sign-in", "آخر دخول"], summary: ["Summary", "الملخص"],
  search: ["Search…", "بحث…"], all: ["All", "الكل"], details: ["Details", "التفاصيل"], exportCsv: ["Export CSV", "تصدير CSV"],
  bulkAdd: ["Add many", "إضافة مجموعة"], bulkHint: ["One account per line: username, full name, password", "كل حساب في سطر: اسم المستخدم، الاسم، كلمة المرور"],
  confirmDeleteUser: ["Delete this account and all its submissions?", "تمسح الحساب وكل تسليماته؟"],
  confirmDeleteCourse: ["Delete this course with its quizzes and results?", "تمسح المادة بكل اختباراتها ونتايجها؟"],
  confirmDeleteQuizAll: ["This quiz has submissions. Delete it with all results?", "الاختبار ده عليه تسليمات. تمسحه بكل النتايج؟"],
  saveCourses: ["Save courses", "حفظ المواد"], duplicate: ["Duplicate", "نسخ"],
  resultMode: ["When does the student see the score?", "الطالب يشوف درجته إمتى؟"],
  reviewMode: ["Can the student review the answers?", "الطالب يقدر يراجع الإجابات؟"],
  res_immediate: ["Right after submitting", "بعد التسليم على طول"], res_after_close: ["After the quiz closes", "بعد ميعاد قفل الاختبار"],
  res_manual: ["Only when I release it", "لما أنا أعلنها"],
  rev_immediate: ["Yes, right after submitting", "أيوه، بعد التسليم على طول"], rev_after_close: ["Yes, after the quiz closes", "أيوه، بعد قفل الاختبار"],
  rev_never: ["No", "لا"],
  reviewWarning: ["Immediate review shows the correct answers while others may still be solving.", "المراجعة الفورية بتظهر الإجابات وفيه طلبة ممكن يكونوا لسه بيحلوا."],
  shuffle: ["Shuffle questions and options", "ترتيب عشوائي للأسئلة والاختيارات"],
  release: ["Release results", "إعلان النتايج"], hideResults: ["Take back release", "إلغاء الإعلان"], released: ["Results released", "النتايج معلنة"],
  timeTaken: ["Time taken", "الوقت المستغرق"], startedAt: ["Started at", "بدأ في"], answeredCount: ["Answered", "جاوب على"],
  leftPage: ["Left the page", "خرج من الصفحة"], review: ["Review", "مراجعة"], reset: ["Allow retake", "إعادة المحاولة"],
  confirmReset: ["Delete this attempt so the student can take the quiz again?", "تمسح المحاولة دي عشان الطالب يمتحن تاني؟"],
  markCorrect: ["Count as correct", "احسبها صح"], markWrong: ["Count as wrong", "احسبها غلط"], markAuto: ["Automatic mark", "التصحيح التلقائي"],
  setPoints: ["Set mark", "تحديد الدرجة"], manual: ["Changed by doctor", "معدلة من الدكتور"], noAnswer: ["No answer", "لم يجب"],
  feedback: ["Doctor's note", "ملاحظة الدكتور"], makeCorrect: ["Make this the correct answer", "خليها الإجابة الصحيحة"],
  awardAll: ["Give everyone full marks", "ادّي الكل الدرجة كاملة"], confirmRegrade: ["This changes the marks of every student. Continue?", "ده هيغيّر درجات كل الطلبة. تكمل؟"],
  questionAnalysis: ["Question analysis", "تحليل الأسئلة"],
  resultHidden: ["Your answers were submitted. The score is not released yet.", "إجاباتك اتسلمت. الدرجة لسه متعلنتش."],
  noReview: ["Answer review is not available for this quiz.", "مراجعة الإجابات مش متاحة للاختبار ده."],
  reviewAfter: ["Review opens when the quiz closes:", "المراجعة تتاح بعد قفل الاختبار:"],
  pending: ["Not released", "لم تعلن"], flag: ["Flag", "علّم للمراجعة"], jump: ["Questions", "الأسئلة"],
  action: ["Event", "الحدث"], when: ["When", "الوقت"], who: ["Who", "المستخدم"],
  act_login: ["Signed in", "تسجيل دخول"], act_password_changed: ["Changed password", "تغيير كلمة المرور"], act_user_created: ["Account created", "إنشاء حساب"],
  act_user_updated: ["Account updated", "تعديل حساب"], act_user_deleted: ["Account deleted", "حذف حساب"], act_enrollment_changed: ["Enrollment changed", "تعديل التسجيل"],
  act_course_created: ["Course created", "إنشاء مادة"], act_course_updated: ["Course updated", "تعديل مادة"], act_course_deleted: ["Course deleted", "حذف مادة"],
  act_quiz_created: ["Quiz created", "إنشاء اختبار"], act_quiz_updated: ["Quiz updated", "تعديل اختبار"], act_quiz_deleted: ["Quiz deleted", "حذف اختبار"],
  act_quiz_published: ["Quiz published", "نشر اختبار"], act_quiz_unpublished: ["Quiz unpublished", "إلغاء نشر"], act_results_released: ["Results released", "إعلان النتايج"],
  act_results_hidden: ["Results hidden", "إخفاء النتايج"], act_grade_changed: ["Grade changed", "تعديل درجة"], act_attempt_reset: ["Attempt reset", "إعادة محاولة"],
  act_question_regraded: ["Question regraded", "إعادة تصحيح سؤال"], act_announcement: ["Announcement", "إعلان"], act_quiz_started: ["Quiz started", "بدأ اختبار"],
  act_quiz_submitted: ["Quiz submitted", "تسليم اختبار"],
  cannot_delete_self: ["You cannot delete your own account.", "مينفعش تمسح حسابك."],
  doctor_has_courses: ["Move this doctor's courses to another doctor first.", "انقل مواد الدكتور لدكتور تاني الأول."],
  not_submitted: ["The student has not submitted yet.", "الطالب لسه مسلّمش."],
  systemOk: ["System healthy", "النظام شغال"], servedBy: ["Served by container", "الرد من الكونتينر"],
  // errors returned by the API
  bad_credentials: ["Wrong username or password.", "اسم المستخدم أو كلمة المرور غلط."],
  too_many_requests: ["Too many attempts. Wait a minute.", "محاولات كتير. استنى دقيقة."],
  not_signed_in: ["Please sign in again.", "سجّل الدخول تاني."],
  wrong_password: ["The current password is wrong.", "كلمة المرور الحالية غلط."],
  weak_password: ["The password needs at least 8 characters.", "كلمة المرور لازم 8 حروف على الأقل."],
  username_taken: ["This username already exists.", "اسم المستخدم موجود بالفعل."],
  invalid_username: ["Username: 3+ English letters, digits, dot, dash or underscore.", "اسم المستخدم: 3 حروف إنجليزي أو أرقام أو . - _"],
  code_taken: ["This course code already exists.", "كود المادة موجود بالفعل."],
  invalid_doctor_id: ["Choose a doctor.", "اختار دكتور."],
  invalid_title: ["Enter a title.", "اكتب العنوان."], invalid_body: ["Fill in every question and option.", "اكمل كل الأسئلة والاختيارات."],
  invalid_starts_at: ["Choose the opening time.", "حدد ميعاد البداية."], invalid_ends_at: ["Choose the closing time.", "حدد ميعاد النهاية."],
  end_before_start: ["Closing time must be after opening time.", "ميعاد النهاية لازم يكون بعد البداية."],
  one_correct_option: ["Each question needs exactly one correct answer.", "كل سؤال لازم له إجابة صحيحة واحدة."],
  no_questions: ["Add at least one question first.", "ضيف سؤال واحد على الأقل."],
  has_attempts: ["Not possible: students have already started this quiz.", "مينفعش: فيه طلبة بدأوا الاختبار."],
  not_open: ["This quiz is not open.", "الاختبار مش متاح حالياً."],
  time_over: ["Time is over.", "الوقت انتهى."], already_submitted: ["Already submitted.", "تم التسليم بالفعل."],
  cannot_disable_self: ["You cannot disable your own account.", "مينفعش توقف حسابك."],
  error: ["Something went wrong.", "حصل خطأ."],
};

export let lang = read("lang") || "ar";

export function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
export function write(key, value) {
  try { localStorage.setItem(key, value); } catch { /* storage is optional */ }
}
export function t(key) {
  const entry = TEXT[key] || (key.startsWith("invalid_") ? ["Check the entered values.", "راجع البيانات المدخلة."] : TEXT.error);
  return entry[lang === "ar" ? 1 : 0];
}
export function applyLang(next = lang) {
  lang = next;
  write("lang", lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.title = t("appName");
}
export function duration(seconds) {
  if (seconds === null || seconds === undefined) return "—";
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
export function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString(lang === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
}
