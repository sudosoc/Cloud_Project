"use strict";
// All values reach the page through textContent, never as HTML.
const root = document.getElementById("app");
const PAGES = ["Overview", "Containers", "Logs", "Images", "Volumes & networks", "Events"];
let page = "Overview", selected = null, timer = null, run = 0;

function h(tag, props, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (k === "class") node.className = v;
    else if (k in node) node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false).map((x) => (x instanceof Node ? x : String(x))));
  return node;
}

async function api(path, data) {
  const res = await fetch("/api/" + path, data === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && path !== "login") login();
    throw new Error(body.error || "Request failed");
  }
  return body;
}

let toastTimer;
function toast(text, bad) {
  const box = document.getElementById("toast");
  box.textContent = text;
  box.className = bad ? "err" : "";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (box.textContent = ""), 5000);
}

function login() {
  clearTimeout(timer);
  run++;
  const password = h("input", { type: "password", required: true, placeholder: "Manager password", autocomplete: "current-password" });
  root.replaceChildren(h("div", { class: "login" }, h("form", { class: "card", onsubmit: async (e) => {
    e.preventDefault();
    try { await api("login", { password: password.value }); show("Overview"); } catch (error) { toast(error.message, true); }
  } }, h("div", { class: "brand" }, h("i", {}, "D"), "Docker Manager"), h("p", { class: "muted" }, "Exam Portal containers"), password, h("button", { class: "primary" }, "Sign in"))));
}

const tone = (c) => (c.state !== "running" ? "bad" : c.health === "unhealthy" ? "bad" : c.health === "starting" ? "warn" : "ok");
const status = (c) => h("span", { class: "badge " + tone(c) }, h("span", { class: "dot" }), " ", c.state + (c.health ? " · " + c.health : ""));
const since = (value) => {
  const s = Math.max(0, (Date.now() - new Date(value)) / 1000);
  return s < 90 ? Math.round(s) + " s" : s < 5400 ? Math.round(s / 60) + " min" : s < 172800 ? Math.round(s / 3600) + " h" : Math.round(s / 86400) + " days";
};
const table = (heads, rows) => h("div", { class: "scroll" }, h("table", {}, h("thead", {}, h("tr", {}, heads.map((x) => h("th", {}, x)))), h("tbody", {}, rows.map((r) => h("tr", {}, r.map((c) => h("td", {}, c)))))));
const stat = (label, value, cls) => h("div", { class: "card" }, h("div", { class: "big " + (cls || "") }, value), h("div", { class: "muted" }, label));

async function act(c, action) {
  const risky = { stop: "Stop", pause: "Pause", crash: "Crash the main process of", restart: "Restart" };
  if (risky[action] && !confirm(`${risky[action]} ${c.name}?`)) return;
  try { await api(`containers/${c.id}/${action}`, {}); toast(`${action}: ${c.name}`); } catch (error) { toast(error.message, true); }
  refresh();
}

function containerCard(c, usage) {
  const u = usage.find((x) => c.id.startsWith(x.ID) || x.ID.startsWith(c.id));
  const meter = (label, text) => h("div", {}, h("div", { class: "row" }, h("span", { class: "muted" }, label), h("b", {}, text)), h("div", { class: "meter" }, h("i", { style: `width:${Math.min(100, parseFloat(text) || 0)}%` })));
  const button = (label, action, enabled, cls) => h("button", { class: cls || "", disabled: !enabled, onclick: () => act(c, action) }, label);
  const running = c.state === "running", paused = c.state === "paused";
  return h("article", { class: "card" },
    h("div", { class: "head" }, h("h2", {}, c.name), status(c)),
    h("div", { class: "row" }, h("span", { class: "badge" }, c.service || "other"), h("span", { class: "muted" }, c.image)),
    h("div", { class: "muted" }, running ? `Up ${since(c.started)} · restarts ${c.restarts}` : `restarts ${c.restarts}`),
    h("div", { class: "muted" }, "Ports: " + (c.ports.join(", ") || "not published")),
    h("div", { class: "muted" }, "Networks: " + c.networks.join(", ")),
    u && [meter("CPU", u.CPUPerc), meter("Memory", u.MemPerc), h("div", { class: "muted" }, u.MemUsage)],
    h("div", { class: "row" },
      h("button", { onclick: () => { selected = c.id; show("Logs"); } }, "Logs"),
      h("button", { onclick: () => details(c) }, "Details"),
      c.managed && [
        button("Start", "start", !running && !paused), button("Stop", "stop", running, "danger"), button("Restart", "restart", running),
        button(paused ? "Resume" : "Pause", paused ? "unpause" : "pause", running || paused), button("Crash test", "crash", running, "danger")]));
}

