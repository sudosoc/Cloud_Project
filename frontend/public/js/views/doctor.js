import { formatDate, t } from "../i18n.js";
import { api, attempt, badge, field, h, head, select, stat, table, toast } from "../ui.js";

export async function quizzes(reload) {
  const list = await api("/doctor/quizzes");
  const run = (action) => attempt(async () => { await action(); reload(); });

  return [
    head(t("quizzes"), h("button", { class: "primary", onclick: () => (location.hash = "#/quiz/new") }, "+ " + t("newQuiz"))),
    list.length ? h("div", { class: "grid" }, list.map((q) => h("article", { class: "card" },
      h("div", { class: "row between" }, h("span", { class: "badge info" }, q.course_code), badge(q.state)),
      h("h2", {}, q.title),
      h("p", { class: "muted" }, `${t("startsAt")}: ${formatDate(q.starts_at)}`),
      h("p", { class: "muted" }, `${t("endsAt")}: ${formatDate(q.ends_at)}`),
      h("p", { class: "muted" }, `${q.duration_min} ${t("minutes")} · ${t("questions")}: ${q.questions} · ${t("attempts")}: ${q.attempts}`),
      h("div", { class: "row" },
        h("button", { class: "small", onclick: () => (location.hash = `#/quiz/${q.id}`) }, t("edit")),
        h("button", { class: "small", onclick: () => (location.hash = `#/results/${q.id}`) }, t("results")),
        h("button", { class: "small", onclick: () => run(() => api(`/doctor/quizzes/${q.id}/publish`, "POST", { published: !q.published })) }, t(q.published ? "unpublish" : "publish")),
        h("button", { class: "small danger", onclick: () => confirm(t("confirmDelete")) && run(() => api(`/doctor/quizzes/${q.id}`, "DELETE")) }, t("delete"))))))
      : h("p", { class: "muted" }, t("empty")),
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
      !locked && h("button", { type: "button", class: "small danger", onclick: () => editor.remove() }, t("delete"))),
    body.node, h("p", { class: "muted" }, t("correctHint")), options,
    kind === "mcq" && !locked && h("button", { type: "button", class: "small", onclick: () => rows.length < 6 && addOption() }, "+ " + t("addOption")),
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
  const duration = field(t("duration"), { type: "number", min: 1, max: 300, value: quiz?.duration_min || 15 });
  const pass = field(t("passPercent"), { type: "number", min: 0, max: 100, value: quiz?.pass_percent ?? 50 });

  const items = [];
  const container = h("div", { class: "list", style: "max-height:none" });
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
        duration_min: Number(duration.input.value), pass_percent: Number(pass.input.value),
        questions: items.map((i) => i.value()),
      });
      toast(t("saved"));
      location.hash = "#/quizzes";
    });
  };

  return [
    head(t(isNew ? "newQuiz" : "editQuiz"), h("button", { onclick: () => (location.hash = "#/quizzes") }, t("back"))),
    h("form", { onsubmit: save },
      h("div", { class: "card" }, h("div", { class: "fields" }, course.node, title.node), description.node,
        h("div", { class: "fields" }, starts.node, ends.node, duration.node, pass.node)),
      h("h2", {}, t("questions")),
      locked && h("p", { class: "badge warn" }, t("locked")),
      container,
      !locked && h("div", { class: "row" },
        h("button", { type: "button", onclick: () => add({ kind: "mcq" }) }, "+ " + t("addMcq")),
        h("button", { type: "button", onclick: () => add({ kind: "tf" }) }, "+ " + t("addTf"))),
      h("div", { class: "row" }, h("button", { class: "primary", type: "submit" }, t("save")))),
  ];
}

export async function results(reload, id) {
  const data = await api(`/doctor/quizzes/${id}/results`);
  const done = data.students.filter((s) => s.submitted_at);
  const percent = (s) => (s.max_score ? (100 * s.score) / s.max_score : 0);
  const average = done.length ? Math.round(done.reduce((sum, s) => sum + percent(s), 0) / done.length) + "%" : "—";
  const rate = done.length ? Math.round((100 * done.filter((s) => percent(s) >= data.pass_percent).length) / done.length) + "%" : "—";

  return [
    head(`${t("results")}: ${data.title}`, h("button", { onclick: () => (location.hash = "#/quizzes") }, t("back"))),
    h("div", { class: "stats" }, stat(t("attempts"), `${done.length} / ${data.students.length}`), stat(t("average"), average), stat(t("passRate"), rate)),
    h("div", { class: "card" }, table(
      [t("fullName"), t("username"), t("score"), t("status"), t("submittedAt")],
      data.students.map((s) => [s.full_name, h("bdi", {}, s.username),
        s.submitted_at ? h("bdi", {}, `${s.score} / ${s.max_score}`) : "—",
        s.submitted_at
          ? h("span", { class: "badge " + (percent(s) >= data.pass_percent ? "ok" : "bad") }, t(percent(s) >= data.pass_percent ? "passed" : "failed"))
          : h("span", { class: "badge" }, t(s.started_at ? "in_progress" : "notTaken")),
        formatDate(s.submitted_at)]))),
    h("div", { class: "card" }, h("h2", {}, t("missedMost")), data.questions.map((q) => h("div", {},
      h("div", { class: "row between" }, h("span", {}, q.body), h("bdi", { class: "muted" }, `${q.missed} / ${q.answered}`)),
      h("div", { class: "bar" }, h("i", { style: `width:${q.answered ? (100 * q.missed) / q.answered : 0}%` }))))),
  ];
}
