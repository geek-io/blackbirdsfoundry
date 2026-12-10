import { SYSTEM_ID } from "./config.mjs?v=0.6.4";

/** Coin art for each face of the Fortune token (front: the wheel, back: the skull). */
const COIN_ART = {
  fortune: "systems/blackbirdsfoundry/assets/tokens/fortune.webp",
  misfortune: "systems/blackbirdsfoundry/assets/tokens/misfortune.webp"
};

/**
 * Fortune & Misfortune (p.24–26).
 * The pools live in world settings. Players ask the active GM through the socket to flip a coin.
 */

const SOCKET = `system.${SYSTEM_ID}`;
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

export function registerFortuneSettings() {
  const onChange = () => renderFortunePanel();
  game.settings.register(SYSTEM_ID, "fortune", { scope: "world", config: false, type: Number, default: 0, onChange });
  game.settings.register(SYSTEM_ID, "misfortune", { scope: "world", config: false, type: Number, default: 0, onChange });
  game.settings.register(SYSTEM_ID, "showFortune", {
    name: "Show the Fortune pool", hint: "Display the Fortune and Misfortune coins above the player list.",
    scope: "client", config: true, type: Boolean, default: true, onChange
  });
}

export function registerFortuneSocket() {
  game.socket.on(SOCKET, async data => {
    if (!game.user.isActiveGM) return;
    if (data?.type === "flipCoin") {
      await flip(data.from, data.userName, data.reason);
    }
  });
}

function pools() {
  return {
    fortune: game.settings.get(SYSTEM_ID, "fortune"),
    misfortune: game.settings.get(SYSTEM_ID, "misfortune")
  };
}

async function flip(from, userName, reason) {
  const p = pools();
  if (from === "fortune") {
    if (p.fortune <= 0) return false;
    await game.settings.set(SYSTEM_ID, "fortune", p.fortune - 1);
    await game.settings.set(SYSTEM_ID, "misfortune", p.misfortune + 1);
  } else {
    if (p.misfortune <= 0) return false;
    await game.settings.set(SYSTEM_ID, "misfortune", p.misfortune - 1);
    await game.settings.set(SYSTEM_ID, "fortune", p.fortune + 1);
  }
  const to = from === "fortune" ? "misfortune" : "fortune";
  const verb = from === "fortune" ? "spends a <strong>Fortune</strong> coin — it turns to Misfortune" : "spends a <strong>Misfortune</strong> coin — it turns to Fortune";
  await ChatMessage.create({
    content: `<div class="bb-card bb-coin ${from}"><div class="bb-coin-flip"><img src="${COIN_ART[from]}" alt=""><span class="bb-flip-arrow">→</span><img src="${COIN_ART[to]}" alt=""></div><p>${esc(userName)} ${verb}${reason ? ` (${esc(reason)})` : ""}.</p></div>`
  });
  return true;
}

/**
 * Spend a coin from a pool. Players may only spend Fortune; only the GM spends Misfortune.
 * @returns {Promise<boolean>}
 */
export async function spendFortune(from = "fortune", reason = "") {
  const p = pools();
  if (from === "misfortune" && !game.user.isGM) return false;
  if (p[from] <= 0) {
    ui.notifications.warn(from === "fortune" ? "The Fortune Pool is empty." : "The Misfortune Pool is empty.");
    return false;
  }
  if (game.user.isGM) return flip(from, game.user.name, reason);
  if (!game.users.activeGM) {
    ui.notifications.warn("A Fateweaver must be online to flip Fortune.");
    return false;
  }
  game.socket.emit(SOCKET, { type: "flipCoin", from, userName: game.user.name, reason });
  return true;
}

