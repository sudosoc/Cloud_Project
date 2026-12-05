import { formatDate, t } from "../i18n.js";
import { api, attempt, bar, button, card, field, go, h, head, modal, percentOf, searchTable, select, stat, table } from "../ui.js";

const pct = (value) => (value === null || value === undefined ? "—" : `${value}%`);

export async function dashboard() {
  const [data, health] = await Promise.all([api("/admin/stats"), api("/health")]);
  const s = data.totals;
  return [
    head(t("overview"),
      button("+ " + t("newUser"), go("#/users"), "primary"),
      button("+ " + t("newQuiz"), go("#/quiz/new"), "")),
    h("div", { class: "row" }, h("span", { class: "badge ok" }, t("systemOk")),
      h("span", { class: "muted" }, `${t("servedBy")}: `), h("bdi", { class: "badge" }, health.served_by)),
    h("div", { class: "stats" },
      ["students", "doctors", "courses", "quizzes", "openNow", "attempts"].map((k) => stat(t(k), s[k === "openNow" ? "open_now" : k])),
      stat(t("average"), pct(s.average)), stat(t("passRate"), pct(s.pass_rate))),
    card(t("courses"), table(
      [t("code"), t("courseName"), t("doctor"), t("students"), t("quizzes"), t("average")],
      data.courses.map((c) => [h("a", { href: `#/course/${c.id}` }, c.code), c.name, c.doctor_name, c.students, c.quizzes,
        h("div", { class: "meter" }, h("bdi", {}, pct(c.average)), bar(c.average))]))),
    card(t("recent"), table(
      [t("student"), t("course"), t("title"), t("score"), t("submittedAt"), ""],
      data.recent.map((r) => [r.full_name, r.course_code, r.title, h("bdi", {}, `${r.score} / ${r.max_score}`),
        formatDate(r.submitted_at), button(t("review"), go(`#/review/${r.id}`))]))),
  ];
}

export async function users(reload) {
  const list = await api("/admin/users");

  const create = () => {
    const name = field(t("fullName"), { required: true, maxLength: 100 });
    const user = field(t("username"), { required: true, maxLength: 50, dir: "ltr", autocomplete: "off" });
    const pass = field(t("password"), { type: "password", required: true, minLength: 8, autocomplete: "new-password" });
    const role = select(t("role"), ["student", "doctor", "admin"].map((r) => [r, t(r)]));
    const email = field(t("email"), { type: "email", maxLength: 120, dir: "ltr" });
    const department = field(t("department"), { maxLength: 100 });
    modal(t("newUser"), [name.node, user.node, pass.node, role.node, email.node, department.node], async () => {
      await api("/admin/users", "POST", { full_name: name.input.value, username: user.input.value, password: pass.input.value,
        role: role.input.value, email: email.input.value, department: department.input.value });
      reload();
    });
  };

  const bulk = () => {
    const role = select(t("role"), ["student", "doctor"].map((r) => [r, t(r)]));
    const lines = field(t("bulkHint"), { required: true, rows: 8, dir: "ltr" }, "textarea");
    modal(t("bulkAdd"), [role.node, lines.node], async () => {
      const rows = lines.input.value.split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
        const [username = "", full_name = "", password = ""] = line.split(",").map((x) => x.trim());
        return { username, full_name, password, role: role.input.value };
      });
      await api("/admin/users/bulk", "POST", { users: rows });
      reload();
    });
  };

  const filter = h("select", { "aria-label": t("role") }, h("option", { value: "" }, t("all")),
    ["admin", "doctor", "student"].map((r) => h("option", { value: t(r) }, t(r))));

  return [
    head(t("users"), button("+ " + t("newUser"), create, "primary"), button(t("bulkAdd"), bulk, "")),
    card(null, searchTable(
      [t("fullName"), t("username"), t("role"), t("department"), t("status"), t("lastLogin"), ""],
      list.map((u) => [u.full_name, h("bdi", {}, u.username), t(u.role), u.department || "—",
        h("span", { class: "badge " + (u.active ? "ok" : "bad") }, t(u.active ? "active" : "disabled")),
        formatDate(u.last_login_at), button(t("details"), go(`#/user/${u.id}`))]),
      filter)),
  ];
}

