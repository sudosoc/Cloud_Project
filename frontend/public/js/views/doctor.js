// Teaching screens, used by doctors and by the administrator.
import { duration, formatDate, t } from "../i18n.js";
import { api, attempt, badge, bar, button, card, downloadCsv, field, go, h, head, modal, percentOf, searchTable, select, stat, table, toast } from "../ui.js";
import { reviewQuestion, scoreCard } from "./shared.js";

const pct = (value) => (value === null || value === undefined ? "—" : `${value}%`);

function quizCard(q, reload, isAdmin) {
  const run = (action) => attempt(async () => { await action(); reload(); });
  const remove = () => confirm(t(q.attempts && isAdmin ? "confirmDeleteQuizAll" : "confirmDelete")) && run(() => api(`/doctor/quizzes/${q.id}`, "DELETE"));
  return h("article", { class: "card" },
    h("div", { class: "row between" }, h("span", { class: "badge info" }, q.course_code), badge(q.state)),
    h("h2", {}, q.title),
    isAdmin && h("p", { class: "muted" }, q.doctor_name),
    h("p", { class: "muted" }, `${t("startsAt")}: ${formatDate(q.starts_at)}`),
    h("p", { class: "muted" }, `${t("endsAt")}: ${formatDate(q.ends_at)}`),
    h("p", { class: "muted" }, `${q.duration_min} ${t("minutes")} · ${t("questions")}: ${q.questions} · ${t("attempts")}: ${q.attempts} / ${q.students}`),
    bar(q.students ? (100 * q.attempts) / q.students : 0),
    h("div", { class: "row" },
      button(t("results"), go(`#/results/${q.id}`), "small primary"),
      button(t("edit"), go(`#/quiz/${q.id}`)),
      button(t(q.published ? "unpublish" : "publish"), () => run(() => api(`/doctor/quizzes/${q.id}/publish`, "POST", { published: !q.published }))),
      button(t("duplicate"), () => run(() => api(`/doctor/quizzes/${q.id}/duplicate`, "POST"))),
      button(t("delete"), remove, "small danger")));
}

const grid = (items) => (items.length ? h("div", { class: "grid" }, items) : h("p", { class: "muted" }, t("empty")));

export async function dashboard(reload) {
  const data = await api("/doctor/summary");
  const s = data.totals;
  return [
    head(t("overview"), button("+ " + t("newQuiz"), go("#/quiz/new"), "primary")),
    h("div", { class: "stats" }, ["courses", "students", "quizzes", "attempts"].map((k) => stat(t(k), s[k])), stat(t("average"), pct(s.average))),
    h("h2", {}, t("activeQuizzes")),
    grid(data.active.map((q) => quizCard(q, reload))),
    card(t("recent"), table([t("student"), t("title"), t("score"), t("submittedAt"), ""],
      data.recent.map((r) => [r.full_name, r.title, h("bdi", {}, `${r.score} / ${r.max_score}`), formatDate(r.submitted_at), button(t("review"), go(`#/review/${r.id}`))]))),
  ];
}

export async function courses() {
  const list = await api("/doctor/courses");
  return [
    head(t("myCourses")),
    grid(list.map((c) => h("article", { class: "card" },
      h("span", { class: "badge info" }, c.code), h("h2", {}, c.name),
      c.description && h("p", { class: "muted" }, c.description),
      h("p", { class: "muted" }, `${t("students")}: ${c.students} · ${t("quizzes")}: ${c.quizzes} · ${t("average")}: ${pct(c.average)}`),
      bar(c.average),
      h("div", { class: "row" }, button(t("details"), go(`#/course/${c.id}`), "small primary"))))),
  ];
}

export async function course(reload, id) {
  const data = await api(`/doctor/courses/${id}`);
  const announce = () => {
    const title = field(t("title"), { required: true, maxLength: 150 });
    const message = field(t("message"), { required: true, maxLength: 2000, rows: 5 }, "textarea");
    modal(t("newAnnouncement"), [title.node, message.node], async () => {
      await api(`/doctor/courses/${id}/announcements`, "POST", { title: title.input.value, body: message.input.value });
      reload();
    });
  };
  const remove = (a) => attempt(async () => { await api(`/doctor/announcements/${a.id}`, "DELETE"); reload(); });
  return [
    head(`${data.course.code} — ${data.course.name}`, button("+ " + t("newAnnouncement"), announce, "primary"), button("+ " + t("newQuiz"), go("#/quiz/new"), "")),
    card(t("announcements"), data.announcements.length ? data.announcements.map((a) => h("div", { class: "note" },
      h("div", { class: "row between" }, h("h3", {}, a.title), button(t("delete"), () => remove(a), "small danger")),
      h("p", {}, a.body), h("p", { class: "muted" }, formatDate(a.created_at)))) : h("p", { class: "muted" }, t("empty"))),
    card(t("students"), searchTable([t("fullName"), t("username"), t("department"), t("email"), t("attempts"), t("average")],
      data.students.map((s) => [s.full_name, h("bdi", {}, s.username), s.department || "—", h("bdi", {}, s.email || "—"), s.attempts, pct(s.average)]))),
    h("h2", {}, t("quizzes")),
    grid(data.quizzes.map((q) => quizCard(q, reload))),
  ];
}

