import { t } from "../i18n.js";
import { api, attempt, field, h, head, modal, select, stat, table } from "../ui.js";

export async function dashboard() {
  const s = await api("/admin/stats");
  return [head(t("dashboard")), h("div", { class: "stats" },
    ["students", "doctors", "courses", "quizzes", "attempts"].map((k) => stat(t(k), s[k])))];
}

export async function users(reload) {
  const list = await api("/admin/users");

  const create = () => {
    const name = field(t("fullName"), { required: true, maxLength: 100 });
    const user = field(t("username"), { required: true, maxLength: 50, dir: "ltr", autocomplete: "off" });
    const pass = field(t("password"), { type: "password", required: true, minLength: 8, autocomplete: "new-password" });
    const role = select(t("role"), ["student", "doctor", "admin"].map((r) => [r, t(r)]));
    modal(t("newUser"), [name.node, user.node, pass.node, role.node], async () => {
      await api("/admin/users", "POST", { full_name: name.input.value, username: user.input.value, password: pass.input.value, role: role.input.value });
      reload();
    });
  };

  const reset = (u) => {
    const pass = field(t("newPassword"), { type: "password", required: true, minLength: 8, autocomplete: "new-password" });
    modal(`${t("resetPassword")}: ${u.username}`, [pass.node], () => api(`/admin/users/${u.id}`, "PATCH", { password: pass.input.value }));
  };

  const toggle = (u) => attempt(async () => { await api(`/admin/users/${u.id}`, "PATCH", { active: !u.active }); reload(); });

  return [
    head(t("users"), h("button", { class: "primary", onclick: create }, "+ " + t("newUser"))),
    h("div", { class: "card" }, table(
      [t("fullName"), t("username"), t("role"), t("status"), t("actions")],
      list.map((u) => [u.full_name, h("bdi", {}, u.username), t(u.role),
        h("span", { class: "badge " + (u.active ? "ok" : "bad") }, t(u.active ? "active" : "disabled")),
        h("div", { class: "row" },
          h("button", { class: "small", onclick: () => reset(u) }, t("resetPassword")),
          h("button", { class: "small", onclick: () => toggle(u) }, t(u.active ? "disable" : "enable")))]))),
  ];
}

export async function courses(reload) {
  const [list, people] = await Promise.all([api("/admin/courses"), api("/admin/users")]);
  const doctors = people.filter((u) => u.role === "doctor" && u.active).map((u) => [u.id, u.full_name]);

  const edit = (course) => {
    const code = field(t("code"), { required: true, maxLength: 20, dir: "ltr", value: course?.code || "" });
    const name = field(t("courseName"), { required: true, maxLength: 120, value: course?.name || "" });
    const doctor = select(t("doctor"), doctors, course?.doctor_id);
    modal(t(course ? "editCourse" : "newCourse"), [code.node, name.node, doctor.node], async () => {
      await api(course ? `/admin/courses/${course.id}` : "/admin/courses", course ? "PUT" : "POST",
        { code: code.input.value, name: name.input.value, doctor_id: Number(doctor.input.value) });
      reload();
    });
  };

  const enroll = (course) => attempt(async () => {
    const students = await api(`/admin/courses/${course.id}/students`);
    const boxes = students.map((s) => ({ id: s.id, input: h("input", { type: "checkbox", checked: s.enrolled }), s }));
    modal(`${t("manageStudents")}: ${course.code}`,
      h("div", { class: "list" }, boxes.map((b) => h("label", { class: "choice" }, b.input, `${b.s.full_name} (${b.s.username})`))),
      async () => {
        await api(`/admin/courses/${course.id}/students`, "PUT", { student_ids: boxes.filter((b) => b.input.checked).map((b) => b.id) });
        reload();
      });
  });

  return [
    head(t("courses"), h("button", { class: "primary", onclick: () => edit() }, "+ " + t("newCourse"))),
    h("div", { class: "card" }, table(
      [t("code"), t("courseName"), t("doctor"), t("enrolled"), t("actions")],
      list.map((c) => [h("bdi", {}, c.code), c.name, c.doctor_name, c.students,
        h("div", { class: "row" },
          h("button", { class: "small", onclick: () => edit(c) }, t("edit")),
          h("button", { class: "small", onclick: () => enroll(c) }, t("manageStudents")))]))),
  ];
}
