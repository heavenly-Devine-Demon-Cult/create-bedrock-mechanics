// Engineer UI: Creative Motor speed modal, wrench status / network forms.
import { ModalFormData, ActionFormData } from "@minecraft/server-ui";
import {
  B, I, TUNING, DIRS, AXIS_NAMES, KINETIC_TYPES, KINETIC_SOURCES, CONSUMER_IMPACT,
} from "./config.js";
import {
  tracked, entryKey, readStore, getParam, setParam, actionBar, playSound, safeCall,
} from "./registry.js";
import {
  rotateBlock, markNetDirty, getNetResult, nearestNetwork, getFacing, getAxis, getLit, getRunning,
  countSails, hasAdjacentWater, windmillStats,
} from "./kinetics.js";
import { getProgress, getBurnerFuel } from "./machines.js";

export function prettyId(id) {
  if (!id) return "Unknown";
  const name = String(id).split(":").pop() || String(id);
  return name.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

function fmtNum(n) {
  const v = Number(n) || 0;
  return Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1);
}

export function describeStore(store) {
  if (!store) return "Empty";
  const parts = [];
  if (typeof store.i === "string" && store.n > 0) parts.push(`${prettyId(store.i)} x${store.n}`);
  if (store.items) {
    for (const [id, n] of Object.entries(store.items)) if (n > 0) parts.push(`${prettyId(id)} x${n}`);
  }
  if (store.in) {
    for (const [id, n] of Object.entries(store.in)) if (n > 0) parts.push(`in: ${prettyId(id)} x${n}`);
  }
  if (store.out) {
    for (const [id, n] of Object.entries(store.out)) if (n > 0) parts.push(`out: ${prettyId(id)} x${n}`);
  }
  if (store.fluid && store.amount > 0) parts.push(`${prettyId(store.fluid)} x${store.amount} buckets`);
  return parts.length ? parts.join(", ") : "Empty";
}

/** Multi-line status text for the currently tracked block. */
export function describeBlock(block) {
  const key = entryKey(block.dimension, block.location);
  const typeId = block.typeId;
  const lines = [];

  if (KINETIC_TYPES.has(typeId)) {
    const res = getNetResult(key);
    if (res && (res.speed > 0 || res.capacity > 0)) {
      lines.push(`Rotation: ${fmtNum(res.rpm)} RPM`);
      lines.push(`Stress: ${fmtNum(res.demand)} / ${fmtNum(res.capacity)} SU`);
      lines.push(res.overstressed ? "Status: OVERSTRESSED - network stalled" : (res.running ? "Status: Running" : "Status: Idle"));
    } else {
      lines.push("Rotation: 0 RPM");
      lines.push("Status: Not driven (no active source in network)");
    }
    if (typeId === B.CREATIVE_MOTOR) {
      lines.push(`Set speed: ${fmtNum(getParam(key, "ms", TUNING.CREATIVE_MOTOR_DEFAULT_SPEED))} RPM | Capacity: ${TUNING.CREATIVE_MOTOR_CAPACITY} SU`);
    } else if (typeId === B.HAND_CRANK) {
      const left = Math.max(0, Number(getParam(key, "cr", 0)) - currentTick());
      lines.push(left > 0 ? `Cranking: ${Math.ceil(left / 20)} s remaining` : "Interact with an empty hand to crank");
      lines.push(`Generates ${TUNING.HAND_CRANK_SPEED} RPM / ${TUNING.HAND_CRANK_CAPACITY} SU while cranked`);
    } else if (typeId === B.WATER_WHEEL || typeId === B.LARGE_WATER_WHEEL) {
      const water = hasAdjacentWater(block);
      lines.push(water ? "Water flow detected" : "Needs water adjacent to the wheel");
    } else if (typeId === B.WINDMILL_BEARING) {
      const sails = countSails(block);
      const st = windmillStats(sails);
      lines.push(`Sails: ${sails} (minimum ${TUNING.WINDMILL_MIN_SAILS})`);
      lines.push(st ? `Generates ${st.speed} RPM / ${st.capacity} SU` : "Not enough sails to generate rotation");
    } else if (typeId === B.COGWHEEL || typeId === B.LARGE_COGWHEEL) {
      lines.push("Cogwheels reverse rotation for neighbors on other faces");
    } else if (typeId === B.CLUTCH) {
      lines.push("Clutch: redstone power disengages the shaft");
    } else if (typeId === B.GEARSHIFT) {
      lines.push("Gearshift: redstone power reverses rotation");
    }
  }

  if (CONSUMER_IMPACT[typeId] !== undefined) {
    lines.push(`Stress impact: ${CONSUMER_IMPACT[typeId]} SU/RPM`);
    if (typeId === B.DRILL || typeId === B.SAW || typeId === B.FAN || typeId === B.DEPLOYER || typeId === B.PUMP) {
      lines.push(`Facing: ${prettyId(DIRS[getFacing(block)])}`);
    }
    if (typeId === B.PRESS || typeId === B.MIXER) {
      const pct = Math.min(100, Math.round((getProgress(key) / (typeId === B.PRESS ? TUNING.PRESS_COST : TUNING.MIXER_COST)) * 100));
      lines.push(`Progress: ${pct}%`);
    }
  }

  if (typeId === B.DEPOT || typeId === B.BASIN || typeId === B.CHUTE ||
      typeId === B.MILLSTONE || typeId === B.CRUSHER || typeId === B.SAW || typeId === B.FAN ||
      typeId === B.DEPLOYER || typeId === B.PUMP) {
    lines.push(`Contents: ${describeStore(readStore(key))}`);
  }
  if (typeId === B.BLAZE_BURNER) {
    const fuel = getBurnerFuel(key);
    lines.push(getLit(block) ? `Lit - fuel remaining: ${Math.ceil(fuel / 20)} s` : "Unlit - interact with coal, charcoal or a blaze rod");
  }
  if (typeId === B.FUNNEL) {
    lines.push(`Facing: ${prettyId(DIRS[getFacing(block)])} (pulls from behind, pushes to front)`);
  }
  if (typeId === B.FAN) {
    lines.push("Washing medium: water in front | Haunting medium: soul fire/campfire/torch/lantern in front");
  }
  if (typeId === B.SAW) {
    lines.push("Strips logs placed in front; otherwise cuts inserted logs/planks into planks/sticks");
  }
  if (typeId === B.DEPLOYER) {
    lines.push("Applies insert alloy/brass ingot/copper ingot onto a stripped log in front");
  }
  if (typeId === B.CRUSHER || typeId === B.MILLSTONE) {
    lines.push("Interact with items to insert, empty hand to take results");
  }
  return lines.join("\n");
}

