"use strict";

{
  const battle = JSON.parse(document.getElementById("battle-data").textContent);
  const canvas = document.getElementById("battle-routes");
  const ctx = canvas.getContext("2d");
  const list = document.getElementById("battle-orders");
  const slider = document.getElementById("battle-cutoff");
  const clock = document.getElementById("battle-clock");
  const filters = document.getElementById("battle-opponents");
  const count = document.getElementById("battle-count");
  const selection = document.getElementById("battle-selection");
  const examples = [...document.querySelectorAll("[data-battle-example]")];
  const enabled = new Set([filters.dataset.defaultHouse]);
  const houseInputs = new Map();
  const orderButtons = new Map();
  let selected = null;

  const time = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const shown = event => enabled.has(String(event.house)) && event.time <= Number(slider.value);
  const displayName = house => battle.houses[house].label.replace(/^./, c => c.toUpperCase());

  function node(tag, name, className) {
    const element = document.createElement(tag);
    if (name) element.textContent = name;
    if (className) element.className = className;
    return element;
  }

  slider.max = battle.end;
  slider.value = battle.end;
  for (const [house, opponent] of Object.entries(battle.houses)) {
    const label = node("label", "", "battle-filter");
    label.style.setProperty("--house", opponent.colour);
    const input = node("input");
    input.type = "checkbox";
    input.checked = enabled.has(house);
    houseInputs.set(house, input);
    input.addEventListener("change", () => {
      if (input.checked) enabled.add(house);
      else enabled.delete(house);
      render();
    });
    label.append(input, node("span", displayName(house)));
    filters.append(label);
  }

  for (const order of [...battle.orders].reverse()) {
    const item = node("li");
    const button = node("button", "", "battle-order");
    button.type = "button";
    button.style.setProperty("--house", battle.houses[order.house].colour);
    const trace = node("span", "", "order-trace");
    button.append(
      node("span", time(order.time), "order-time"),
      node("span", displayName(order.house), "order-house"),
      trace,
      node("strong", order.title, "order-title"),
      node("span", order.mix.join(" · "), "order-mix")
    );
    button.addEventListener("click", () => {
      selected = selected === order ? null : order;
      render();
    });
    item.append(button);
    list.append(item);
    orderButtons.set(order.id, { item, button, trace });
  }

  for (const example of examples) {
    const order = battle.orders.find(order => order.id === Number(example.dataset.battleExample));
    if (!order) {
      example.hidden = true;
      continue;
    }
    const house = String(order.house);
    example.style.setProperty("--house", battle.houses[house].colour);
    example.addEventListener("click", () => {
      if (selected === order) {
        selected = null;
        render();
        return;
      }
      houseInputs.get(house).checked = true;
      enabled.add(house);
      slider.value = battle.end;
      selected = order;
      render();
      const { item } = orderButtons.get(order.id);
      const row = item.getBoundingClientRect();
      const viewport = list.getBoundingClientRect();
      list.scrollTop += row.top + row.height / 2 - (viewport.top + viewport.height / 2);
    });
  }

  function drawRoute(route, active, highlight) {
    const start = route.points[0];
    const end = route.points.at(-1);
    const prior = route.points.at(-2);
    if (!start || !prior) return;

    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = battle.houses[route.house].colour;
    ctx.globalAlpha = active ? 1 : highlight ? 0.045 : 0.38;
    ctx.lineWidth = active ? 7 : 2;
    ctx.lineJoin = "round";
    if (route.kind === "boat") ctx.setLineDash([12, 8]);
    if (route.kind === "chrono") ctx.setLineDash([3, 10]);
    ctx.beginPath();
    ctx.moveTo(...start);
    for (const point of route.points.slice(1)) ctx.lineTo(...point);
    ctx.stroke();

    if (end[0] !== prior[0] || end[1] !== prior[1]) {
      const angle = Math.atan2(end[1] - prior[1], end[0] - prior[0]);
      const size = active ? 21 : 12;
      ctx.beginPath();
      ctx.moveTo(...end);
      for (const side of [-0.5, 0.5]) {
        ctx.lineTo(end[0] - size * Math.cos(angle + side), end[1] - size * Math.sin(angle + side));
      }
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPoint(event, active, highlight) {
    const [x, y] = event.point;
    const size = active ? 10 : 6;
    ctx.save();
    ctx.globalAlpha = active ? 1 : highlight ? 0.06 : 0.62;
    ctx.fillStyle = ctx.strokeStyle = battle.houses[event.house].colour;
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (event.kind === "landed") {
      ctx.arc(x, y, size, 0, 2 * Math.PI);
      ctx.fill();
    } else if (event.kind === "beach") {
      ctx.strokeRect(x - size, y - size, size * 2, size * 2);
    } else {
      ctx.moveTo(x, y - size);
      ctx.lineTo(x + size, y + size);
      ctx.lineTo(x - size, y + size);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const visibleRoutes = battle.routes.filter(shown);
    const visiblePoints = battle.points.filter(shown);
    const linked = event => selected && event.order === selected.id;
    const highlight = visibleRoutes.some(linked) || visiblePoints.some(linked);
    for (const route of visibleRoutes.filter(route => !linked(route))) drawRoute(route, false, highlight);
    for (const route of visibleRoutes.filter(linked)) drawRoute(route, true, highlight);
    for (const event of visiblePoints) drawPoint(event, linked(event), highlight);

    const [x, y] = battle.base;
    ctx.save();
    ctx.fillStyle = "#fffcf0";
    ctx.strokeStyle = "#141823";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(x, y - 10);
    ctx.lineTo(x + 10, y);
    ctx.lineTo(x, y + 10);
    ctx.lineTo(x - 10, y);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.font = "600 28px Segoe UI, sans-serif";
    ctx.lineWidth = 6;
    ctx.strokeText("Player base", x + 17, y - 13);
    ctx.fillText("Player base", x + 17, y - 13);
    ctx.restore();
  }

  function render() {
    if (selected && !shown(selected)) selected = null;
    const cutoff = time(Number(slider.value));
    clock.value = cutoff;
    slider.setAttribute("aria-valuetext", cutoff);
    let visible = 0;
    const linkedOrders = new Set([...battle.routes, ...battle.points].filter(shown).map(event => event.order));
    for (const order of battle.orders) {
      const { item, button, trace } = orderButtons.get(order.id);
      item.hidden = !shown(order);
      if (!item.hidden) visible++;
      button.setAttribute("aria-pressed", String(selected === order));
      trace.textContent = linkedOrders.has(order.id) ? "Map trace" : "Order only";
    }
    for (const example of examples) {
      example.setAttribute("aria-pressed", String(selected?.id === Number(example.dataset.battleExample)));
    }
    count.textContent = `${visible} of ${battle.orders.length}`;
    list.closest(".battle-log").classList.toggle("battle-empty", visible === 0);
    selection.replaceChildren();
    if (selected) {
      const departure = selected.launch === null || selected.launch > Number(slider.value)
        ? "No departure recorded by this time" : `Departed ${time(selected.launch)}`;
      const linked = linkedOrders.has(selected.id);
      selection.append(
        node("strong", `${time(selected.time)} · ${displayName(selected.house)} · ${selected.title}`),
        node("span", [selected.category, selected.approach, departure].filter(Boolean).join(" · ")),
        node("span", selected.mix.join(" · "))
      );
      if (!linked) selection.append(node("span", "No map trace linked to this order by the selected time."));
    } else {
      selection.textContent = visible ? "Select an order to highlight its recorded map traces." : "No orders match the selected opponents and time.";
    }
    draw();
  }

  slider.addEventListener("input", render);
  render();
}