export async function user(reload, id) {
  const { user: u, courses, attempts } = await api(`/admin/users/${id}`);
  const name = field(t("fullName"), { required: true, maxLength: 100, value: u.full_name });
  const email = field(t("email"), { type: "email", maxLength: 120, value: u.email, dir: "ltr" });
  const phone = field(t("phone"), { maxLength: 30, value: u.phone, dir: "ltr" });
  const department = field(t("department"), { maxLength: 100, value: u.department });
  const save = (event) => {
    event.preventDefault();
    attempt(async () => {
      await api(`/admin/users/${u.id}`, "PATCH", { full_name: name.input.value, email: email.input.value, phone: phone.input.value, department: department.input.value });
      reload();
    });
  };
  const reset = () => {
    const pass = field(t("newPassword"), { type: "password", required: true, minLength: 8, autocomplete: "new-password" });
    modal(`${t("resetPassword")}: ${u.username}`, [pass.node], () => api(`/admin/users/${u.id}`, "PATCH", { password: pass.input.value }));
  };
  const toggle = () => attempt(async () => { await api(`/admin/users/${u.id}`, "PATCH", { active: !u.active }); reload(); });
  const remove = () => confirm(t("confirmDeleteUser")) && attempt(async () => { await api(`/admin/users/${u.id}`, "DELETE"); location.hash = "#/users"; });
  const boxes = courses.map((c) => ({ c, input: h("input", { type: "checkbox", checked: c.linked, disabled: u.role !== "student" }) }));
  const saveCourses = () => attempt(async () => {
    await api(`/admin/users/${u.id}/courses`, "PUT", { course_ids: boxes.filter((b) => b.input.checked).map((b) => b.c.id) });
    reload();
  });

  return [
    head(u.full_name, button(t("back"), go("#/users"), "")),
    card(null,
      h("div", { class: "row" }, h("bdi", { class: "badge info" }, u.username), h("span", { class: "badge" }, t(u.role)),
        h("span", { class: "badge " + (u.active ? "ok" : "bad") }, t(u.active ? "active" : "disabled")),
        h("span", { class: "muted" }, `${t("lastLogin")}: ${formatDate(u.last_login_at)}`)),
      h("form", { onsubmit: save }, h("div", { class: "fields" }, name.node, email.node, phone.node, department.node),
        h("div", { class: "row" }, h("button", { class: "primary", type: "submit" }, t("save")),
          button(t("resetPassword"), reset, ""), button(t(u.active ? "disable" : "enable"), toggle, ""), button(t("delete"), remove, "danger")))),
    u.role !== "admin" && card(t("courses"),
      boxes.length ? h("div", { class: "list" }, boxes.map((b) => h("label", { class: "choice" }, b.input, h("span", {}, `${b.c.code} — ${b.c.name}`)))) : h("p", { class: "muted" }, t("empty")),
      u.role === "student" && h("div", { class: "row" }, button(t("saveCourses"), saveCourses, "primary"))),
    u.role === "student" && card(t("grades"), table(
      [t("course"), t("title"), t("score"), t("submittedAt"), ""],
      attempts.map((a) => [a.course_code, a.title, h("bdi", {}, `${a.score} / ${a.max_score} (${percentOf(a)}%)`), formatDate(a.submitted_at), button(t("review"), go(`#/review/${a.id}`))]))),
  ];
}

export async function courses(reload) {
  const [list, people] = await Promise.all([api("/admin/courses"), api("/admin/users")]);
  const doctors = people.filter((u) => u.role === "doctor" && u.active).map((u) => [u.id, u.full_name]);

  const edit = (course) => {
    const code = field(t("code"), { required: true, maxLength: 20, dir: "ltr", value: course?.code || "" });
    const name = field(t("courseName"), { required: true, maxLength: 120, value: course?.name || "" });
    const doctor = select(t("doctor"), doctors, course?.doctor_id);
    const description = field(t("description"), { maxLength: 500, value: course?.description || "" }, "textarea");
    modal(t(course ? "editCourse" : "newCourse"), [code.node, name.node, doctor.node, description.node], async () => {
      await api(course ? `/admin/courses/${course.id}` : "/admin/courses", course ? "PUT" : "POST",
        { code: code.input.value, name: name.input.value, doctor_id: Number(doctor.input.value), description: description.input.value });
      reload();
    });
  };

  const enroll = (course) => attempt(async () => {
    const students = await api(`/admin/courses/${course.id}/students`);
    const boxes = students.map((s) => ({ id: s.id, input: h("input", { type: "checkbox", checked: s.enrolled }), s }));
    modal(`${t("manageStudents")}: ${course.code}`,
      h("div", { class: "list" }, boxes.map((b) => h("label", { class: "choice" }, b.input, h("span", {}, `${b.s.full_name} (${b.s.username})`)))),
      async () => {
        await api(`/admin/courses/${course.id}/students`, "PUT", { student_ids: boxes.filter((b) => b.input.checked).map((b) => b.id) });
        reload();
      });
  });

  const remove = (course) => confirm(t("confirmDeleteCourse")) && attempt(async () => { await api(`/admin/courses/${course.id}`, "DELETE"); reload(); });

  return [
    head(t("courses"), button("+ " + t("newCourse"), () => edit(), "primary")),
    card(null, searchTable(
      [t("code"), t("courseName"), t("doctor"), t("enrolled"), t("actions")],
      list.map((c) => [h("a", { href: `#/course/${c.id}` }, c.code), c.name, c.doctor_name, c.students,
        h("div", { class: "row" }, button(t("edit"), () => edit(c)), button(t("manageStudents"), () => enroll(c)), button(t("delete"), () => remove(c), "small danger"))]))),
  ];
}

export async function activity() {
  const list = await api("/admin/activity");
  return [
    head(t("activity")),
    card(null, searchTable([t("when"), t("who"), t("action"), t("details")],
      list.map((a) => [formatDate(a.created_at), a.full_name || "—", t("act_" + a.action), h("bdi", {}, a.detail)]))),
  ];
}