let tickGetter = () => 0;
export function setUiTickGetter(fn) {
  tickGetter = fn;
}
function currentTick() {
  return tickGetter();
}

function guard(result) {
  return result && typeof result.then === "function" ? result : Promise.resolve({ canceled: true });
}

// ------------------------------------------------------------------ motor form
export function openMotorForm(player, block) {
  if (!block) return;
  const key = entryKey(block.dimension, block.location);
  const rawCur = Number(getParam(key, "ms", TUNING.CREATIVE_MOTOR_DEFAULT_SPEED));
  const cur = Number.isFinite(rawCur) ? Math.max(-256, Math.min(256, Math.round(rawCur / 8) * 8)) : TUNING.CREATIVE_MOTOR_DEFAULT_SPEED;
  const form = new ModalFormData()
    .title("Creative Motor")
    .slider("Rotation Speed (RPM)", -256, 256, 8, cur)
    .submitButton("Apply");
  guard(form.show(player)).then((res) => {
    if (!res || res.canceled || !res.formValues) return;
    const value = Number(res.formValues[0]);
    if (!Number.isFinite(value)) return;
    setParam(key, "ms", Math.max(-256, Math.min(256, Math.round(value))));
    markNetDirty();
    playSound(block.dimension, "random.click", block.location, { volume: 0.5, pitch: 1.2 });
    actionBar(player, `Creative Motor speed set to ${Math.round(value)} RPM`);
  }).catch(() => {});
}

// ------------------------------------------------------------------ wrench forms
export function openNetworkDetails(player, block) {
  const key = entryKey(block.dimension, block.location);
  const res = KINETIC_TYPES.has(block.typeId) ? getNetResult(key) : null;
  const net = nearestNetwork(block.dimension.id, block.location, TUNING.GOGGLE_RANGE * 2) ||
    nearestNetwork(block.dimension.id, block.location, 32);
  const lines = [];
  if (res && res.speed > 0) {
    lines.push(`This block: ${fmtNum(res.rpm)} RPM`);
  }
  if (net) {
    lines.push(`Network #${net.id}: ${fmtNum(net.speed)} RPM`);
    lines.push(`Stress: ${fmtNum(net.demand)} / ${fmtNum(net.capacity)} SU (${net.demand <= net.capacity ? "within capacity" : "OVERSTRESSED"})`);
    lines.push(`State: ${net.running ? "Running" : (net.overstressed ? "Stalled (overstressed)" : "Idle")}`);
    lines.push(`Machines/blocks in network: ${net.nodeCount}`);
    if (net.sources.length) {
      lines.push("Sources:");
      for (const s of net.sources) lines.push(` - ${s.label}: ${fmtNum(s.speed)} RPM, ${s.capacity} SU`);
    } else {
      lines.push("Sources: none active");
    }
  } else {
    lines.push("No active kinetic network within 32 blocks.");
  }
  if (block.typeId === B.CLUTCH || block.typeId === B.GEARSHIFT) {
    lines.push(`Redstone powered: ${safeCall(() => (block.getRedstonePower?.() || 0) > 0, false) ? "yes" : "no"}`);
  }
  const form = new ActionFormData()
    .title("Kinetic Network")
    .body(lines.join("\n"))
    .button("Rotate Block")
    .button("Close");
  guard(form.show(player)).then((resp) => {
    if (resp && !resp.canceled && resp.selection === 0) {
      if (rotateBlock(block)) {
        markNetDirty();
        playSound(block.dimension, "random.click", block.location, { volume: 0.5, pitch: 1.1 });
      }
    }
  }).catch(() => {});
}

export function openWrenchForm(player, block) {
  if (!block) return;
  const key = entryKey(block.dimension, block.location);
  const e = tracked.get(key);
  const body = `Block: ${prettyId(block.typeId)}\n` +
    (AXIS_NAMES[getAxis(block)] && KINETIC_TYPES.has(block.typeId) ? `Axis: ${AXIS_NAMES[getAxis(block)].toUpperCase()}\n` : "") +
    describeBlock(block);
  const form = new ActionFormData()
    .title("Engineer's Wrench")
    .body(body)
    .button("Rotate Block")
    .button("Network Details")
    .button("Close");
  guard(form.show(player)).then((res) => {
    if (!res || res.canceled) return;
    if (res.selection === 0) {
      const ok = rotateBlock(block);
      if (ok) {
        markNetDirty();
        playSound(block.dimension, "random.click", block.location, { volume: 0.5, pitch: 1.1 });
        actionBar(player, "Block rotated");
      } else {
        actionBar(player, "This block cannot be rotated");
      }
    } else if (res.selection === 1) {
      openNetworkDetails(player, block);
    }
  }).catch(() => {});
}