async function details(c) {
  try {
    const d = await api("containers/" + c.id);
    clearTimeout(timer);
    run++;
    root.querySelector("main").replaceChildren(
      h("div", { class: "head" }, h("h1", {}, d.name), h("button", { onclick: () => show(page) }, "Back")),
      h("div", { class: "card" }, table(["Property", "Value"], [["Image", d.image], ["Created", new Date(d.created).toLocaleString()], ["Command", d.command], ["Runs as user", d.user], ["Restart policy", d.restart_policy], ["Mounts", d.mounts.join("\n") || "none"], ["Last health checks (0 = passed)", d.health_log.join(" ") || "none"]])),
      h("div", { class: "card" }, h("h2", {}, "Environment (secrets hidden)"), table(["Name", "Value"], d.environment)));
  } catch (error) { toast(error.message, true); }
}

const views = {
  async Overview() {
    const [data, usage] = await Promise.all([api("overview"), api("stats")]);
    const mine = data.containers.filter((c) => c.managed);
    const up = mine.filter((c) => c.state === "running");
    const backends = mine.filter((c) => c.service === "backend").length;
    const scale = h("select", { "aria-label": "Backend copies" }, [1, 2, 3, 4, 5, 6].map((n) => h("option", { value: String(n) }, n)));
    scale.value = String(backends || 1);
    const apply = h("button", { class: "primary", onclick: async () => {
      apply.disabled = true;
      try { await api("scale", { replicas: Number(scale.value) }); toast("Backend copies: " + scale.value); } catch (error) { toast(error.message, true); }
      refresh();
    } }, "Apply");
    return {
      title: "Overview",
      body: [
        h("div", { class: "cards" }, stat("Portal containers running", `${up.length} / ${mine.length}`, up.length === mine.length ? "ok" : "bad"),
          stat("Backend copies", backends), stat("All containers", data.containers.length), stat("Images", data.host.images),
          stat("CPUs", data.host.cpus), stat("Host memory", (data.host.memory / 1073741824).toFixed(1) + " GB")),
        h("div", { class: "card" }, h("h2", {}, "Scale the backend"), h("div", { class: "row" }, scale, apply, h("span", { class: "muted" }, "Same as: docker compose up -d --scale backend=N"))),
        h("div", { class: "grid" }, mine.map((c) => containerCard(c, usage))),
        h("div", { class: "card" }, h("h2", {}, `${data.host.name} · ${data.host.os} · Docker ${data.host.docker}`),
          table(["Type", "Total", "Active", "Size", "Reclaimable"], data.disk.map((d) => [d.Type, d.TotalCount, d.Active, d.Size, d.Reclaimable]))),
      ],
      every: 5000,
    };
  },
  async Containers() {
    const [data, usage] = await Promise.all([api("overview"), api("stats")]);
    return { title: "All containers", body: [h("p", { class: "muted" }, "Controls appear only on exam portal containers."), h("div", { class: "grid" }, data.containers.map((c) => containerCard(c, usage)))], every: 5000 };
  },
  async Logs() {
    const data = await api("overview");
    if (!data.containers.some((c) => c.id === selected)) selected = data.containers[0]?.id;
    const pick = h("select", { "aria-label": "Container" }, data.containers.map((c) => h("option", { value: c.id }, c.name)));
    pick.value = selected;
    const find = h("input", { type: "search", placeholder: "Filter lines…" });
    const follow = h("input", { type: "checkbox", checked: true });
    const output = h("pre", {});
    let text = "";
    const paint = () => { output.textContent = text.split("\n").filter((l) => l.toLowerCase().includes(find.value.toLowerCase())).join("\n") || "No lines."; };
    const mine = run;
    const load = async () => {
      if (!selected) return;
      try { text = (await api(`containers/${selected}/logs?lines=300`)).logs; paint(); if (follow.checked) output.scrollTop = output.scrollHeight; } catch (error) { toast(error.message, true); }
    };
    const loop = async () => { if (mine !== run) return; if (follow.checked) await load(); if (mine === run) timer = setTimeout(loop, 3000); };
    pick.addEventListener("change", () => { selected = pick.value; load(); });
    find.addEventListener("input", paint);
    return { title: "Logs", body: [h("div", { class: "row" }, pick, find, h("label", { class: "row" }, follow, "Follow"), h("button", { onclick: load }, "Refresh")), output], ready: async () => { await load(); loop(); } };
  },
  async Images() {
    const data = await api("resources");
    return { title: "Images", body: [h("div", { class: "card" }, table(["Repository", "Tag", "ID", "Size", "Created"], data.images.map((i) => [i.Repository, i.Tag, i.ID, i.Size, i.CreatedSince])))] };
  },
  async "Volumes & networks"() {
    const data = await api("resources");
    return { title: "Volumes & networks", body: [
      h("div", { class: "card" }, h("h2", {}, "Networks"), table(["Name", "Driver", "Subnet", "Containers"], data.networks.map((n) => [n.name, n.driver, n.subnet || "—", h("div", {}, n.containers.map((c) => h("div", {}, c)))]))),
      h("div", { class: "card" }, h("h2", {}, "Volumes"), table(["Name", "Driver"], data.volumes.map((v) => [v.Name, v.Driver])))] };
  },
  async Events() {
    const list = await api("events");
    return { title: "Events of the last hour", body: [h("div", { class: "card" }, list.length ? table(["Time", "Event", "Container"], list.map((e) => [new Date(e.time * 1000).toLocaleTimeString(), e.Action, e.Actor?.Attributes?.name || ""])) : h("p", { class: "muted" }, "Nothing happened."))], every: 4000 };
  },
};

