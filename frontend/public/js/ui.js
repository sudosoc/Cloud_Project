// Small helpers. All text goes through textContent, so user input is never run as HTML.
import { t } from "./i18n.js";

export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key === "class") node.className = value;
    else if (key in node && key !== "list") node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false)
    .map((c) => (c instanceof Node ? c : String(c))));
  return node;
}

export async function api(path, method = "GET", data) {
  const response = await fetch("/api" + path, {
    method,
    headers: method === "GET" ? {} : { "Content-Type": "application/json" },
    body: method === "GET" ? undefined : JSON.stringify(data || {}),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code = response.status === 429 ? "too_many_requests" : payload.error || "error";
    if (code === "not_signed_in") window.dispatchEvent(new Event("signed-out"));
    throw new Error(code);
  }
  return payload;
}

export function toast(message, bad = false) {
  const node = h("div", { class: bad ? "toast bad" : "toast" }, message);
  document.getElementById("toasts").append(node);
  setTimeout(() => node.remove(), 4000);
}

// Run an action and show any API error to the user.
export async function attempt(action) {
  try { return await action(); }
  catch (error) { toast(t(error.message), true); return undefined; }
}

export function field(label, props = {}, tag = "input") {
  const input = h(tag, props);
  if (props.value !== undefined) input.value = props.value;
  return { input, node: h("label", {}, label, input) };
}

export function select(label, options, value) {
  const input = h("select", {}, options.map(([v, text]) => h("option", { value: String(v) }, text)));
  if (value !== undefined) input.value = String(value);
  return { input, node: h("label", {}, label, input) };
}

export function modal(title, content, onSave) {
  const dialog = h("dialog");
  const form = h("form", {
    onsubmit: async (event) => {
      event.preventDefault();
      await attempt(async () => { await onSave(); dialog.close(); toast(t("saved")); });
    },
  }, content,
  h("div", { class: "row" },
    h("button", { class: "primary", type: "submit" }, t("save")),
    h("button", { type: "button", onclick: () => dialog.close() }, t("cancel"))));
  dialog.append(h("h2", {}, title), form);
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

export function table(headers, rows) {
  if (!rows.length) return h("p", { class: "muted" }, t("empty"));
  return h("div", { class: "table" }, h("table", {},
    h("thead", {}, h("tr", {}, headers.map((x) => h("th", {}, x)))),
    h("tbody", {}, rows.map((cells) => h("tr", {}, cells.map((c) => h("td", {}, c)))))));
}

const TONE = { open: "ok", done: "info", in_progress: "warn", upcoming: "warn", missed: "bad", draft: "", closed: "" };
export const badge = (state) => h("span", { class: "badge " + (TONE[state] || "") }, t(state));

export const stat = (label, value) => h("div", { class: "card stat" }, h("strong", {}, value), h("span", { class: "muted" }, label));

export const head = (title, ...actions) => h("div", { class: "head" }, h("h1", {}, title), h("div", { class: "row" }, actions));
