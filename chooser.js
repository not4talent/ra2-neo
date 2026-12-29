"use strict";

const data = JSON.parse(document.getElementById("pack-data").textContent);
const workspace = document.getElementById("selection");
const multiplayerView = document.getElementById("multiplayer-view");
const form = document.getElementById("pack-form");
const menu = document.getElementById("presentation");
const receipt = document.getElementById("receipt");
const featurePreview = document.getElementById("feature-preview");
const featuresSection = document.getElementById("features");
const featuresLink = document.getElementById("features-link");
const featureDetails = [...featuresSection.querySelectorAll(".feature-detail")];
const battleReport = document.getElementById("attack-map");
const boxes = [...form.querySelectorAll('input[name="feature"]')];
const stories = [...workspace.querySelectorAll(".pack-story")];
const choices = [...document.querySelectorAll(".preset-nav [data-preset]")];
const themeNames = data.menus;
const editionName = document.getElementById("edition-name");
const editionAccent = document.getElementById("edition-accent");
const editionIntro = document.getElementById("edition-intro");
let activePack;
let featureTrigger;

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function readSelection() {
  const enabled = new Set(boxes.filter(box => box.checked).map(box => box.value));
  return {
    features: data.order.filter(key => enabled.has(key)),
    presentation: menu.value,
  };
}

function updateReceipt() {
  const selection = readSelection();
  featuresSection.hidden = featuresLink.hidden = selection.features.length === 0;
  for (const detail of featureDetails) {
    detail.hidden = !selection.features.includes(detail.id.slice(5));
    if (detail.hidden) detail.querySelector("video")?.pause();
  }
  cancelPending();
  const title = element("h3", "Selected in Setup");
  if (selection.features.length === 0) {
    receipt.replaceChildren(title, element("p", "Choose at least one feature.", "availability"));
    return;
  }
  const features = element("p", selection.features.map(key => data.names[key]).join(" · "), "installed-features");
  const presentation = element("p", themeNames[selection.presentation], "installed-theme");
  const key = selection.features.join(",") + "|" + selection.presentation;
  const file = data.direct[key];
  if (!file) {
    receipt.replaceChildren(title, element("p", "Download unavailable for this selection", "availability"));
    return;
  }
  const action = element("button", file.named ? "Download " + file.title : "Download my pack", "button primary");
  action.type = "button";
  action.style.cursor = "pointer";
  action.style.fontFamily = "inherit";
  action.style.border = "0";
  if (selection.features.length === data.order.length) {
    action.textContent = "Download Full Pack";
    presentation.textContent = "Menu style · " + themeNames[selection.presentation];
  }
  const version = element("p", "Version " + data.version.replace("Ra2 NEO ", ""), "file-meta");
  const requires = element("p", "Requires " + file.requires.join(" · "), "file-meta");
  const checksum = element("details", "", "checksum");
  checksum.append(element("summary", "File checksum"), element("code", file.name + " · SHA-256 " + file.sha256));
  const steps = element("p", "Use Extract All in a new folder. Open Setup.exe to keep or change these choices.", "install-hint");
  const status = element("p", "", "availability");
  status.hidden = true;
  action.addEventListener("click", () => downloadPack(file, action, status));
  receipt.replaceChildren(title, features, presentation, requires, action, status, version, steps, checksum);
}

let pending;
function cancelPending() {
  pending?.abort();
  pending = null;
}

async function digest(bytes) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(hash, byte => byte.toString(16).padStart(2, "0")).join("");
}

