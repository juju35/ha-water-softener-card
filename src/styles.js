// ---------------------------------------------------------------------------
// Styles (Option A — ha-* family charter: 90px illustrated header, outline buttons, tinted tiles)
// ---------------------------------------------------------------------------

export const STYLE = `
  :host {
    --ws-accent: #0284c7;
    --ws-ok: var(--success-color, #2e9e5b);
    --ws-warn: var(--warning-color, #d97706);
    --ws-crit: var(--error-color, #dc2626);
    --ws-regen: #0ea5e9;
    --ws-idle: var(--secondary-text-color, #9e9e9e);
    --ws-tile: var(--secondary-background-color, rgba(127,127,127,.08));
    --ws-track: color-mix(in srgb, var(--primary-text-color) 12%, transparent);
    --ws-wall: #e3eff7;
    --ws-wall-b: #c0d8e8;
    --ws-grout: rgba(255,255,255,.6);
    --ws-floor: #9fb8c9;
    --ws-tank: #f6fafd;
    --ws-valve: #475569;
    --ws-pipe: #64748b;
    --ws-stroke: #64748b;
    --ws-resin: #38bdf8;
    --ws-water: #0ea5e9;
    --ws-led: #22c55e;
    --ws-salt: #bfdbfe;
    --ws-salt-hi: #f0f9ff;
    --ws-salt-dot: #3b82f6;
    --ws-cart-head: #2f6fc4;
    --ws-ro: #e7f1f8;
    display: block;
    min-width: 0;
  }
  ha-card { overflow: hidden; container-type: inline-size; container-name: ws-card; position: relative; }
  .icon { width: 18px; height: 18px; fill: currentColor; flex: none; }
  button:focus-visible, [role="button"]:focus-visible { outline: 2px solid var(--primary-color, var(--ws-accent)); outline-offset: 2px; }
  @media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition: none !important; animation: none !important; } }

  .ok { --c: var(--ws-ok); }
  .warn { --c: var(--ws-warn); }
  .crit { --c: var(--ws-crit); }
  .regen { --c: var(--ws-regen); }
  .no_data { --c: var(--ws-idle); }
  .ink { color: color-mix(in srgb, var(--c) 68%, var(--primary-text-color)); }

  /* Illustrated 90 px header (Option A) */
  .hdr { position: relative; height: 90px; overflow: hidden; background: linear-gradient(180deg, var(--ws-wall) 0%, var(--ws-wall-b) 100%); }
  .hdr.night {
    --ws-wall: #1f3040;
    --ws-wall-b: #2c4457;
    --ws-grout: rgba(0,0,0,.16);
    --ws-floor: #2c3c4c;
    --ws-tank: #222d38;
    --ws-valve: #334155;
    --ws-pipe: #64748b;
    --ws-stroke: #64748b;
    --ws-resin: #0284c7;
    --ws-water: #38bdf8;
    --ws-led: #4ade80;
    --ws-salt: #93c5fd;
    --ws-salt-hi: #e0f2fe;
    --ws-salt-dot: #1d4ed8;
    --ws-halo: rgba(0,0,0,.65);
    --ws-cart-head: #3b6fb0;
    --ws-ro: #1e2c3a;
  }
  /* The wall tiles, then the basement, which fades in right of the text (see fitScene) */
  .hdr::before { content: ""; position: absolute; inset: 0 0 7px 0; pointer-events: none;
                 background: repeating-linear-gradient(90deg, transparent 0 17px, var(--ws-grout) 17px 18px), repeating-linear-gradient(180deg, transparent 0 11px, var(--ws-grout) 11px 12px);
                 -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 45%); mask-image: linear-gradient(90deg, transparent 0, #000 45%); }
  .hdr .bg { position: absolute; left: 0; top: 0; width: 100%; height: 83px;
             -webkit-mask-image: linear-gradient(90deg, transparent var(--sf0, 0px), #000 var(--sf1, 34px)); mask-image: linear-gradient(90deg, transparent var(--sf0, 0px), #000 var(--sf1, 34px)); }
  .hdr.has-btn .bg { left: -40px; }
  .hdr .ground { position: absolute; left: 0; right: 0; bottom: 0; height: 7px; background: var(--ws-floor); }
  .hdr .scene { position: absolute; right: 10px; bottom: 7px; }
  .hdr .scene.clickable { cursor: pointer; }
  .hdr .scene.clickable:hover { filter: brightness(1.04); }
  .hdr .art-svg { display: block; }
  .hdr .ws-cart-body { fill: var(--ws-tank); stroke: var(--ws-stroke); }
  .hdr .ws-cart-head { fill: var(--ws-cart-head); }
  .hdr .ws-cart.due .ws-cart-body { fill: color-mix(in srgb, var(--ws-crit) 28%, var(--ws-tank)); stroke: var(--ws-crit); }
  .hdr .ws-cart.due .ws-cart-head { fill: var(--ws-crit); }
  .hdr .head { position: absolute; left: 14px; top: 10px; right: calc(var(--ws-art, 114px) + 18px); display: flex; align-items: flex-start; gap: 12px; min-width: 0; pointer-events: none; }
  .hdr.has-btn .scene { right: 50px; }
  .hdr.has-btn .head { right: calc(var(--ws-art, 114px) + 58px); }
  .hdr .head > .badge-icon { margin-top: 4px; pointer-events: auto; }
  .hdr .titles { flex: 1 1 auto; padding-top: 4px; }
  @container ws-card (max-width: 400px) {
    .hdr.wide-art .bg { display: none; }
    .hdr.wide-art .scene { opacity: .35; right: -16px; }
    .hdr.wide-art .head { right: 14px; }
  }
  @container ws-card (max-width: 280px) {
    .hdr .bg { display: none; }
    .hdr .scene { opacity: .35; right: -16px; }
    .hdr .head { right: 14px; }
  }

  .badge-icon {
    width: 40px; height: 40px; border-radius: 50%; flex: none; display: grid; place-items: center;
    background: color-mix(in srgb, var(--c) 18%, var(--card-background-color, #fff));
  }
  .badge-icon.clickable { cursor: pointer; }
  .badge-icon .icon { width: 22px; height: 22px; fill: color-mix(in srgb, var(--c) 75%, var(--primary-text-color)); }
  .badge-icon ha-icon { --mdc-icon-size: 22px; color: color-mix(in srgb, var(--c) 75%, var(--primary-text-color)); }
  .titles { min-width: 0; display: flex; flex-direction: column; }
  .name {
    font-size: 16px; font-weight: 700; line-height: 20px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    text-shadow: 0 0 6px var(--ws-halo, rgba(255,255,255,.75));
  }
  .sub {
    font-size: 12px; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    text-shadow: 0 0 6px var(--ws-halo, rgba(255,255,255,.75));
  }

  /* Status pill with auto-placement (beside title -> wrapped under subtitle -> dot only) */
  .pill {
    flex: none; margin-left: auto; display: inline-flex; align-items: center; gap: 6px;
    padding: 3px 9px; border-radius: 999px; font-size: 12px; font-weight: 600; line-height: 16px;
    background: color-mix(in srgb, var(--c) 15%, var(--card-background-color, #fff));
    border: 1px solid color-mix(in srgb, var(--c) 28%, transparent); white-space: nowrap;
  }
  .pill .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--c); flex: none; }
  .crit .pill .dot, .regen .pill .dot { animation: ws-blink 1.4s ease-in-out infinite; }
  .trow { display: flex; align-items: flex-start; gap: 10px; min-width: 0; }
  .trow > .name { flex: 0 1 auto; min-width: 0; }
  .trow > .pill { margin-top: -2px; }
  .pill .ink { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  [data-wrap] .trow { display: contents; }
  [data-wrap] .trow > .pill { order: 9; align-self: flex-start; max-width: 100%; box-sizing: border-box; margin: 3px 0 0; }
  [data-dot] .pill .ink { display: none; }
  [data-dot] .pill { padding: 4px 6px; }
  @container ws-card (max-width: 200px) {
    .pill .ink { display: none; }
    .pill { padding: 4px 6px; }
  }

  .rbtn {
    position: absolute; top: 8px; right: 10px; width: 34px; height: 34px; border-radius: 50%;
    border: 1px solid var(--divider-color, rgba(127,127,127,.3));
    background: color-mix(in srgb, var(--card-background-color, #fff) 72%, transparent);
    color: var(--secondary-text-color); display: grid; place-items: center; cursor: pointer; padding: 0;
  }
  .rbtn .icon { width: 17px; height: 17px; }
  .rbtn:hover { color: var(--primary-text-color); }

  /* Regeneration & alert animations */
  .ws-led-pulse { animation: ws-blink 1.1s ease-in-out infinite; }
  .ws-d1 { animation: ws-rise 1.4s linear infinite; }
  .ws-d2 { animation: ws-rise 1.4s linear .45s infinite; }
  .ws-d3 { animation: ws-rise 1.4s linear .9s infinite; }
  .ws-run { animation: ws-run .8s linear infinite; }
  @keyframes ws-run { to { stroke-dashoffset: -12; } }
  .ws-bub { animation: ws-blink 2.4s ease-in-out infinite; } .ws-bub.late { animation-delay: -1.2s; }
  @keyframes ws-rise {
    0% { transform: translateY(4px); opacity: 0; }
    25% { opacity: .95; }
    80% { opacity: .85; }
    100% { transform: translateY(-22px); opacity: 0; }
  }
  @keyframes ws-blink { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }

  /* Full card body */
  .body { padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 10px; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  @container ws-card (max-width: 300px) { .grid { grid-template-columns: 1fr; } }

  .tile { padding: 10px 12px; border-radius: 10px; background: var(--ws-tile); min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .tile.clickable { cursor: pointer; }
  .tile.clickable:hover { background: color-mix(in srgb, var(--ws-accent) 7%, var(--ws-tile)); }
  .tile.hl { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 45%, transparent); }
  .tile.na .val { color: var(--secondary-text-color); }
  .tile.na .note, .tile.over .note { color: color-mix(in srgb, var(--ws-warn) 78%, var(--primary-text-color)); }
  .tile .lbl { font-size: 11px; font-weight: 600; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tile.hl .lbl { color: var(--ink, color-mix(in srgb, var(--c) 72%, var(--primary-text-color))); }
  .tile .val { font-size: 18px; font-weight: 700; line-height: 22px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tile .note { font-size: 11px; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  /* Optional water totals & quality metrics */
  .sub-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(104px, 100%), 1fr)); gap: 8px; }
  .sub-grid .tile { padding: 8px 10px; }
  .sub-grid .tile .val { font-size: 15px; line-height: 19px; }
  .wbars { display: grid; grid-template-columns: repeat(14, minmax(0, 1fr)); gap: 4px; align-items: end; height: 34px; }
  .wcol { height: 100%; display: flex; align-items: flex-end; justify-content: center; }
  .wbar { width: 100%; max-width: 12px; min-height: 3px; border-radius: 3px 3px 1px 1px; background: var(--ws-accent); opacity: .75; }
  .wbar.today { opacity: 1; background: var(--ws-regen); }
  .wbar-miss { width: 100%; max-width: 10px; height: 4px; border-radius: 2px; border: 1px dashed var(--secondary-text-color); opacity: .55; box-sizing: border-box; }

  /* 30-day regeneration dot-strip timeline */
  .strip { padding: 10px 12px; border-radius: 10px; background: var(--ws-tile); }
  .strip-head { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; font-weight: 600; color: var(--secondary-text-color); margin-bottom: 8px; }
  .strip-head strong { color: var(--primary-text-color); }
  .dots { display: grid; grid-template-columns: repeat(30, minmax(0, 1fr)); gap: 3px; align-items: center; justify-items: center; height: 16px; }
  .day-dot {
    width: 100%; max-width: 9px; aspect-ratio: 1; border-radius: 50%; background: var(--ws-track);
    transition: transform .15s ease, background .15s ease;
  }
  .day-dot.hit { background: var(--ws-accent); transform: scale(1.25); }
  .day-dot.now { box-shadow: 0 0 0 2px color-mix(in srgb, var(--ws-regen) 40%, transparent); background: var(--ws-regen); transform: scale(1.35); }
  .day-dot.today:not(.hit):not(.now) { background: color-mix(in srgb, var(--primary-text-color) 28%, transparent); }
  .strip-ax { display: flex; justify-content: space-between; font-size: 10px; color: var(--secondary-text-color); margin-top: 6px; }

  /* Water filters and reverse osmosis: a row per filter by life left, the banner of the one to change */
  .frow { display: flex; align-items: center; gap: 10px; padding: 6px 0; }
  .frow.clickable { cursor: pointer; }
  .fpas { width: 28px; height: 28px; flex: none; border-radius: 50%; display: grid; place-items: center;
          color: color-mix(in srgb, var(--c) 80%, var(--primary-text-color)); background: color-mix(in srgb, var(--c) 14%, transparent); }
  .fpas .icon, .fpas ha-icon { width: 16px; height: 16px; --mdc-icon-size: 16px; }
  .fbody { flex: 1; min-width: 0; }
  .ftop { display: flex; justify-content: space-between; gap: 8px; font-size: 12.5px; margin-bottom: 4px; }
  .fname { font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .fpct { font-weight: 700; color: color-mix(in srgb, var(--c) 82%, var(--primary-text-color)); flex: none; }
  .fbar { height: 6px; border-radius: 3px; background: var(--ws-track); overflow: hidden; }
  .fbar span { display: block; height: 100%; border-radius: 3px; background: var(--c); }
  .fnote { font-size: 11px; color: var(--secondary-text-color); margin-top: 3px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .fbanner { --c: var(--ws-crit); display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: 10px;
             background: color-mix(in srgb, var(--c) 9%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 35%, transparent); }
  .fbanner .fpas { width: 32px; height: 32px; }
  .fbt { font-size: 13px; font-weight: 600; }
  .fbs { font-size: 12px; color: color-mix(in srgb, var(--c) 78%, var(--primary-text-color)); }
  .fhead { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin: 4px 2px 8px; font-size: 12px; color: var(--secondary-text-color); }
  .fsect { font-size: 11px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; }
  .fsec .frow { padding: 0 2px; }
  .fsec .frow + .frow { margin-top: 12px; }
  .tile.good .val { color: color-mix(in srgb, var(--ws-ok) 85%, var(--primary-text-color)); }

  /* Actions (ha-* charter: outline pill buttons, never solid fill) */
  .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .btn {
    font: inherit; font-size: 13px; font-weight: 600; line-height: 16px; padding: 7px 14px; border-radius: 18px; cursor: pointer;
    box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    border: 1px solid color-mix(in srgb, var(--primary-text-color, #212121) 18%, transparent);
    background: transparent; color: var(--primary-text-color); transition: background .15s ease, border-color .15s ease;
  }
  .btn .icon { width: 16px; height: 16px; }
  .btn:hover { background: color-mix(in srgb, var(--ws-accent) 10%, transparent); border-color: color-mix(in srgb, var(--ws-accent) 48%, transparent); }
  .btn.primary {
    flex: 1 1 140px;
    border-color: color-mix(in srgb, var(--ws-accent) 62%, transparent);
    background: color-mix(in srgb, var(--ws-accent) 8%, transparent);
    color: color-mix(in srgb, var(--ws-accent) 65%, var(--primary-text-color));
  }
  .btn.primary:hover { background: color-mix(in srgb, var(--ws-accent) 16%, transparent); border-color: var(--ws-accent); }
  .btn.sm { padding: 4px 10px; font-size: 12px; }

  /* Inline refill drawer & undo bar */
  .refill-box, .bar-msg {
    display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border-radius: 10px; font-size: 12px;
    background: color-mix(in srgb, var(--ws-accent) 8%, var(--ws-tile));
    border: 1px solid color-mix(in srgb, var(--ws-accent) 32%, transparent);
  }
  .bar-msg { flex-direction: row; align-items: center; justify-content: space-between; }
  .bar-msg .btns { display: flex; gap: 6px; flex: none; }
  .refill-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-weight: 600; }
  .refill-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
  .qstep { display: inline-flex; align-items: center; gap: 6px; }
  .qstep .qval { min-width: 64px; text-align: center; font-size: 13px; font-weight: 700; }
  .qbtn {
    width: 28px; height: 28px; border-radius: 8px; border: 1px solid var(--divider-color, rgba(127,127,127,.3));
    background: transparent; color: var(--primary-text-color); font: inherit; font-weight: 700; cursor: pointer; display: grid; place-items: center; padding: 0;
  }
  .qbtn:hover { border-color: var(--ws-accent); background: color-mix(in srgb, var(--ws-accent) 10%, transparent); }
  .refill-presets { display: flex; gap: 6px; flex-wrap: wrap; }
  .refill-acts { display: flex; justify-content: flex-end; gap: 6px; }

  /* Mini card (compact home row + ring gauge + refill + zoom) */
  .mini-row { display: flex; align-items: center; gap: 10px; padding: 10px 12px; min-width: 0; }
  .ring-wrap { position: relative; width: 40px; height: 40px; flex: none; display: grid; place-items: center; }
  .ring-wrap.clickable { cursor: pointer; }
  .ring-svg { transform: rotate(-90deg); display: block; }
  .ring-track { fill: none; stroke: var(--ws-track); stroke-width: 4; }
  .ring-val { fill: none; stroke: var(--c); stroke-width: 4; stroke-linecap: round; transition: stroke-dasharray .3s ease; }
  .ring-pct { position: absolute; font-size: 10px; font-weight: 700; }
  .mini-info { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .mini-top { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .mini-name { font-size: 14px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mini-sub { font-size: 12px; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mini-acts { display: flex; align-items: center; gap: 6px; flex: none; }
  .mini-acts .btn.primary { flex: none; }
  .mini-acts .rbtn { position: static; width: 32px; height: 32px; flex: none; }
  .mini-extra { padding: 0 12px 10px; }

  /* Zoom overlay when mini card expands */
  .stack { display: grid; grid-template-rows: minmax(0, 1fr); }
  .stack > * { grid-area: 1 / 1; min-width: 0; }
  .veil { position: relative; background: color-mix(in srgb, var(--card-background-color, #fff) 55%, transparent); z-index: 2; }
  .popup { position: relative; align-self: start; z-index: 3; background: var(--card-background-color, #fff); border-radius: 12px; box-shadow: 0 8px 28px rgba(0,0,0,.18); overflow: hidden; }
`;