async function refresh() {
  const mine = ++run;
  clearTimeout(timer);
  let view;
  try { view = await views[page](); } catch (error) {
    if (mine !== run) return;
    toast(error.message, true);
    timer = setTimeout(refresh, 5000);
    return;
  }
  const main = root.querySelector("main");
  if (mine !== run || !main) return;
  const y = scrollY;
  main.replaceChildren(h("div", { class: "head" }, h("h1", {}, view.title), h("button", { onclick: refresh }, "Refresh")), ...view.body);
  scrollTo(0, y);
  if (view.ready) view.ready();
  // A list that is being used (an open menu) is not redrawn under the pointer.
  if (view.every) {
    const again = () => { if (mine !== run) return; if (document.activeElement?.tagName === "SELECT" || document.hidden) timer = setTimeout(again, 2000); else refresh(); };
    timer = setTimeout(again, view.every);
  }
}

function show(next) {
  page = next;
  root.replaceChildren(h("div", { class: "shell" },
    h("aside", {}, h("div", { class: "brand" }, h("i", {}, "D"), "Docker Manager"),
      PAGES.map((p) => h("button", { class: p === page ? "on" : "", onclick: () => show(p) }, p)),
      h("button", { class: "end", onclick: async () => { await api("logout", {}).catch(() => {}); login(); } }, "Sign out")),
    h("main", {}, h("p", { class: "muted" }, "Loading…"))));
  refresh();
}

api("overview").then(() => show("Overview")).catch(login);
