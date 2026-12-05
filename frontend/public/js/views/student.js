import { formatDate, t } from "../i18n.js";
import { api, attempt, badge, h, head } from "../ui.js";

export async function quizzes() {
  const list = await api("/student/quizzes");

  const start = (q) => (q.state === "in_progress" || confirm(t("confirmStart"))) && attempt(async () => {
    const result = await api(`/student/quizzes/${q.id}/start`, "POST");
    location.hash = `#/attempt/${result.attempt_id}`;
  });

  const action = (q) => {
    if (q.state === "open") return h("button", { class: "primary", onclick: () => start(q) }, t("start"));
    if (q.state === "in_progress") return h("button", { class: "primary", onclick: () => start(q) }, t("resume"));
    if (q.state === "done") return h("button", { onclick: () => (location.hash = `#/attempt/${q.attempt_id}`) }, t("view"));
    return null;
  };

  return [
    head(t("myQuizzes")),
    list.length ? h("div", { class: "grid" }, list.map((q) => h("article", { class: "card" },
      h("div", { class: "row between" }, h("span", { class: "badge info" }, q.course_code), badge(q.state)),
      h("h2", {}, q.title),
      h("p", { class: "muted" }, q.course_name),
      q.description && h("p", {}, q.description),
      h("p", { class: "muted" }, `${t("startsAt")}: ${formatDate(q.starts_at)}`),
      h("p", { class: "muted" }, `${t("endsAt")}: ${formatDate(q.ends_at)}`),
      h("p", { class: "muted" }, `${q.duration_min} ${t("minutes")} · ${t("questions")}: ${q.questions}`),
      q.state === "done" && h("p", {}, `${t("score")}: `, h("bdi", {}, `${q.score} / ${q.max_score}`)),
      h("div", { class: "row" }, action(q)))))
      : h("p", { class: "muted" }, t("empty")),
  ];
}

export async function take(reload, id, onLeave) {
  const data = await api(`/student/attempts/${id}`);
  if (data.state === "done") return result(data);

  const answered = new Set(data.questions.filter((q) => q.chosen).map((q) => q.id));
  const progress = h("span", { class: "muted" });
  const clock = h("b");
  const timer = h("div", { class: "timer" }, h("div", {}, h("div", {}, t("timeLeft")), progress), clock);
  const showProgress = () => (progress.textContent = `${answered.size} / ${data.questions.length} ${t("answered")}`);
  showProgress();

  // Each answer is saved at once, so nothing is lost if the page closes.
  let pending = Promise.resolve();
  const choose = (question, option) => {
    answered.add(question.id);
    showProgress();
    pending = pending.then(() => attempt(() => api(`/student/attempts/${id}/answers`, "PUT", { question_id: question.id, option_id: option.id })));
  };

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
    clock.textContent = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
    timer.classList.toggle("low", left <= 60);
    if (left === 0) submit();
  };
  tick();
  const interval = setInterval(tick, 1000);
  onLeave(() => clearInterval(interval));

  return [
    head(`${data.course_code} — ${data.title}`),
    timer,
    data.questions.map((q, i) => h("section", { class: "card" },
      h("h3", {}, `${i + 1}. ${q.body}`),
      q.options.map((o) => h("label", { class: "choice" },
        h("input", { type: "radio", name: `q${q.id}`, checked: q.chosen === o.id, onchange: () => choose(q, o) }), h("span", {}, o.body))))),
    h("div", { class: "row" }, h("button", { class: "primary", onclick: () => confirm(t("confirmSubmit")) && submit() }, t("submit"))),
  ];
}

function result(data) {
  const percent = data.max_score ? Math.round((100 * data.score) / data.max_score) : 0;
  const passed = percent >= data.pass_percent;
  return [
    head(`${data.course_code} — ${data.title}`, h("button", { onclick: () => (location.hash = "#/my") }, t("back"))),
    h("div", { class: "card" },
      h("p", { class: "muted" }, t("yourScore")),
      h("div", { class: "score" }, `${data.score} / ${data.max_score}`),
      h("div", { class: "row" }, h("span", { class: "badge " + (passed ? "ok" : "bad") }, t(passed ? "passed" : "failed")), h("bdi", {}, `${percent}%`)),
      h("div", { class: "bar" }, h("i", { style: `width:${percent}%` })),
      !data.review_open && h("p", { class: "muted" }, `${t("reviewLater")} ${formatDate(data.ends_at)}`)),
    data.questions.map((q, i) => h("section", { class: "card" },
      h("h3", {}, `${i + 1}. ${q.body}`),
      q.options.map((o) => h("div", { class: "choice " + (o.is_correct ? "right" : q.chosen === o.id ? "wrong" : "") },
        h("span", {}, o.body),
        o.is_correct && h("span", { class: "badge ok" }, t("correct")),
        q.chosen === o.id && h("span", { class: "badge info" }, t("yourChoice")))),
      q.explanation && h("p", { class: "muted" }, q.explanation))),
  ];
}
