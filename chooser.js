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
const sessions = new Map();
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
  for (const detail of featureDetails) detail.hidden = !selection.features.includes(detail.id.slice(5));
  sessions.set(activePack, selection);
  const title = element("h3", "What you’ll install");
  if (selection.features.length === 0) {
    receipt.replaceChildren(title, element("p", "Choose at least one feature.", "availability"));
    return;
  }
  const features = element("p", selection.features.map(key => data.names[key]).join(" · "), "installed-features");
  const presentation = element("p", themeNames[selection.presentation], "installed-theme");
  const key = selection.features.join(",") + "|" + selection.presentation;
  const file = data.direct[key];
  if (!file) {
    if (key === data.withdrawn) {
      const note = element("p", "The original-menu Full Pack was withdrawn after a Microsoft Defender alert. All six features are available with the Catalunya menu.", "availability");
      const switchMenu = element("button", "Use Catalunya menu", "button primary");
      switchMenu.type = "button";
      switchMenu.addEventListener("click", () => {
        menu.value = "catalan";
        updateReceipt();
        receipt.querySelector("a")?.focus();
      });
      receipt.replaceChildren(title, features, presentation, note, switchMenu);
      return;
    }
    const status = data.pages_preview ? "Public downloads are pending." : "Download unavailable for this selection";
    receipt.replaceChildren(title, features, presentation, element("p", status, "availability"));
    return;
  }

  const action = element("a", file.named ? "Download " + file.title : "Download my pack", "button primary");
  action.href = file.url;
  if (data.private_test) action.download = "";
  if (selection.features.length === data.order.length) {
    action.textContent = "Download Full Pack";
    presentation.textContent = "Menu style · " + themeNames[selection.presentation];
  }
  const version = element("p", data.version + " · " + file.size, "file-meta");
  const requires = element("p", "Requires " + file.requires.join(" · "), "file-meta");
  const tested = element("details", "", "checksum");
  tested.append(element("summary", "What we tested"), element("p", file.tested.join(" · "), "file-meta"));
  const checksum = element("details", "", "checksum");
  checksum.append(element("summary", "File checksum"), element("code", "SHA-256 " + file.sha256));
  const steps = element("p", "Extract All, then open Setup.exe. Your features and menu are already selected.", "install-hint");
  receipt.replaceChildren(title, features, presentation, requires, action, version, steps, tested, checksum);
}

function showPack(key) {
  const preset = data.starts[key];
  const multiplayer = key === "multiplayer";
  if (!preset && !multiplayer) return;
  activePack = key;
  if (battleReport) battleReport.hidden = key !== "ai";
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
    featuresSection.hidden = featuresLink.hidden = true;
    return;
  }
  const selection = sessions.get(key) || preset;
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
  const aliases = { caganer: "catalunya-edition", catalunya: "catalunya-edition", "catalunya-only": "catalunya" };
  const pack = Object.hasOwn(aliases, fragment) ? aliases[fragment] : fragment;
  if (pack === "multiplayer" || Object.hasOwn(data.starts, pack)) {
    showPack(pack);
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

form.addEventListener("change", updateReceipt);
form.addEventListener("submit", event => event.preventDefault());
document.querySelectorAll(".trailer-language").forEach(controls => {
  const player = document.getElementById(controls.dataset.player);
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
    if (player.readyState > 0) resumeAt = player.currentTime;
    player.pause();
    player.src = button.dataset.trailerSource;
    player.load();
  });
});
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
  if (link.hasAttribute("data-reset")) sessions.delete(link.dataset.preset);
  history.pushState(null, "", link.hash);
  showPack(link.dataset.preset);
  if (!link.classList.contains("preset")) {
    workspace.scrollIntoView();
    document.getElementById(activePack + "-heading").focus({ preventScroll: true });
  }
});
featurePreview.querySelector("button").addEventListener("click", () => {
  featurePreview.hidden = true;
  featureTrigger?.focus();
});
window.addEventListener("hashchange", () => followFragment());
followFragment({ initial: true });
