// Application shell: session, navigation and routing.
import { applyLang, lang, read, t, write } from "./i18n.js";
import { api, attempt, field, h, modal } from "./ui.js";
import * as admin from "./views/admin.js";
import * as doctor from "./views/doctor.js";
import * as student from "./views/student.js";
import * as shared from "./views/shared.js";

const teaching = { quizzes: doctor.quizzes, quiz: doctor.editor, results: doctor.results, review: doctor.review, course: doctor.course };
const ROUTES = {
  admin: { menu: ["dashboard", "users", "courses", "quizzes", "activity"],
    views: { dashboard: admin.dashboard, users: admin.users, user: admin.user, courses: admin.courses, activity: admin.activity, ...teaching, profile: shared.profile } },
  doctor: { menu: ["dashboard", "courses", "quizzes"],
    views: { dashboard: doctor.dashboard, courses: doctor.courses, ...teaching, profile: shared.profile } },
  student: { menu: ["dashboard", "my", "grades"],
    views: { dashboard: student.dashboard, my: student.quizzes, grades: student.grades, attempt: student.take, profile: shared.profile } },
};
// Pages without their own menu entry highlight their parent.
const PARENT = { user: "users", course: "courses", quiz: "quizzes", results: "quizzes", review: "quizzes", attempt: "my" };
const LABEL = { dashboard: "overview", my: "myQuizzes", courses: "courses" };

const root = document.getElementById("app");
let user = null;
let cleanup = [];
let renderId = 0;

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  write("theme", theme);
}

function toolbar() {
  return [
    h("button", { class: "small", onclick: () => { applyLang(lang === "ar" ? "en" : "ar"); render(); } }, lang === "ar" ? "English" : "العربية"),
    h("button", { class: "small", title: t("theme"), "aria-label": t("theme"), onclick: () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark") }, "◐"),
  ];
}

function loginScreen() {
  const name = field(t("username"), { required: true, autocomplete: "username", dir: "ltr" });
  const pass = field(t("password"), { type: "password", required: true, autocomplete: "current-password", dir: "ltr" });
  return h("div", { class: "login" }, h("div", { class: "card" },
    h("div", { class: "row between" }, h("span", { class: "mark" }, "E"), h("div", { class: "row" }, toolbar())),
    h("div", {}, h("h1", {}, t("appName")), h("p", { class: "muted" }, t("tagline"))),
    h("form", {
      onsubmit: (event) => {
        event.preventDefault();
        attempt(async () => {
          user = await api("/auth/login", "POST", { username: name.input.value, password: pass.input.value });
          location.hash = "#/dashboard";
          render();
        });
      },
    }, name.node, pass.node, h("button", { class: "primary", type: "submit" }, t("signIn")))));
}

function changePassword() {
  const old = field(t("oldPassword"), { type: "password", required: true, autocomplete: "current-password" });
  const next = field(t("newPassword"), { type: "password", required: true, minLength: 8, autocomplete: "new-password" });
  modal(t("changePassword"), [old.node, next.node], () => api("/auth/password", "POST", { old_password: old.input.value, new_password: next.input.value }));
}

async function signOut() {
  await attempt(() => api("/auth/logout", "POST"));
  user = null;
  location.hash = "";
  render();
}

async function render() {
  const mine = ++renderId;
  cleanup.forEach((stop) => stop());
  cleanup = [];
  document.querySelectorAll("dialog").forEach((d) => d.remove());
  if (!user) return root.replaceChildren(loginScreen());

  const routes = ROUTES[user.role];
  let [name, id] = location.hash.replace("#/", "").split("/");
  if (!routes.views[name]) name = "dashboard";

  const main = h("main", {}, h("p", { class: "muted" }, t("loading")));
  root.replaceChildren(
    h("header", { class: "topbar" },
      h("a", { class: "logo", href: "#/dashboard" }, h("span", { class: "mark" }, "E"), t("appName")),
      h("nav", { class: "nav" }, routes.menu.map((item) => h("a", { href: "#/" + item, class: item === (PARENT[name] || name) ? "active" : "" }, t(item === "courses" && user.role === "doctor" ? "myCourses" : item === "quizzes" && user.role === "admin" ? "allQuizzes" : LABEL[item] || item)))),
      h("div", { class: "tools" },
        h("a", { class: "who", href: "#/profile", title: t("profile") }, h("span", { class: "avatar small" }, user.full_name.trim().charAt(0).toUpperCase()), `${user.full_name} · ${t(user.role)}`),
        toolbar(),
        h("button", { class: "small", onclick: changePassword }, t("changePassword")),
        h("button", { class: "small", onclick: signOut }, t("signOut")))),
    main);

  const content = await attempt(() => routes.views[name](render, id, (stop) => {
    if (mine === renderId) cleanup.push(stop); else stop();
  }, user));
  if (mine === renderId) main.replaceChildren(...[content || []].flat(Infinity));
}

window.addEventListener("hashchange", render);
window.addEventListener("signed-out", () => { if (user) { user = null; render(); } });

applyLang();
setTheme(read("theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
user = await api("/auth/me").catch(() => null);
render();
