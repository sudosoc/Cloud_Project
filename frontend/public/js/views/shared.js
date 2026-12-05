// Pieces used by more than one role.
import { duration, formatDate, t } from "../i18n.js";
import { api, attempt, card, field, h, head, percentOf, toast } from "../ui.js";

export async function profile() {
  const me = await api("/auth/profile");
  const email = field(t("email"), { type: "email", maxLength: 120, value: me.email, dir: "ltr" });
  const phone = field(t("phone"), { maxLength: 30, value: me.phone, dir: "ltr" });
  const bio = field(t("bio"), { maxLength: 500, value: me.bio }, "textarea");
  const save = (event) => {
    event.preventDefault();
    attempt(async () => {
      await api("/auth/profile", "PATCH", { email: email.input.value, phone: phone.input.value, bio: bio.input.value });
      toast(t("saved"));
    });
  };
  const info = [[t("username"), me.username], [t("role"), t(me.role)], [t("department"), me.department || "—"],
    [t("memberSince"), formatDate(me.created_at)], [t("lastLogin"), formatDate(me.last_login_at)]];
  return [
    head(t("profile")),
    card(null, h("div", { class: "row" },
      h("span", { class: "avatar" }, me.full_name.trim().charAt(0).toUpperCase()),
      h("div", {}, h("h2", {}, me.full_name), h("p", { class: "muted" }, t(me.role)))),
    h("dl", { class: "facts" }, info.map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, h("bdi", {}, v)))))),
    card(t("details"), h("form", { onsubmit: save },
      h("div", { class: "fields" }, email.node, phone.node), bio.node,
      h("div", { class: "row" }, h("button", { class: "primary", type: "submit" }, t("save"))))),
  ];
}

export function scoreCard(data) {
  const percent = percentOf(data);
  const passed = percent >= data.pass_percent;
  return card(null,
    h("p", { class: "muted" }, t("score")),
    h("div", { class: "score" }, `${data.score} / ${data.max_score}`),
    h("div", { class: "row" }, h("span", { class: "badge " + (passed ? "ok" : "bad") }, t(passed ? "passed" : "failed")),
      h("bdi", {}, `${percent}%`), h("span", { class: "muted" }, `${t("timeTaken")}: `), h("bdi", { class: "muted" }, duration(data.seconds_taken))),
    h("div", { class: "bar" }, h("i", { style: `width:${percent}%` })),
    data.feedback && h("p", { class: "note" }, `${t("feedback")}: ${data.feedback}`));
}

// One answered question with the right answer marked. `controls` adds the doctor's buttons.
export function reviewQuestion(q, index, controls) {
  const tone = q.awarded >= q.points ? "ok" : q.awarded > 0 ? "warn" : "bad";
  return h("section", { class: "card" },
    h("div", { class: "row between" },
      h("h3", {}, `${index + 1}. ${q.body}`),
      h("div", { class: "row" },
        q.manual_points !== null && h("span", { class: "badge warn" }, t("manual")),
        !q.chosen && h("span", { class: "badge" }, t("noAnswer")),
        h("span", { class: "badge " + tone }, h("bdi", {}, `${q.awarded} / ${q.points}`)))),
    q.options.map((o) => h("div", { class: "choice " + (o.is_correct ? "right" : q.chosen === o.id ? "wrong" : "") },
      h("span", {}, o.body),
      o.is_correct && h("span", { class: "badge ok" }, t("correct")),
      q.chosen === o.id && h("span", { class: "badge info" }, t("yourChoice")))),
    q.explanation && h("p", { class: "muted" }, q.explanation),
    controls);
}
