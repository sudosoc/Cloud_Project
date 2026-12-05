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
export function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString(lang === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
}
