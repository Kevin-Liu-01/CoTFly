import * as THREE from "three";
import anatomy from "./data/anatomy.json" with { type: "json" };
import { CELLS, CONNECTIONS } from "./connectome.ts";
import { createListbox } from "./listbox.ts";
import { createBrainScene } from "./brainScene.ts";
export interface BrainTelemetry {
  voltage: number[];
  rates: number[];
  spikes: number[];
  output: number;
}
export function createBrainView(
  canvas: HTMLCanvasElement,
  historyCanvas: HTMLCanvasElement,
  /** Called once, after the first frame reaches a visible canvas. */
  onShown?: () => void,
) {
  const $ = (id: string) => document.getElementById(id)!;
  let surfaceVisible = true;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene(),
    group = new THREE.Group();
  scene.add(group);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 30);
  camera.position.set(0, 0.1, 5.8);
  const center = new THREE.Vector3();
  const transform = (p: number[]) =>
    new THREE.Vector3(
      (p[0]! - 52000) / 18000,
      -(p[2]! - 26500) / 18000,
      (p[1]! - 28000) / 18000,
    ).sub(center);
  const bounds = new THREE.Box3();
  // Frame the simulated circuit; surrounding anatomy remains a dim backdrop.
  for (const cell of anatomy.neurites) for (const p of cell) bounds.expandByPoint(transform(p));
  const extent = bounds.getSize(new THREE.Vector3());
  bounds.getCenter(center);
  let fitDistance = 5.8;
  const positions = CELLS.map((n) => transform(n.position));
  const connectionCounts = new Uint16Array(CELLS.length);
  for (const e of CONNECTIONS) {
    connectionCounts[e.from]++;
    connectionCounts[e.to]++;
  }
  const circuit = createBrainScene({
    somata: positions,
    neurites: anatomy.neurites.slice(0, CELLS.length).map((cell) => cell.map(transform)),
    context: anatomy.context.map(transform),
    groups: Uint8Array.from(CELLS, (n) => (n.group === "mAL" ? 0 : 1)),
    connections: CONNECTIONS,
    degree: connectionCounts,
    // Skeleton samples sit about 2 µm apart; longer gaps jump between branches.
    breakDistance: 6000 / 18000,
  });
  group.add(circuit.group);
  let followActivity = true,
    lastRank = -1;
  const ranked = Array.from({ length: CELLS.length }, (_, i) => i);
  let selected = 0,
    dirty = true,
    lastTime = -1;
  let data: BrainTelemetry = {
    voltage: Array(CELLS.length).fill(-65),
    rates: [],
    spikes: [],
    output: 0,
  };
  const previous = new Uint32Array(CELLS.length),
    bursts = new Float32Array(CELLS.length),
    lastSpike = new Float64Array(CELLS.length).fill(-1e9);
  let flareGain = 1;
  const select = (value: string) => {
    followActivity = value === "auto";
    if (!followActivity) selected = Number(value);
    refreshActive(lastRank, true);
    inspect();
  };
  const picker = createListbox($("cell-select") as HTMLButtonElement, select, "cell-picker-label");
  function inspect() {
    const cell = CELLS[selected]!;
    const active = (data.rates[selected] ?? 0) >= 1;
    $("neuron-name").textContent = active ? cell.instance : "Awaiting spikes";
    $("neuron-group").textContent = active
      ? cell.group === "mAL"
        ? "mAL · INHIBITORY"
        : "pC1 · P1-RELATED"
      : "NO ACTIVE CELLS";
    $("neuron-index").textContent = active ? `BODY ${cell.id}` : "—";
    $("neuron-value").textContent = (data.rates[selected] ?? 0).toFixed(1);
    $("neuron-bar").style.width =
      `${Math.min(100, (data.rates[selected] ?? 0) * 2)}%`;
    $("neuron-description").textContent = active
      ? `${(data.voltage[selected] ?? -65).toFixed(1)} mV · ${data.spikes[selected] ?? 0} spikes · ${connectionCounts[selected]} links`
      : "Live firing cells will appear here.";
    $("cell-voltage").textContent = (data.voltage[selected] ?? -65).toFixed(1);
    $("cell-spikes").textContent = (data.spikes[selected] ?? 0).toLocaleString();
    $("cell-links").textContent = active ? String(connectionCounts[selected]) : "—";
    $("active-count").textContent = String(data.rates.reduce((count, rate) => count + Number(rate >= 1), 0));
    $("brain-output").textContent = `${Math.round(data.output * 100)}%`;
    circuit.select(selected, active);
    picker.set(followActivity ? "auto" : String(selected));
    dirty = true;
  }
  function refreshActive(time: number, force = false) {
    const silent = (data.rates[selected] ?? 0) < 1;
    if (!force && !silent && time - lastRank < 0.5) return;
    ranked.sort((a, b) => (data.rates[b] ?? 0) - (data.rates[a] ?? 0) || a - b);
    const strongest = ranked[0]!;
    if (silent) followActivity = true;
    // Hysteresis keeps the inspector readable while following genuine activity.
    if (
      followActivity &&
      (silent ||
        (data.rates[strongest] ?? 0) > (data.rates[selected] ?? 0) * 1.2)
    )
      selected = strongest;
    if (!force && picker.isOpen()) return;
    lastRank = time;
    const active = ranked.filter((i) => (data.rates[i] ?? 0) >= 1).slice(0, 8);
    if (!followActivity && !active.includes(selected)) active.push(selected);
    picker.setOptions([
      { value: "auto", label: active.length ? "Follow most active" : "Waiting for activity" },
      ...active.map((i) => ({
        value: String(i),
        label: `${CELLS[i]!.instance} · ${(data.rates[i] ?? 0).toFixed(0)} Hz`,
      })),
    ]);
    picker.set(followActivity ? "auto" : String(selected));
  }
  historyCanvas.width = 180;
  historyCanvas.height = CELLS.length;
  const ctx = historyCanvas.getContext("2d")!;
  let drag = false,
    moved = false,
    x = 0,
    y = 0;
  const ray = new THREE.Raycaster();
  ray.params.Points!.threshold = 0.065;
  group.updateMatrixWorld();
  const pointer = new THREE.Vector2();
  const down = (e: PointerEvent) => {
    drag = true;
    moved = false;
    x = e.clientX;
    y = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    const dx = e.clientX - x,
      dy = e.clientY - y;
    if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
    group.rotation.y += dx * 0.006;
    group.rotation.x = THREE.MathUtils.clamp(
      group.rotation.x + dy * 0.006,
      -1.2,
      1.2,
    );
    x = e.clientX;
    y = e.clientY;
    dirty = true;
  };
  const up = (e: PointerEvent) => {
    if (!moved) {
      const r = canvas.getBoundingClientRect();
      pointer.set(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        (-(e.clientY - r.top) / r.height) * 2 + 1,
      );
      ray.setFromCamera(pointer, camera);
      const hit = ray.intersectObject(circuit.pick)[0];
      if (hit?.index !== undefined) {
        selected = hit.index;
        followActivity = false;
        refreshActive(lastRank, true);
        inspect();
      }
    }
    drag = false;
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    camera.position.z = THREE.MathUtils.clamp(
      camera.position.z + e.deltaY * 0.003,
      fitDistance * 0.55,
      fitDistance * 1.8,
    );
    dirty = true;
  };
  const key = (e: KeyboardEvent) => {
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      group.rotation.y +=
        e.key === "ArrowLeft" ? -0.12 : e.key === "ArrowRight" ? 0.12 : 0;
      group.rotation.x +=
        e.key === "ArrowUp" ? -0.12 : e.key === "ArrowDown" ? 0.12 : 0;
      dirty = true;
    }
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", wheel, { passive: false });
  canvas.addEventListener("keydown", key);
  const resetView = () => {
    group.rotation.set(0, 0, 0);
    camera.position.set(0, 0, fitDistance);
    camera.lookAt(0, 0, 0);
    dirty = true;
  };
  let contextVisible = true;
  const toggleContext = () => {
    contextVisible = !contextVisible;
    circuit.setContextVisible(contextVisible);
    $("brain-context").setAttribute("aria-pressed", String(contextVisible));
    dirty = true;
  };
  $("brain-reset").addEventListener("click", resetView);
  $("brain-context").addEventListener("click", toggleContext);
  let resizeFrame = 0;
  const resize = new ResizeObserver(() => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      surfaceVisible = w > 0 && h > 0;
      if (!surfaceVisible) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      fitDistance = Math.max(extent.y, extent.x / camera.aspect) /
        (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.2 + extent.z * 0.35;
      camera.position.set(0, 0, fitDistance);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      circuit.resize(h * renderer.getPixelRatio(), camera.fov);
      dirty = true;
    });
  });
  resize.observe(canvas);
  let frame = 0;
  function render() {
    frame = requestAnimationFrame(render);
    if (!dirty || document.hidden || !surfaceVisible) return;
    circuit.beforeRender(camera);
    renderer.render(scene, camera);
    dirty = false;
    // A hidden panel (the phone layout shows one at a time) has a zero-width canvas; wait until it is on screen.
    if (onShown && canvas.clientWidth > 0) { onShown(); onShown = undefined; }
  }
  render();
  const api = {
    update(next: BrainTelemetry, time: number) {
      data = next;
      refreshActive(time);
      let firing = 0;
      for (let i = 0; i < CELLS.length; i++) {
        const spike = (data.spikes[i] ?? 0) > previous[i]!;
        // A short flare: about 50 ms to half, so only cells spiking now light up.
        bursts[i] = spike ? 1 : bursts[i]! * 0.5;
        firing += bursts[i]!;
        if (spike) lastSpike[i] = time;
        circuit.setCell(
          i,
          bursts[i]!,
          ((data.voltage[i] ?? -65) + 65) / 15,
          (time - lastSpike[i]!) / 0.45,
          i === selected && (data.rates[i] ?? 0) >= 1,
        );
      }
      // With a handful of cells firing each flare shows at full strength; as the population fires together each
      // one is scaled down, so the sum stays below white and single cells remain distinguishable.
      flareGain += (1 / Math.sqrt(1 + firing / 4) - flareGain) * 0.2;
      circuit.setFlareGain(flareGain);
      circuit.commit();
      const bin = Math.floor(time * 30);
      if (bin > lastTime) {
        const shift = Math.min(180, bin - lastTime);
        ctx.drawImage(historyCanvas, -shift, 0);
        ctx.fillStyle = "#09170f";
        ctx.fillRect(180 - shift, 0, shift, CELLS.length);
        for (let i = 0; i < CELLS.length; i++)
          if ((data.spikes[i] ?? 0) > previous[i]!) {
            ctx.fillStyle = CELLS[i]!.group === "mAL" ? "#8199bd" : "#bda365";
            ctx.fillRect(179, i, 1, 1);
          }
        for (let i = 0; i < CELLS.length; i++)
          previous[i] = data.spikes[i] ?? 0;
        lastTime = bin;
      }
      inspect();
    },
    reset() {
      followActivity = true;
      lastRank = -1;
      previous.fill(0);
      bursts.fill(0);
      flareGain = 1;
      lastSpike.fill(-1e9);
      lastTime = -1;
      ctx.clearRect(0, 0, 180, CELLS.length);
      api.update(
        {
          voltage: Array(CELLS.length).fill(-65),
          rates: [],
          spikes: [],
          output: 0,
        },
        0,
      );
    },
    dispose() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      cancelAnimationFrame(resizeFrame);
      picker.dispose();
      $("brain-reset").removeEventListener("click", resetView);
      $("brain-context").removeEventListener("click", toggleContext);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("wheel", wheel);
      canvas.removeEventListener("keydown", key);
      circuit.dispose();
      renderer.dispose();
    },
  };
  api.reset();
  return api;
}