export async function quizzes(reload, id, onLeave, user) {
  const list = await api("/doctor/quizzes");
  const isAdmin = user.role === "admin";
  return [
    head(t(isAdmin ? "allQuizzes" : "quizzes"), button("+ " + t("newQuiz"), go("#/quiz/new"), "primary")),
    grid(list.map((q) => quizCard(q, reload, isAdmin))),
  ];
}

// <input type="datetime-local"> works in the browser's local time.
function toLocal(value) {
  const d = value ? new Date(value) : new Date();
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
const toIso = (value) => (value ? new Date(value).toISOString() : "");

let radioGroup = 0;

function questionEditor(data, locked) {
  const kind = data.kind;
  const group = `q${++radioGroup}`;
  const body = field(t("question"), { required: true, maxLength: 1000, value: data.body || "", disabled: locked }, "textarea");
  const points = field(t("points"), { type: "number", min: 1, max: 100, value: data.points || 1, disabled: locked });
  const explanation = field(t("explanation"), { maxLength: 1000, value: data.explanation || "", disabled: locked });
  const options = h("div", { class: "list" });
  const rows = [];

  const addOption = (option = {}) => {
    const radio = h("input", { type: "radio", name: group, checked: !!option.is_correct, disabled: locked, "aria-label": t("correct") });
    const input = h("input", { required: true, maxLength: 300, placeholder: t("option"), disabled: locked });
    input.value = option.body || "";
    const row = { radio, input };
    const node = h("div", { class: "option-row" }, radio, input,
      kind === "mcq" && !locked && h("button", {
        type: "button", class: "small danger", "aria-label": t("delete"),
        onclick: () => { if (rows.length > 2) { rows.splice(rows.indexOf(row), 1); node.remove(); } },
      }, "×"));
    rows.push(row);
    options.append(node);
  };

  const initial = data.options || (kind === "tf"
    ? [{ body: t("trueText"), is_correct: true }, { body: t("falseText") }]
    : [{ is_correct: true }, {}, {}, {}]);
  initial.forEach(addOption);

  const editor = {
    value: () => ({
      kind, body: body.input.value, points: Number(points.input.value), explanation: explanation.input.value,
      options: rows.map((r) => ({ body: r.input.value, is_correct: r.radio.checked })),
    }),
  };
  editor.node = h("section", { class: "card" },
    h("div", { class: "row between" }, h("span", { class: "badge info" }, kind === "tf" ? `${t("trueText")} / ${t("falseText")}` : "MCQ"),
      !locked && button(t("delete"), () => editor.remove(), "small danger")),
    body.node, h("p", { class: "muted" }, t("correctHint")), options,
    kind === "mcq" && !locked && button("+ " + t("addOption"), () => rows.length < 6 && addOption()),
    h("div", { class: "fields" }, points.node, explanation.node));
  return editor;
}

export async function editor(reload, id) {
  const isNew = id === "new";
  const [courses, quiz] = await Promise.all([api("/doctor/courses"), isNew ? null : api(`/doctor/quizzes/${id}`)]);
  const locked = !!quiz?.attempts;
  const now = Date.now();

  const course = select(t("course"), courses.map((c) => [c.id, `${c.code} — ${c.name}`]), quiz?.course_id);
  const title = field(t("title"), { required: true, maxLength: 150, value: quiz?.title || "" });
  const description = field(t("description"), { maxLength: 1000, value: quiz?.description || "" }, "textarea");
  const starts = field(t("startsAt"), { type: "datetime-local", required: true, value: toLocal(quiz?.starts_at) });
  const ends = field(t("endsAt"), { type: "datetime-local", required: true, value: toLocal(quiz?.ends_at || now + 86400000) });
  const length = field(t("duration"), { type: "number", min: 1, max: 300, value: quiz?.duration_min || 15 });
  const pass = field(t("passPercent"), { type: "number", min: 0, max: 100, value: quiz?.pass_percent ?? 50 });
  const resultMode = select(t("resultMode"), ["immediate", "after_close", "manual"].map((v) => [v, t("res_" + v)]), quiz?.result_mode || "immediate");
  const reviewMode = select(t("reviewMode"), ["after_close", "immediate", "never"].map((v) => [v, t("rev_" + v)]), quiz?.review_mode || "after_close");
  const warning = h("p", { class: "badge warn" }, t("reviewWarning"));
  const showWarning = () => (warning.hidden = reviewMode.input.value !== "immediate");
  reviewMode.input.addEventListener("change", showWarning);
  showWarning();
  const shuffle = h("input", { type: "checkbox", checked: !!quiz?.shuffle });

  const items = [];
  const container = h("div", { class: "stack" });
  const add = (data) => {
    const item = questionEditor(data, locked);
    item.remove = () => { items.splice(items.indexOf(item), 1); item.node.remove(); };
    items.push(item);
    container.append(item.node);
  };
  (quiz?.questions || []).forEach(add);

  const save = async (event) => {
    event.preventDefault();
    await attempt(async () => {
      await api(isNew ? "/doctor/quizzes" : `/doctor/quizzes/${id}`, isNew ? "POST" : "PUT", {
        course_id: Number(course.input.value), title: title.input.value, description: description.input.value,
        starts_at: toIso(starts.input.value), ends_at: toIso(ends.input.value),
        duration_min: Number(length.input.value), pass_percent: Number(pass.input.value),
        result_mode: resultMode.input.value, review_mode: reviewMode.input.value, shuffle: shuffle.checked,
        questions: items.map((i) => i.value()),
      });
      toast(t("saved"));
      location.hash = "#/quizzes";
    });
  };

  return [
    head(t(isNew ? "newQuiz" : "editQuiz"), button(t("back"), go("#/quizzes"), "")),
    h("form", { onsubmit: save },
      card(null, h("div", { class: "fields" }, course.node, title.node), description.node,
        h("div", { class: "fields" }, starts.node, ends.node, length.node, pass.node),
        h("div", { class: "fields" }, resultMode.node, reviewMode.node),
        warning, h("label", { class: "check" }, shuffle, t("shuffle"))),
      h("h2", {}, t("questions")),
      locked && h("p", { class: "badge warn" }, t("locked")),
      container,
      !locked && h("div", { class: "row" },
        button("+ " + t("addMcq"), () => add({ kind: "mcq" }), ""),
        button("+ " + t("addTf"), () => add({ kind: "tf" }), "")),
      h("div", { class: "row" }, h("button", { class: "primary", type: "submit" }, t("save")))),
  ];
}

export async function results(reload, id) {
  const data = await api(`/doctor/quizzes/${id}/results`);
  const done = data.students.filter((s) => s.submitted_at);
  const passed = (s) => percentOf(s) >= data.pass_percent;
  const average = done.length ? Math.round(done.reduce((sum, s) => sum + percentOf(s), 0) / done.length) : null;
  const rate = done.length ? Math.round((100 * done.filter(passed).length) / done.length) : null;
  const meanTime = done.length ? Math.round(done.reduce((sum, s) => sum + s.seconds_taken, 0) / done.length) : null;
  const run = (action) => attempt(async () => { await action(); reload(); });
  const status = (s) => (s.submitted_at ? t(passed(s) ? "passed" : "failed") : t(s.started_at ? "in_progress" : "notTaken"));

  const exportRows = () => downloadCsv(`results-${data.course_code}-${id}.csv`, [
    [t("fullName"), t("username"), t("score"), "%", t("status"), t("startedAt"), t("submittedAt"), t("timeTaken"), t("leftPage")],
    ...data.students.map((s) => [s.full_name, s.username, s.submitted_at ? `${s.score}/${s.max_score}` : "", s.submitted_at ? percentOf(s) : "",
      status(s), formatDate(s.started_at), formatDate(s.submitted_at), duration(s.seconds_taken), s.focus_lost ?? ""]),
  ]);

  const regrade = (q, payload) => confirm(t("confirmRegrade")) && run(() => api(`/doctor/questions/${q.id}/regrade`, "POST", payload));

  return [
    head(`${t("results")}: ${data.title}`,
      button(t(data.results_released ? "hideResults" : "release"), () => run(() => api(`/doctor/quizzes/${id}/release`, "POST", { released: !data.results_released })), data.results_released ? "" : "primary"),
      button(t("exportCsv"), exportRows, ""),
      button(t("back"), go("#/quizzes"), "")),
    h("div", { class: "row" }, h("span", { class: "badge info" }, data.course_code),
      h("span", { class: "badge" }, `${t("resultMode")} ${t("res_" + data.result_mode)}`),
      data.results_released && h("span", { class: "badge ok" }, t("released"))),
    h("div", { class: "stats" }, stat(t("attempts"), `${done.length} / ${data.students.length}`), stat(t("average"), pct(average)), stat(t("passRate"), pct(rate)), stat(t("timeTaken"), duration(meanTime))),
    card(t("students"), searchTable(
      [t("fullName"), t("status"), t("score"), t("startedAt"), t("submittedAt"), t("timeTaken"), t("answeredCount"), t("leftPage"), ""],
      data.students.map((s) => [
        h("div", {}, s.full_name, h("div", { class: "muted" }, h("bdi", {}, s.username))),
        h("span", { class: "badge " + (s.submitted_at ? (passed(s) ? "ok" : "bad") : s.started_at ? "warn" : "") }, status(s)),
        s.submitted_at ? h("bdi", {}, `${s.score} / ${s.max_score} (${percentOf(s)}%)`) : "—",
        formatDate(s.started_at), formatDate(s.submitted_at), h("bdi", {}, duration(s.seconds_taken)),
        s.attempt_id ? h("bdi", {}, `${s.answered} / ${data.questions_count}`) : "—",
        s.attempt_id ? s.focus_lost : "—",
        s.attempt_id ? h("div", { class: "row" },
          button(t("review"), go(`#/review/${s.attempt_id}`), "small primary"),
          button(t("reset"), () => confirm(t("confirmReset")) && run(() => api(`/doctor/attempts/${s.attempt_id}`, "DELETE")), "small danger")) : "",
      ]))),
    h("h2", {}, t("questionAnalysis")),
    data.questions.map((q, i) => card(null,
      h("div", { class: "row between" }, h("h3", {}, `${i + 1}. ${q.body}`), h("bdi", { class: "muted" }, `${t("missedMost")}: ${q.missed} / ${q.answered}`)),
      bar(q.answered ? (100 * q.missed) / q.answered : 0),
      h("details", {}, h("summary", {}, t("details")),
        h("div", { class: "stack" }, q.options.map((o) => h("div", { class: "choice " + (o.is_correct ? "right" : "") }, h("span", {}, o.body),
          o.is_correct ? h("span", { class: "badge ok" }, t("correct")) : button(t("makeCorrect"), () => regrade(q, { option_id: o.id })))),
        h("div", { class: "row" }, button(t("awardAll"), () => regrade(q, { award_all: true }))))))),
  ];
}

export async function review(reload, id) {
  const data = await api(`/doctor/attempts/${id}`);
  const submitted = !!data.submitted_at;
  const grade = (q, points) => attempt(async () => { await api(`/doctor/attempts/${id}/grade`, "PUT", { question_id: q.id, points }); toast(t("saved")); reload(); });
  const note = field(t("feedback"), { maxLength: 1000, value: data.feedback }, "textarea");
  const saveNote = () => attempt(async () => { await api(`/doctor/attempts/${id}/feedback`, "PUT", { feedback: note.input.value }); toast(t("saved")); });

  const controls = (q) => {
    const custom = h("input", { type: "number", min: 0, max: q.points, value: q.awarded, class: "tiny", "aria-label": t("points") });
    return h("div", { class: "row controls" },
      button(t("markCorrect"), () => grade(q, q.points)),
      button(t("markWrong"), () => grade(q, 0)),
      custom, button(t("setPoints"), () => grade(q, Number(custom.value))),
      q.manual_points !== null && button(t("markAuto"), () => grade(q, null)));
  };

  return [
    head(`${data.full_name} — ${data.title}`, button(t("back"), go(`#/results/${data.quiz_id}`), "")),
    h("div", { class: "row" }, h("span", { class: "badge info" }, data.course_code), h("bdi", { class: "badge" }, data.username),
      h("span", { class: "muted" }, `${t("startedAt")}: ${formatDate(data.started_at)}`),
      h("span", { class: "muted" }, `${t("submittedAt")}: ${formatDate(data.submitted_at)}`),
      h("span", { class: "muted" }, `${t("leftPage")}: ${data.focus_lost}`)),
    submitted ? scoreCard(data) : h("p", { class: "badge warn" }, t("not_submitted")),
    submitted && card(null, note.node, h("div", { class: "row" }, button(t("save"), saveNote, "primary"))),
    data.questions.map((q, i) => reviewQuestion(q, i, submitted && controls(q))),
  ];
}
