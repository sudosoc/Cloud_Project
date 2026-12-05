import { duration, formatDate, t } from "../i18n.js";
import { api, attempt, badge, bar, button, card, go, h, head, percentOf, searchTable, stat } from "../ui.js";
import { reviewQuestion, scoreCard } from "./shared.js";

const start = (q) => (q.state === "in_progress" || confirm(t("confirmStart"))) && attempt(async () => {
  const result = await api(`/student/quizzes/${q.id}/start`, "POST");
  location.hash = `#/attempt/${result.attempt_id}`;
});

function quizCard(q) {
  let action = null;
  if (q.state === "open") action = button(t("start"), () => start(q), "primary");
  if (q.state === "in_progress") action = button(t("resume"), () => start(q), "primary");
  if (q.state === "done") action = button(t(q.review_visible ? "review" : "view"), go(`#/attempt/${q.attempt_id}`), "");
  return h("article", { class: "card" },
    h("div", { class: "row between" }, h("span", { class: "badge info" }, q.course_code), badge(q.state)),
    h("h2", {}, q.title),
    h("p", { class: "muted" }, q.course_name),
    q.description && h("p", {}, q.description),
    h("p", { class: "muted" }, `${t("startsAt")}: ${formatDate(q.starts_at)}`),
    h("p", { class: "muted" }, `${t("endsAt")}: ${formatDate(q.ends_at)}`),
    h("p", { class: "muted" }, `${q.duration_min} ${t("minutes")} · ${t("questions")}: ${q.questions}`),
    q.state === "done" && h("p", {}, `${t("score")}: `, q.result_visible ? h("bdi", {}, `${q.score} / ${q.max_score}`) : t("pending")),
    action && h("div", { class: "row" }, action));
}

const grid = (items) => (items.length ? h("div", { class: "grid" }, items) : h("p", { class: "muted" }, t("empty")));

export async function dashboard() {
  const data = await api("/student/summary");
  const s = data.totals;
  return [
    head(t("overview")),
    h("div", { class: "stats" }, ["courses", "available", "upcoming", "completed"].map((k) => stat(t(k), s[k])),
      stat(t("passedCount"), s.passed), stat(t("average"), s.average === null ? "—" : `${s.average}%`)),
    h("h2", {}, t("activeQuizzes")),
    grid(data.quizzes.filter((q) => ["open", "in_progress", "upcoming"].includes(q.state)).map(quizCard)),
    card(t("announcements"), data.announcements.length ? data.announcements.map((a) => h("div", { class: "note" },
      h("div", { class: "row" }, h("span", { class: "badge info" }, a.course_code), h("h3", {}, a.title)),
      h("p", {}, a.body), h("p", { class: "muted" }, formatDate(a.created_at)))) : h("p", { class: "muted" }, t("empty"))),
    h("h2", {}, t("myCourses")),
    grid(data.courses.map((c) => h("article", { class: "card" }, h("span", { class: "badge info" }, c.code), h("h2", {}, c.name),
      h("p", { class: "muted" }, c.doctor_name), c.description && h("p", {}, c.description)))),
  ];
}

export async function quizzes() {
  const list = await api("/student/quizzes");
  return [head(t("myQuizzes")), grid(list.map(quizCard))];
}

export async function grades() {
  const data = await api("/student/summary");
  const done = data.quizzes.filter((q) => q.state === "done" || q.state === "missed");
  const s = data.totals;
  return [
    head(t("grades")),
    h("div", { class: "stats" }, stat(t("completed"), s.completed), stat(t("passedCount"), s.passed), stat(t("average"), s.average === null ? "—" : `${s.average}%`)),
    card(null, searchTable([t("course"), t("title"), t("status"), t("score"), t("submittedAt"), ""],
      done.map((q) => {
        const shown = q.state === "done" && q.result_visible;
        const passed = shown && percentOf(q) >= q.pass_percent;
        return [q.course_code, q.title,
          q.state === "missed" ? badge("missed") : shown ? h("span", { class: "badge " + (passed ? "ok" : "bad") }, t(passed ? "passed" : "failed")) : h("span", { class: "badge warn" }, t("pending")),
          shown ? h("div", { class: "meter" }, h("bdi", {}, `${q.score} / ${q.max_score} (${percentOf(q)}%)`), bar(percentOf(q))) : "—",
          formatDate(q.submitted_at),
          q.review_visible && q.state === "done" ? button(t("review"), go(`#/attempt/${q.attempt_id}`), "small primary") : ""];
      }))),
  ];
}

