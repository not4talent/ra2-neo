"use strict";

{
  const neo = JSON.parse(document.getElementById("battle-data").textContent);
  const canvas = document.getElementById("battle-routes");
  const flights = JSON.parse(document.getElementById("vanilla-flights").textContent);
  const vanilla = {
    houses: neo.houses, base: neo.base, end: 3600, points: [],
    orders: flights.map(([time, contact], id) => ({
      id, time, contact, house: 3, launch: time, title: "Kirov raid " + (id + 1),
      category: "Vanilla Brutal", mix: ["3 × Kirov"]
    })),
    routes: flights.flatMap(([time, , tracks], order) => tracks.map(track => ({
      time, order, kind: "flight", house: 3,
      points: track.map(([, x, y]) => [x, y]), times: track.map(([t]) => t)
    })))
  };
  let battle = neo;
  const switches = [...document.querySelectorAll("[data-match]")];
  const lengthButton = document.getElementById("match-length");
  const comparisonEnd = vanilla.end;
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
  const fleets = new Set(battle.orders.filter(o => o.category === "Fleet").map(o => o.id));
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

  slider.max = comparisonEnd;
  slider.value = comparisonEnd;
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

  function buildOrders() {
    list.replaceChildren();
    orderButtons.clear();
    list.scrollTop = 0;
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
        node("strong", order.category === "Major offensive" ? "Major offensive · Kirov wing" : order.title, "order-title"),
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
      if (Math.max(order.time, order.strike || 0, order.launch || 0) > Number(slider.max)) slider.max = neo.end;
      slider.value = slider.max;
      selected = order;
      render();
      const { item } = orderButtons.get(order.id);
      const row = item.getBoundingClientRect();
      const viewport = list.getBoundingClientRect();
      list.scrollTop += row.top + row.height / 2 - (viewport.top + viewport.height / 2);
    });
  }

  function painter(canvas) {
    const ctx = canvas.getContext("2d");
    function marker(point, colour, radius) {
      ctx.beginPath();
      ctx.arc(...point, radius, 0, Math.PI * 2);
      ctx.fillStyle = colour;
      ctx.fill();
      ctx.strokeStyle = "#101520";
      ctx.lineWidth = 5;
      ctx.stroke();
    }

    function drawRoute(route, active) {
      const start = route.points[0];
      const end = route.points.at(-1);
      if (!start) return;
      const prior = route.points.findLast(p => p[0] !== end[0] || p[1] !== end[1]);

      ctx.save();
      ctx.strokeStyle = ctx.fillStyle = neo.houses[route.house].colour;
      const ship = route.kind === "ship";
      ctx.globalAlpha = active ? 1 : ship ? 0.78 : 0.38;
      if (route.kind === "plane") {
        for (const point of route.points) marker(point, neo.houses[route.house].colour, active ? 14 : 6);
        ctx.restore();
        return;
      }
      if (!prior || route.kind === "plan") {
        marker(start, ctx.fillStyle, active ? 16 : 6);
        if (prior) marker(end, "#fff", active ? 14 : 6);
        ctx.restore();
        return;
      }
      ctx.lineWidth = ship ? (active ? 9 : 5) : (active ? 7 : 2);
      if (route.kind === "flight") ctx.lineWidth = active ? 7 : 3;
      ctx.lineCap = ship ? "round" : "butt";
      ctx.lineJoin = "round";
      if (route.kind === "boat") ctx.setLineDash([12, 8]);
      if (route.kind === "route" && fleets.has(route.order)) ctx.setLineDash([22, 16]);
      if (route.kind === "chrono") ctx.setLineDash([3, 10]);
      if (route.kind === "kirov") ctx.setLineDash([24, 10]);
      ctx.beginPath();
      ctx.moveTo(...start);
      for (const point of route.points.slice(1)) ctx.lineTo(...point);
      if (active && ship) {
        ctx.save();
        ctx.strokeStyle = "#141823";
        const outline = 4;
        ctx.lineWidth += 2 * outline;
        ctx.stroke();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth -= outline;
        ctx.stroke();
        ctx.restore();
      }
      ctx.stroke();

      if (end[0] !== prior[0] || end[1] !== prior[1]) {
        const angle = Math.atan2(end[1] - prior[1], end[0] - prior[0]);
        const size = active ? (ship ? 37 : 21) : 12;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(...end);
        for (const side of [-0.5, 0.5]) {
          ctx.lineTo(end[0] - size * Math.cos(angle + side), end[1] - size * Math.sin(angle + side));
        }
        ctx.closePath();
        if (active && ship) {
          ctx.strokeStyle = "#141823";
          ctx.lineWidth = 7;
          ctx.stroke();
        }
        ctx.fill();
      }
      if (active && ship) marker(start, "#fff", 14);
      ctx.restore();
    }

    function drawPoint(event, active) {
      const [x, y] = event.point;
      const size = active ? 10 : 6;
      ctx.save();
      ctx.globalAlpha = active ? 1 : 0.62;
      ctx.fillStyle = ctx.strokeStyle = neo.houses[event.house].colour;
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (event.kind === "arrival") {
        marker(event.point, "#fff", active ? 12 : 6);
      } else if (event.kind === "landed") {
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

    return function draw(visibleRoutes, visiblePoints, selected = null) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const linked = event => selected && event.order === selected.id;
      for (const route of visibleRoutes) if (!selected || linked(route)) drawRoute(route, !!selected);
      for (const event of visiblePoints) if (!selected || linked(event)) drawPoint(event, !!selected);

      const [x, y] = neo.base;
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
      // Keep the label readable when the map shrinks to phone width.
      const size = canvas.clientWidth ? Math.max(28, 12 * canvas.width / canvas.clientWidth) : 28;
      ctx.font = `600 ${size}px Segoe UI, sans-serif`;
      ctx.lineWidth = size * 0.21;
      const labelX = x + Math.max(17, size * 0.43);
      ctx.strokeText("Player base", labelX, y - 13);
      ctx.fillText("Player base", labelX, y - 13);
      const flight = visibleRoutes.find(route => linked(route) && route.kind === "kirov");
      if (flight) {
        const [sx, sy] = flight.points[0];
        const [ex, ey] = flight.points.at(-1);
        ctx.font = "700 36px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.lineWidth = 9;
        for (const [label, px, py] of [[`${selected.members} departed`, sx, sy + 55],
                                      [`${selected.striking} at strike`, ex + (ex > sx ? 162 : -162), ey - 42]]) {
          const margin = ctx.measureText(label).width / 2 + 8;
          const tx = Math.max(margin, Math.min(canvas.width - margin, px));
          const ty = Math.max(40, Math.min(canvas.height - 14, py));
          ctx.strokeText(label, tx, ty);
          ctx.fillText(label, tx, ty);
        }
      }
      ctx.restore();
    };
  }
  const draw = painter(canvas);

  function traces(match, include, cutoff) {
    const routes = match.routes.filter(include).map(r => r.times
      ? {...r, points: r.points.filter((_, i) => r.times[i] <= cutoff)} : r);
    const sampled = new Map(routes.filter(r => r.times || r.kind === "kirov").map(r => [r.order, r]));
    const visibleRoutes = routes.filter(r => !["route","plan"].includes(r.kind) || !sampled.has(r.order));
    return { visibleRoutes, visiblePoints: match.points.filter(include), sampled };
  }

  for (const [key, match] of Object.entries({neo, vanilla})) {
    const preview = document.getElementById("duel-" + key);
    const paint = painter(preview);
    const red = e => e.house === 3 && e.time <= comparisonEnd;
    const {visibleRoutes, visiblePoints} = traces(match, red, comparisonEnd);
    const refresh = () => paint(visibleRoutes, visiblePoints);
    refresh();
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(refresh).observe(preview);
  }

  function changeMatch(next) {
    const cutoff = Math.min(Number(slider.value), comparisonEnd);
    battle = next;
    selected = null;
    enabled.clear();
    enabled.add("3");
    for (const [house, input] of houseInputs) input.checked = house === "3";
    slider.max = comparisonEnd;
    slider.value = cutoff;
    const classic = battle === vanilla;
    for (const button of switches) {
      button.setAttribute("aria-pressed", String(button.dataset.match === (classic ? "vanilla" : "neo")));
    }
    document.getElementById("neo-tools").hidden = classic;
    document.getElementById("vanilla-tools").hidden = !classic;
    document.getElementById("vanilla-only").setAttribute("aria-hidden", String(!classic));
    document.getElementById("match-summary").setAttribute("aria-hidden", String(classic));
    document.querySelector(".battle-figure").setAttribute("aria-labelledby", classic ? "flight-key" : "battle-caption");
    document.getElementById("battle-caption").hidden = classic;
    document.getElementById("flight-key").hidden = !classic;
    document.querySelector(".battle-log-heading h3").textContent = classic ? "Kirov raids" : "Attack orders";
    buildOrders();
    render();
  }
  const raidButtons = [...document.querySelectorAll("[data-raid]")];
  for (const button of raidButtons) {
    const order = vanilla.orders[Number(button.dataset.raid)];
    button.textContent = "Raid " + (order.id + 1) + " · " + time(order.time);
    button.addEventListener("click", () => {
      selected = selected === order ? null : order;
      if (selected) slider.value = comparisonEnd;
      render();
      const item = orderButtons.get(order.id).item;
      list.scrollTop += item.getBoundingClientRect().top - list.getBoundingClientRect().top;
    });
  }
  window.addEventListener("hashchange", () => {
    if ((location.hash === "#ai" || location.hash === "#attack-map") && battle === vanilla) {
      slider.value = comparisonEnd;
      changeMatch(neo);
    }
  });
  for (const button of switches) {
    button.addEventListener("click", () => changeMatch(button.dataset.match === "neo" ? neo : vanilla));
  }
  lengthButton.addEventListener("click", () => {
    slider.max = Number(slider.max) === comparisonEnd ? neo.end : comparisonEnd;
    slider.value = slider.max;
    selected = null;
    list.scrollTop = 0;
    render();
  });

  function render() {
    if (selected && !shown(selected)) selected = null;
    const cutoff = time(Number(slider.value));
    clock.value = cutoff;
    slider.setAttribute("aria-valuetext", cutoff);
    let visible = 0;
    const {visibleRoutes, visiblePoints, sampled} = traces(battle, shown, Number(slider.value));
    const extended = Number(slider.max) > comparisonEnd;
    lengthButton.textContent = extended ? "First 60 minutes" : "Full NEO match · 129:04";
    for (const button of raidButtons) {
      button.setAttribute("aria-pressed", String(battle === vanilla && selected?.id === Number(button.dataset.raid)));
    }
    document.getElementById("match-summary").textContent = extended ? "NEO · Full 129-minute recording. Switch to Vanilla to compare the first hour."
      : "NEO mixes Kirov raids with naval flanks and beach landings. Which side do you defend next?";
    const linkedOrders = new Set([...visibleRoutes, ...visiblePoints].map(event => event.order));
    const plans = new Set(visibleRoutes.filter(r => battle === neo && fleets.has(r.order)).map(r => r.order));
    for (const order of battle.orders) {
      const { item, button, trace } = orderButtons.get(order.id);
      item.hidden = !shown(order);
      if (!item.hidden) visible++;
      button.setAttribute("aria-pressed", String(selected === order));
      const track = sampled.get(order.id);
      trace.textContent = battle === vanilla ? (order.contact <= slider.value ? "War Factory targeted" : "In flight")
          : track?.kind === "ship" ? (track.points.length > 1 ? "Ship track" : "Ship sighted")
        : track?.kind === "plane" ? "Plane sighted"
        : plans.has(order.id) ? "Fleet plan"
        : order.strike <= Number(slider.value) ? `${order.striking} at strike`
        : order.members && order.launch <= Number(slider.value) ? `${order.members} left`
        : linkedOrders.has(order.id) ? (order.title.startsWith("Kirov") ? "Planned route" : "Map trace")
        : order.launch !== null && order.launch <= Number(slider.value) ? "Departed" : "Order only";
    }
    for (const example of examples) {
      example.setAttribute("aria-pressed", String(battle === neo && selected?.id === Number(example.dataset.battleExample)));
    }
    const total = battle.orders.filter(o => enabled.has(String(o.house)) && o.time <= Number(slider.max)).length;
    count.textContent = visible + " of " + total;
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
      const track = sampled.get(selected.id);
      if (battle === vanilla) {
        selection.append(node("span", selected.contact <= slider.value
          ? "First War Factory target lock at " + time(selected.contact) + "." : "No target lock yet."));
      } else if (track?.kind === "ship") {
        const samples = visibleRoutes.filter(r => r.kind === "ship" && r.order === selected.id)
          .flatMap(r => r.times.slice(0, r.points.length));
        const n = samples.length;
        const arrived = visiblePoints.some(p => p.order === selected.id && p.kind === "arrival");
        selection.append(node("strong", `${n} ship position${n === 1 ? "" : "s"} · ${time(Math.min(...samples))} – ${time(Math.max(...samples))} · ${arrived ? "Arrival recorded" : "Last sighting"}`));
      } else if (track?.kind === "plane") {
        selection.append(node("span", "Aircraft sightings only. The log does not confirm a strike."));
      } else if (plans.has(selected.id)) {
        const endpoints = visibleRoutes.some(r => r.order === selected.id && r.kind === "plan");
        selection.append(node("span", endpoints ? "Planned start and destination only." : "Dashed line shows planned waypoints. No ship track recorded by this time."));
      } else if (selected.members && selected.launch <= Number(slider.value)) {
        const strike = selected.strike <= Number(slider.value)
          ? `${selected.striking} alive at strike · ${time(selected.strike)}` : "No strike recorded yet";
        selection.append(node("strong", `${selected.members} departed → ${strike}`));
      } else if (!linked) selection.append(node("span", "No map trace linked to this order by the selected time."));
    } else {
      selection.textContent = visible ? "Select an order to highlight its recorded map traces." : "No orders match the selected opponents and time.";
    }
    draw(visibleRoutes, visiblePoints, selected);
  }

  slider.addEventListener("input", render);
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => { if (canvas.clientWidth) render(); }).observe(canvas);
  }
  changeMatch(neo);
}