async function downloadPack(file, action, status) {
  if (pending) return;
  const controller = new AbortController();
  pending = controller;
  const signal = controller.signal;
  const base = data.offline;
  action.disabled = true;
  status.hidden = false;
  try {
    const bytes = new Uint8Array(base.bytes);
    let offset = 0;
    for (const part of base.parts) {
      status.textContent = "Preparing download · " + Math.floor(100 * offset / base.bytes) + "%";
      const response = await fetch(part.url, {signal, mode: "same-origin", redirect: "error"});
      if (!response.ok) throw new Error("Missing part");
      const chunk = new Uint8Array(await response.arrayBuffer());
      if (chunk.length !== part.bytes) throw new Error("Incomplete part");
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    status.textContent = "Verifying Setup…";
    if (offset !== base.bytes || await digest(bytes) !== base.sha256) throw new Error("Unexpected installer");
    if (signal.aborted) return;
    // Keep every original file byte. The new ZIP tail contains Data/Preset.txt
    // and a central directory prepared by Python's zipfile for this selection.
    const tail = Uint8Array.from(atob(file.tail), c => c.charCodeAt(0));
    const output = new Uint8Array(base.directory + tail.length);
    output.set(bytes.subarray(0, base.directory));
    output.set(tail, base.directory);
    if (await digest(output) !== file.sha256) throw new Error("Unexpected preset");
    if (signal.aborted) return;
    const link = element("a", "Save " + file.name);
    link.href = URL.createObjectURL(new Blob([output], {type: "application/zip"}));
    link.download = file.name;
    status.replaceChildren("If the download didn’t start, ", link, ".");
    link.click();
    setTimeout(() => {
      URL.revokeObjectURL(link.href);
      if (status.contains(link)) status.hidden = true;
    }, 120000);
  } catch {
    if (signal.aborted) return;
    const fallback = element("a", "download the offline installer (older build without the transport landing fix)");
    fallback.href = base.url;
    status.replaceChildren("Couldn’t prepare this ZIP. Retry or ", fallback,
      " and choose your features and menu there. The direct download starts with Full Pack.");
  } finally {
    if (pending === controller) pending = null;
    action.disabled = false;
  }
}

function showPack(key, saved = null) {
  const preset = data.starts[key];
  const multiplayer = key === "multiplayer";
  if (!preset && !multiplayer) return;
  activePack = key;
  if (battleReport) battleReport.hidden = key !== "ai";
  featurePreview.querySelector(".showcase")?.remove();
  featurePreview.hidden = true;
  workspace.hidden = multiplayer;
  multiplayerView.hidden = !multiplayer;
  if (!multiplayer) multiplayerView.querySelectorAll("video").forEach(video => video.pause());
  const appearance = multiplayer ? "neo" : preset.appearance;
  workspace.dataset.appearance = appearance;
  document.body.dataset.theme = appearance;
  const [name, accent, intro] = data.heroes[key] || [document.getElementById(key + "-heading").textContent, "", data.heroes.full[2]];
  editionName.textContent = name;
  editionAccent.textContent = accent;
  editionIntro.textContent = intro;
  if (key === "full") {
    const split = intro.indexOf(". ") + 1;
    editionIntro.replaceChildren(element("strong", intro.slice(0, split)), intro.slice(split));
  }
  for (const story of stories) {
    story.hidden = story.dataset.pack !== key;
    if (story.hidden) story.querySelectorAll("video").forEach(video => video.pause());
  }
  for (const choice of choices) {
    if (choice.dataset.preset === key) choice.setAttribute("aria-current", "true");
    else choice.removeAttribute("aria-current");
  }
  if (multiplayer) {
    cancelPending();
    featuresSection.hidden = featuresLink.hidden = true;
    return;
  }
  const selection = saved || preset;
  for (const box of boxes) box.checked = selection.features.includes(box.value);
  menu.value = selection.presentation;
  updateReceipt();
}

function followFragment({ initial = false } = {}) {
  const fragment = location.hash.slice(1);
  if (fragment === "attack-map" && battleReport) {
    if (activePack !== "ai") showPack("ai");
    battleReport.scrollIntoView();
    if (!initial) battleReport.focus({ preventScroll: true });
    return;
  }
  const aliases = { "full-catalunya": "full", caganer: "catalunya-edition", catalunya: "catalunya-edition", "catalunya-only": "catalunya" };
  const pack = Object.hasOwn(aliases, fragment) ? aliases[fragment] : fragment;
  if (pack === "multiplayer" || Object.hasOwn(data.starts, pack)) {
    showPack(pack, fragment === "full-catalunya" ? { ...data.starts.full, presentation: "catalan" } : null);
    window.scrollTo(0, 0);
    if (!initial) document.getElementById("downloads").focus({ preventScroll: true });
    return;
  }
  if (!activePack) showPack("full");
  if (fragment.startsWith("info-")) {
    const details = document.getElementById(fragment);
    if (details instanceof HTMLDetailsElement && !details.hidden) {
      details.open = true;
      details.scrollIntoView();
      if (!initial) details.querySelector("summary").focus({ preventScroll: true });
    }
  }
}

function saveSelection() {
  if (activePack && activePack !== "multiplayer") {
    history.replaceState({ pack: activePack, selection: readSelection() }, "");
  }
}
form.addEventListener("change", () => {
  updateReceipt();
  saveSelection();
});
form.addEventListener("submit", event => event.preventDefault());
function bindLanguage(controls) {
  const player = controls.closest(".showcase")?.querySelector("video") || document.getElementById(controls.dataset.player);
  const buttons = [...controls.querySelectorAll("button")];
  let resumeAt = 0;
  player.addEventListener("loadedmetadata", () => {
    if (resumeAt > 0) player.currentTime = Math.min(resumeAt, player.duration);
    resumeAt = 0;
  });
  controls.addEventListener("click", event => {
    const button = event.target.closest("button[data-trailer-source]");
    if (!button || button.getAttribute("aria-pressed") === "true") return;
    for (const option of buttons) option.setAttribute("aria-pressed", String(option === button));
    if (controls.dataset.player && player.readyState > 0) resumeAt = player.currentTime;
    player.pause();
    player.src = button.dataset.trailerSource;
    player.load();
  });
 }
document.querySelectorAll(".trailer-language").forEach(bindLanguage);
document.querySelectorAll('.neo-captions').forEach(bindNeoCaptions);
function presentationFor(key) {
  const story = stories.find(item => item.dataset.pack === key);
  return story?.querySelector(".showcase") || story?.querySelector(".capture-neo");
}
function copyPresentation(source) {
  const clip = source.cloneNode(true);
  clip.className = "capture showcase";
  clip.removeAttribute("tabindex");
  clip.removeAttribute("id");
  clip.querySelectorAll("[id]").forEach(item => item.removeAttribute("id"));
  const player = clip.querySelector("video");
  if (player.hasAttribute("aria-labelledby")) {
    player.removeAttribute("aria-labelledby");
    player.setAttribute("aria-label", clip.querySelector("figcaption strong").textContent);
  }
  const buttons = clip.querySelectorAll("[data-trailer-source]");
  if (buttons.length) {
    player.src = buttons[0].dataset.trailerSource;
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === 0)));
    clip.querySelectorAll(".trailer-language").forEach(bindLanguage);
  }
  clip.querySelectorAll('.neo-captions').forEach(bindNeoCaptions);
  return clip;
}
for (const detail of featureDetails) {
  const source = presentationFor(detail.id.slice(5));
  if (!source) continue;
  const copy = detail.querySelector(".feature-copy");
  const row = element("div", "", "feature-presentation");
  copy.before(row);
  row.append(copy, copyPresentation(source));
  detail.addEventListener("toggle", () => {
    if (!detail.open) row.querySelector("video").pause();
  });
}
function insertShowcase(key, intro) {
  featurePreview.querySelector(".showcase")?.remove();
  const source = presentationFor(key);
  if (source?.closest(".pack-story").hidden) intro.after(copyPresentation(source));
}
document.addEventListener("play", event => {
  if (event.target instanceof HTMLVideoElement) {
    document.querySelectorAll("video").forEach(video => {
      if (video !== event.target && !video.paused) video.pause();
    });
  }
}, true);
document.addEventListener("click", event => {
  const link = event.target.closest("a[data-preset], a[data-feature-info]");
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (link.dataset.featureInfo) {
    const key = link.dataset.featureInfo;
    featureTrigger = link;
    featurePreview.querySelector("h3").textContent = data.names[key];
    const intro = featurePreview.querySelector("p");
    intro.textContent = data.summaries[key];
    insertShowcase(key, intro);
    const icon = document.querySelector("#info-" + key + " > summary img");
    if (icon) intro.prepend(icon.cloneNode(true));
    const more = featurePreview.querySelector(".feature-preview-more");
    const copy = document.getElementById(`info-${key}`).querySelector(".feature-copy").cloneNode(true);
    copy.querySelector(".feature-actions").remove();
    more.querySelector("div").replaceChildren(copy);
    more.open = false;
    featurePreview.hidden = false;
    featurePreview.focus();
    return;
  }
  saveSelection();
  history.pushState(null, "", link.hash);
  showPack(link.dataset.preset);
  if (!link.classList.contains("preset")) {
    workspace.scrollIntoView();
    document.getElementById(activePack + "-heading").focus({ preventScroll: true });
  }
});
featurePreview.querySelector("button").addEventListener("click", () => {
  featurePreview.querySelector(".showcase")?.remove();
  featurePreview.hidden = true;
  featureTrigger?.focus();
});
window.addEventListener("popstate", event => {
  const saved = event.state;
  if (saved?.pack && saved.selection) showPack(saved.pack, saved.selection);
  else followFragment();
});
followFragment({ initial: true });