export async function take(reload, id, onLeave) {
  const data = await api(`/student/attempts/${id}`);
  if (data.state === "done") return result(data);

  const answered = new Set(data.questions.filter((q) => q.chosen).map((q) => q.id));
  const progress = h("span", { class: "muted" });
  const clock = h("b");
  const timer = h("div", { class: "timer" }, h("div", {}, h("div", {}, t("timeLeft")), progress), clock);

  const cards = [];
  const dots = data.questions.map((q, i) => h("button", { type: "button", class: "dot", onclick: () => cards[i].scrollIntoView({ behavior: "smooth", block: "center" }) }, i + 1));
  const showProgress = () => {
    progress.textContent = `${answered.size} / ${data.questions.length} ${t("answered")}`;
    data.questions.forEach((q, i) => dots[i].classList.toggle("answered", answered.has(q.id)));
  };

  // Each answer is saved at once, so nothing is lost if the page closes.
  let pending = Promise.resolve();
  const choose = (question, option) => {
    answered.add(question.id);
    showProgress();
    pending = pending.then(() => attempt(() => api(`/student/attempts/${id}/answers`, "PUT", { question_id: question.id, option_id: option.id })));
  };

  data.questions.forEach((q, i) => cards.push(h("section", { class: "card" },
    h("div", { class: "row between" }, h("h3", {}, `${i + 1}. ${q.body}`),
      h("div", { class: "row" }, h("bdi", { class: "badge" }, q.points),
        button("⚑ " + t("flag"), () => dots[i].classList.toggle("flagged")))),
    q.options.map((o) => h("label", { class: "choice" },
      h("input", { type: "radio", name: `q${q.id}`, checked: q.chosen === o.id, onchange: () => choose(q, o) }), h("span", {}, o.body))))));
  showProgress();

  let finished = false;
  const submit = async () => {
    if (finished) return;
    finished = true;
    await pending;
    const ok = await attempt(() => api(`/student/attempts/${id}/submit`, "POST"));
    if (ok) reload(); else finished = false;
  };

  const end = Date.now() + data.seconds_left * 1000;
  const tick = () => {
    const left = Math.max(0, Math.round((end - Date.now()) / 1000));
    clock.textContent = duration(left);
    timer.classList.toggle("low", left <= 60);
    if (left === 0) submit();
  };
  tick();
  const interval = setInterval(tick, 1000);
  const watch = () => { if (document.hidden && !finished) api(`/student/attempts/${id}/focus`, "POST").catch(() => {}); };
  document.addEventListener("visibilitychange", watch);
  onLeave(() => { clearInterval(interval); document.removeEventListener("visibilitychange", watch); });

  return [
    head(`${data.course_code} — ${data.title}`),
    timer,
    h("nav", { class: "dots", "aria-label": t("jump") }, dots),
    cards,
    h("div", { class: "row" }, button(t("submit"), () => confirm(t("confirmSubmit")) && submit(), "primary")),
  ];
}

function result(data) {
  let message = null;
  if (!data.review_visible) {
    if (data.review_mode === "never") message = t("noReview");
    else if (data.review_mode === "after_close") message = `${t("reviewAfter")} ${formatDate(data.ends_at)}`;
  }
  return [
    head(`${data.course_code} — ${data.title}`, button(t("back"), go("#/grades"), "")),
    data.result_visible ? scoreCard(data) : card(null, h("h2", {}, t("resultHidden"))),
    message && h("p", { class: "muted" }, message),
    data.questions.map((q, i) => reviewQuestion(q, i)),
  ];
}
