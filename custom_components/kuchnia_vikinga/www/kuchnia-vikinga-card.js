// Kuchnia Vikinga dashboard card: today's meals with 👍/👎 voting.
// Usage: type: custom:kuchnia-vikinga-card (optional: entity, title)

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const TZ = "Europe/Warsaw";
const todayIso = () => new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(new Date()); // YYYY-MM-DD
const fmtDate = (iso) =>
  `${iso} (${new Date(`${iso}T12:00:00`).toLocaleDateString("pl-PL", { weekday: "long" })})`; // YYYY-MM-DD (dzień tygodnia)

class KuchniaVikingaCard extends HTMLElement {
  connectedCallback() {
    // Re-check staleness even when HA pushes no updates (e.g. midnight passes).
    this._timer = setInterval(() => this._render(), 60000);
    if (this._config) this._render();
  }

  disconnectedCallback() {
    clearInterval(this._timer);
  }

  setConfig(config) {
    this._config = { entity: "sensor.kuchnia_vikinga_dzisiaj", title: "Kuchnia Vikinga", ...config };
    this._state = undefined;
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      this.shadowRoot.addEventListener("click", (ev) => this._onClick(ev));
    }
  }

  set hass(hass) {
    this._hass = hass;
    const state = hass.states[this._config.entity];
    if (state !== this._state) {
      this._state = state;
      this._render();
    }
  }

  _onClick(ev) {
    const btn = ev.target.closest("button[data-vote]");
    if (!btn || this._problem()) return;
    const meal = this._meals()[Number(btn.dataset.index)];
    if (meal.vote === btn.dataset.vote) return;
    this._hass.callService("kuchnia_vikinga", "vote", { name: meal.name, vote: btn.dataset.vote });
  }

  _meals() {
    return this._problem() ? [] : this._state?.attributes?.meals ?? [];
  }

  // Why the data can't be shown (null = data is fresh and valid).
  _problem() {
    const st = this._state;
    if (!st) return `Brak encji ${this._config.entity}`;
    const a = st.attributes ?? {};
    if (a.error) return `Nie udało się pobrać danych: ${a.error}`;
    if (st.state === "unavailable" || st.state === "unknown" || !a.date)
      return "Nie udało się pobrać danych (brak danych z serwera).";
    if (a.date !== todayIso()) return `Dane nieaktualne (z dnia ${fmtDate(a.date)}).`;
    return null;
  }

  _render() {
    if (!this.shadowRoot || !this._config) return;
    // Keep expanded rows expanded across re-renders (e.g. after a vote).
    const open = new Set([...this.shadowRoot.querySelectorAll("details[open]")].map((d) => d.dataset.name));
    const problem = this._problem();
    const meals = this._meals();
    const rows = meals
      .map(
        (m, i) => `
        <div class="row">
          <div class="votes">
            <button data-vote="up" data-index="${i}" class="${m.vote === "up" ? "up" : ""}" title="Smakuje">
              <ha-icon icon="${m.vote === "up" ? "mdi:thumb-up" : "mdi:thumb-up-outline"}"></ha-icon>
            </button>
            <button data-vote="down" data-index="${i}" class="${m.vote === "down" ? "down" : ""}" title="Nie smakuje">
              <ha-icon icon="${m.vote === "down" ? "mdi:thumb-down" : "mdi:thumb-down-outline"}"></ha-icon>
            </button>
          </div>
          <details data-name="${esc(m.name)}" ${open.has(m.name) ? "open" : ""}>
            <summary><small class="kcal"><span class="num">${esc(m.kcal)}</span> kcal</small> <b class="meal">${esc(m.meal)}</b> — ${esc(m.name)}</summary>
            <div class="ingredients">${(m.ingredients ?? []).map(esc).join(" · ")}</div>
          </details>
        </div>`
      )
      .join("");
    this.shadowRoot.innerHTML = `
      <style>
        .row { display: flex; align-items: flex-start; gap: 12px; padding: 8px 0; }
        .row + .row { border-top: 1px solid var(--divider-color); }
        .votes { flex: 0 0 80px; display: flex; gap: 4px; }
        button { all: unset; cursor: pointer; width: 36px; height: 36px; display: flex;
                 align-items: center; justify-content: center; border-radius: 50%;
                 color: var(--secondary-text-color); }
        button:hover { background: var(--secondary-background-color); }
        button.up { color: var(--success-color, #4caf50); }
        button.down { color: var(--error-color, #f44336); }
        details { flex: 1; min-width: 0; padding-top: 8px; }
        summary { cursor: pointer; }
        /* kcal column: right-aligned, padded for up to 4 digits (9999) */
        .kcal .num { display: inline-block; min-width: 4ch; text-align: right; font-variant-numeric: tabular-nums; }
        .kcal { margin-right: 4px; }
        /* meal label column: fixed width so dish names start in the same column */
        .meal { display: inline-block; min-width: 13ch; }
        .ingredients { margin-top: 8px; font-size: 0.85em; color: var(--secondary-text-color); }
        .empty { font-style: italic; color: var(--secondary-text-color); }
        .date { margin-bottom: 4px; font-weight: 500; color: var(--secondary-text-color); }
        .error { min-height: 80px; display: flex; align-items: center; justify-content: center;
                 text-align: center; padding: 16px; border: 2px dashed var(--error-color, #f44336);
                 border-radius: 8px; color: var(--error-color, #f44336); }
      </style>
      <ha-card header="${esc(this._config.title)}">
        <div class="card-content">
          ${problem
            ? `<div class="error">${esc(problem)}</div>`
            : `<div class="date">${esc(fmtDate(this._state.attributes.date))}</div>${rows || '<div class="empty">Brak dostawy dzisiaj.</div>'}`}
        </div>
      </ha-card>`;
  }

  getCardSize() {
    return 1 + this._meals().length;
  }

  getGridOptions() {
    return { columns: "full" };
  }
}

customElements.define("kuchnia-vikinga-card", KuchniaVikingaCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "kuchnia-vikinga-card",
  name: "Kuchnia Vikinga",
  description: "Dzisiejsze posiłki z ocenami 👍/👎",
});