// Let native fullscreen captions and the inline selector control the same tracks.
function bindNeoCaptions(group) {
  const video = group.closest('figure').querySelector('video');
  const tracks = video.textTracks;
  function refresh() {
    const active = Array.from(tracks).find(t => t.mode === 'showing');
    for (const button of group.querySelectorAll('[data-cc]')) {
      button.setAttribute('aria-pressed', String(button.dataset.cc === (active?.language || 'off')));
    }
  }
  group.addEventListener('click', event => {
    const choice = event.target.closest('[data-cc]');
    if (!choice) return;
    for (const track of tracks) track.mode = track.language === choice.dataset.cc ? 'showing' : 'disabled';
    refresh();
  });
  tracks.addEventListener('change', refresh);
  refresh();
}

// Count download attempts separately from ZIP preparation.
document.addEventListener("click", event => {
  if (!event.isTrusted || location.hostname !== "not4talent.github.io") return;
  const control = event.target.closest("#receipt button.primary, a[href$='-Base-Setup.zip']");
  if (!control || control.disabled) return;
  void fetch("https://abacus.jasoncameron.dev/hit/not4talent.github.io/ra2-neo-downloads", {
    mode: "no-cors", credentials: "omit", referrerPolicy: "no-referrer",
    cache: "no-store", keepalive: true
  }).catch(() => {});
}, true);