/** Starting Fortune Pool = (players logged in, less those playing an aes, + Fateweaver) × 2 (p.24). */
export async function resetFortunePool() {
  if (!game.user.isGM) return;
  // Only the players at the table now: logged in and not a Fateweaver. Each is taken with their assigned character.
  const pcs = game.users.filter(u => u.active && !u.isGM);
  const counted = pcs.filter(u => !String(u.character?.system?.ancestry ?? "").toLowerCase().startsWith("aes")).length;
  const rules15 = (() => { try { return game.settings.get(SYSTEM_ID, "rules15.fortune"); } catch { return false; } })();
  // Book: (non-aes Blackbirds + Fateweaver) × 2. 1.5 Codex: × 3, and each aes adds 1 coin.
  const suggested = rules15 ? (counted + 1) * 3 + (pcs.length - counted) : (counted + 1) * 2;
  const value = await foundry.applications.api.DialogV2.prompt({
    window: { resizable: true, title: "Begin a Weaving — Fortune Pool" }, classes: ["blackbirds", "bb-roll-dialog"],
    content: `<div class="bb-dialog"><p>${pcs.length} player(s) logged in${pcs.length ? ` (${pcs.map(u => esc(u.name)).join(", ")})` : ""}, plus the Fateweaver${pcs.length !== counted ? `, ${pcs.length - counted} of them aes (${rules15 ? "1 coin each" : "not counted"})` : ""}.</p>${rules15 ? `<p class="hint">1.5 rule: (Blackbirds + Fateweaver) × 3.</p>` : ""}
      <div class="form-group"><label>Fortune Pool</label><input type="number" name="fortune" value="${suggested}" min="0"></div>
      <p class="hint">Unspent Fortune does not carry over; Misfortune is cleared.</p></div>`,
    ok: { label: "Fill the pool", callback: (e, b) => Number(new foundry.applications.ux.FormDataExtended(b.form).object.fortune) },
    rejectClose: false
  });
  if (value === null || value === undefined) return;
  await game.settings.set(SYSTEM_ID, "fortune", value);
  await game.settings.set(SYSTEM_ID, "misfortune", 0);
  await ChatMessage.create({ content: `<div class="bb-card bb-coin"><p><i class="ra ra-feather-wing"></i> A new Weaving begins. The Fortune Pool holds <strong>${value}</strong> coins.</p></div>` });
}

export function renderFortunePanel() {
  let el = document.getElementById("bb-fortune");
  if (!game.settings.get(SYSTEM_ID, "showFortune")) { el?.remove(); return; }
  if (!el) {
    el = document.createElement("section");
    el.id = "bb-fortune";
    el.classList.add("blackbirds");
    el.addEventListener("click", async ev => {
      const btn = ev.target.closest("[data-fortune]");
      if (!btn) return;
      const act = btn.dataset.fortune;
      if (act === "spend") await spendFortune("fortune", "");
      else if (act === "misfortune") await spendFortune("misfortune", "");
      else if (act === "reset") await resetFortunePool();
      else if (act === "adjust" && game.user.isGM) {
        const key = btn.dataset.pool;
        const delta = Number(btn.dataset.delta);
        await game.settings.set(SYSTEM_ID, key, Math.max(0, game.settings.get(SYSTEM_ID, key) + delta));
      }
    });
  }
  // Sit at the top of the player list, inside it, so the pool moves up as the list grows and never covers it.
  const players = document.getElementById("players");
  if (players) { if (el.parentElement !== players || players.firstElementChild !== el) players.prepend(el); el.classList.remove("floating"); }
  else { if (!el.parentElement) document.body.appendChild(el); el.classList.add("floating"); }
  const p = pools();
  const gm = game.user.isGM;
  const coins = (n, cls) => Array.from({ length: Math.min(n, 16) }, () => `<span class="bb-coin-pip ${cls}"></span>`).join("") + (n > 16 ? `<span class="bb-coin-more">+${n - 16}</span>` : "");
  el.innerHTML = `
    <div class="bb-pool fortune" data-tooltip="Fortune Pool — spent by players: reroll a test, +1 AP, treat a d6 as a 6, rise one step on the Peril track, reslot a Talent or Technique, seize Initiative, Urd's Voice, Verdandi's Embrace, Skuld's Vision.">
      <span class="bb-pool-label">Fortune</span><span class="bb-pool-count">${p.fortune}</span>
      <span class="bb-pool-coins">${coins(p.fortune, "fortune")}</span>
      ${gm ? `<a data-fortune="adjust" data-pool="fortune" data-delta="-1">−</a><a data-fortune="adjust" data-pool="fortune" data-delta="1">+</a>` : `<a class="bb-spend" data-fortune="spend">Spend</a>`}
    </div>
    <div class="bb-pool misfortune" data-tooltip="Misfortune Pool — spent by the Fateweaver: reroll a test, raise an NPC's static Initiative, power creature Traits.">
      <span class="bb-pool-label">Misfortune</span><span class="bb-pool-count">${p.misfortune}</span>
      <span class="bb-pool-coins">${coins(p.misfortune, "misfortune")}</span>
      ${gm ? `<a data-fortune="adjust" data-pool="misfortune" data-delta="-1">−</a><a data-fortune="adjust" data-pool="misfortune" data-delta="1">+</a><a class="bb-spend" data-fortune="misfortune">Spend</a>` : ""}
    </div>
    ${gm ? `<a class="bb-new-weaving" data-fortune="reset"><i class="ra ra-feather-wing"></i> New Weaving</a>` : ""}`;
}
