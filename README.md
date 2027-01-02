# ha-water-softener-card

<!-- ha-marketplace:exclude-start -->
[![Marketplace](https://img.shields.io/badge/Marketplace-Custom-41BDF5.svg)](https://www.home-assistant.io/integrations/marketplace/)
[![HACS Validation](https://github.com/juju35/ha-water-softener-card/actions/workflows/hacs.yml/badge.svg)](https://github.com/juju35/ha-water-softener-card/actions/workflows/hacs.yml)
[![Validate](https://github.com/juju35/ha-water-softener-card/actions/workflows/validate.yml/badge.svg)](https://github.com/juju35/ha-water-softener-card/actions/workflows/validate.yml)
[![Lint](https://github.com/juju35/ha-water-softener-card/actions/workflows/lint.yml/badge.svg)](https://github.com/juju35/ha-water-softener-card/actions/workflows/lint.yml)
[![Release](https://img.shields.io/github/v/release/juju35/ha-water-softener-card)](https://github.com/juju35/ha-water-softener-card/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/juju35/ha-water-softener-card/blob/main/LICENSE)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/julienstep9)
<!-- ha-marketplace:exclude-end -->

<p align="center"><img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/images/icon.svg" alt="Water Softener Card" width="120"></p>

<p align="center">💛 <b>Free and open source.</b> Support my work with a coffee or a <a href="https://github.com/juju35/ha-water-softener-card">star on GitHub ⭐</a><br>
<a href="https://buymeacoffee.com/julienstep9"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="36"></a></p>

Illustrated Lovelace cards for Home Assistant to track a **water softener** — even non-connected ones monitored with a smart plug and salt helpers: a stylized brine tank with a salt bed that empties as salt is consumed, salt autonomy and next refill date, last regeneration and average interval, treated water and regeneration count, a 30-day regeneration strip, live regeneration animation, and a one-tap refill drawer.

The cards work both with your own template sensors **and autonomously** from Home Assistant history — give them a smart plug's `power` sensor (or `regeneration_active` / `regenerations`) and a salt helper (`salt_weight` or `salt_level`), and they derive the 30-day regeneration strip, last regeneration, average interval and salt autonomy automatically.

[![Open your Home Assistant instance and open a repository inside the Marketplace.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=juju35&repository=ha-water-softener-card&category=plugin)

| Card | Type | What it shows |
|---|---|---|
| [Water Softener](#water-softener) | `custom:water-softener-card` | Illustrated resin column & brine tank header, salt level & weight, autonomy, last regeneration & average interval, treated water, 30-day strip and refill drawer. |
| [Water Softener mini](#water-softener-mini) | `custom:water-softener-mini-card` | Two lines with a circular salt ring, last regeneration, quick refill button and a zoom button to open the full card in place. |

| Water Softener Card | Water Softener Mini Card |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/card.png" alt="water softener card" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/mini-card.png" alt="water softener mini card" width="380"><br><img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/mini-card-zoom.png" alt="water softener mini card expanded" width="400"> |

## Features

- Two cards: **Water Softener** (`custom:water-softener-card`) and **Water Softener mini** (`custom:water-softener-mini-card`), the mini card opening the full card in place
- **Illustrated 90 px header**, set in a tiled basement (bags of salt, a glass of water, the water pipe, where water runs during a regeneration): a resin cylinder with valve head and a brine tank whose crystalline salt bed empties proportionally to the remaining salt level; the scene follows Home Assistant's light and dark themes (`illustration_theme` forces day or night), and tapping the gauge opens Home Assistant's `more-info` dialog for the salt entity
- **Salt stock & autonomy**: percentage (`%`) and remaining weight (`kg`), autonomy in days and estimated next refill date, highlighted in amber (`warning`, 30 % by default) or red (`critical`, 15 % by default) when low
- **Regenerations & treated water**: last regeneration relative time (`Today`, `Yesterday`, `2 d ago`), average interval between regenerations, treated water (`L` or `m³`) with optional period label (`since_regen`, `today`, `total`), regeneration count, and graceful partial-data handling (keeping local/Bluetooth salt stock visible while flagging unavailable cloud metrics without displaying `0 L` or stale values)
- **Optional water, quality & efficiency metrics** (hidden unless configured): pre-calculated water totals (`water_today`, `water_7d`, `water_30d`), 14-day daily water bar chart, inlet/outlet hardness (`hardness_in`, `hardness_out`), water pressure (`pressure`), and salt consumption (`kg/m³`, excluding refills and shown only when complete with positive volume)
- **Live state & alerts**: **Regenerating** animation (flowing droplets in the resin column and pulsing valve indicator driven by `regeneration_active` or smart-plug `power` above `power_threshold`), **Regen overdue**, **Low salt** and **Salt critical**
- **Water filters and reverse osmosis** (hidden unless configured): the cartridges beside the softener (`filters`, YAML only) ranked by the life they have left — from the litres they filtered against their capacity and from the date they were fitted, whichever ends first — with the estimated date to change each one, the cartridges drawn beside the softener in the header (the one to change in red, the reverse osmosis reservoir too), a red banner and a « Change 1 filter » pill when one is due, and a **filter changed** button that also zeroes a resettable flow meter; and the reverse osmosis unit's water produced, TDS before and after and the share removed (`ro_produced`, `tds_in`, `tds_out`)
- **Filter-only mode**: with `filters` and no softener entity, the card is about the filters: the cartridge under the sink in the header, the life left, the date to change it, the litres filtered and the cartridges in stock
- **30-day regeneration strip**: dot-matrix timeline showing every regeneration day over the past 30 days
- **Autonomous history mode**: leave `autonomy`, `next_refill`, `last_regeneration` and `avg_interval` unset — the cards derive them directly from Home Assistant history
- **One-tap "I refilled" action**: opens an inline kg/bag selector (`+1 bag`, `+2 bags`, `- / + 5 kg`) and calls a configurable `refill_action` script/button (passing `kg` and `bags` variables) or updates `salt_weight` / `salt_level` `input_number` directly with a 5-second **Undo** bar
- **Visual editor with device auto-detection**: select a smart plug or softener device to auto-fill its matching entities (`power`, `water`, `salt_level`, `salt_weight`, `regeneration_active`, etc.)
- Compact mode (`compact: true` or `water-softener-mini-card`), light and dark themes, 22 languages (see [Translations](#translations)), single bundle with no external dependency

## Supported integrations

The cards work with any standard Home Assistant entities, helpers and smart plugs:

| Integration | What the cards use |
|---|---|
| [Input number](https://www.home-assistant.io/integrations/input_number/) (built in) | Remaining salt (`salt_weight` in kg or `salt_level` in %) — read and updated directly by the refill drawer and 5-second undo when `refill_action` is omitted |
| [Script](https://www.home-assistant.io/integrations/script/) / [Input button](https://www.home-assistant.io/integrations/input_button/) / [Button](https://www.home-assistant.io/integrations/button/) (built in) | Optional `refill_action` called when confirming a salt refill (receives `kg` and `bags` variables for scripts), and each water filter's `action` (scripts receive `filter`) |
| [Sensor](https://www.home-assistant.io/integrations/sensor/) / [Binary sensor](https://www.home-assistant.io/integrations/binary_sensor/) / [Counter](https://www.home-assistant.io/integrations/counter/) (built in) | Smart-plug `power` (valve motor detection), `water`, `salt_level`, `autonomy`, `next_refill`, `regenerations`, `regeneration_active`, `regeneration_overdue` |
| [Input datetime](https://www.home-assistant.io/integrations/input_datetime/) (built in) | Optional fitting date of each water filter (`filters[].installed`), set to today by **filter changed** |
| [Input number](https://www.home-assistant.io/integrations/input_number/) / [Counter](https://www.home-assistant.io/integrations/counter/) (built in) | Optional capacity, lifetime, thresholds and cartridges in stock of each water filter |
| [Counter](https://www.home-assistant.io/integrations/counter/) / [Utility meter](https://www.home-assistant.io/integrations/utility_meter/) (built in) | Optional litres filtered by each water filter (`filters[].flow`), reset to zero by **filter changed** |
| [History](https://www.home-assistant.io/integrations/history/) / [Recorder](https://www.home-assistant.io/integrations/recorder/) (built in) | 30-day history of `regeneration_active`, `regenerations`, `power` and `salt_weight` / `salt_level` for the 30-day strip, average interval and autonomous autonomy |

## Prerequisites

Home Assistant 2024.8 or later, at least one salt or softener entity (`salt_level`, `salt_weight`, `power`, `water` or `regeneration_active`) or one water filter (`filters`), and the built-in [Recorder](https://www.home-assistant.io/integrations/recorder/) / [History](https://www.home-assistant.io/integrations/history/) integration for the 30-day regeneration strip and autonomous calculations.

<!-- ha-marketplace:exclude-start -->
## Installation

### Via the Marketplace (recommended)

Click the button below to add the repository directly:

[![Add to the Marketplace](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=juju35&repository=ha-water-softener-card&category=plugin)

Then click **Install**, and reload your browser when the Marketplace asks you to.

Or manually:

1. Open **Settings → Marketplace → Add from link** (top right; this needs a GitHub account connected)
2. Add `https://github.com/juju35/ha-water-softener-card` — Type: **Dashboard**
3. Open **Water Softener Card** and click **Install**
4. Clear your browser cache and refresh

The Marketplace registers `/local/community/ha-water-softener-card/water-softener-card.js` for you.

### Manual

1. Download `water-softener-card.js` and the `water-softener-card.i18n.*.js` translation files from the [latest release](https://github.com/juju35/ha-water-softener-card/releases/latest)
2. Copy them all to `/config/www/` (without the translation files, the cards show in English)
3. Go to **Settings → Dashboards → Resources** → Add resource:
   - URL: `/local/water-softener-card.js`
   - Type: **JavaScript Module**
4. Clear your browser cache and refresh
<!-- ha-marketplace:exclude-end -->

## Configuration

Every option but `filters` (YAML only) is available in the visual editor, including device entity auto-detection. The mini card exposes the same options because its zoom view opens the full card.

```yaml
# Minimal (autonomous mode: 30-day strip, last regen and autonomy derived from history)
type: custom:water-softener-card
name: Water softener
salt_weight: input_number.softener_salt_kg
power: sensor.softener_plug_power
bag_size: 25
```

```yaml
# Full example (with dedicated sensors and refill script)
type: custom:water-softener-card
name: Water softener
salt_level: sensor.softener_salt_level
salt_weight: input_number.softener_salt_kg
autonomy: sensor.softener_autonomy_days
next_refill: sensor.softener_next_refill
regenerations: counter.softener_regenerations
regeneration_active: binary_sensor.softener_regenerating
regeneration_overdue: binary_sensor.softener_regeneration_overdue
water: sensor.softener_water
power: sensor.softener_plug_power
refill_action:
  action: script.softener_refill
bag_size: 25
thresholds:
  warning: 30
  critical: 15
```

### Water Softener

| Option | Default | Description |
|---|---|---|
| `name` | `"Water softener"` | Both: card title |
| `salt_level` | Auto from `salt_weight` | Both: `sensor` or `input_number` for salt level (%) |
| `salt_weight` | — | Both: `input_number` or `sensor` for remaining salt weight (kg) |
| `salt_source` | `measured` | Both: what the salt entities are worth: `measured` (weighed or gauged in the tank), `estimated`, or `declared` (typed in, then counted down by the device, like a BWT over Bluetooth). With the last two, a reserve at or under the `critical` threshold says *Check the salt* instead of *Out of salt* |
| `salt_alarm` | — | Both: `binary_sensor` or `input_boolean` of the softener's own salt alarm: a tile of its own, and *Salt alarm* in red when on, whatever the reserve says |
| `salt_updated` | the salt sensor's last report | Both: entity holding the date of the last reliable salt reading (`sensor` or `input_datetime`), when the salt comes from another source than the rest. Used with `salt_max_age` |
| `salt_max_age` | — (no limit) | Both: how long a salt reading is worth, in seconds, as `HH:MM:SS` or as `days: 2`. Older, or without a date in `salt_updated`, the reserve is greyed as *Salt to confirm* with the date of the last reading, and no autonomy is worked out from it. An active `salt_alarm` still comes first |
| `salt_valid` | — | Both: `binary_sensor` telling whether the salt reading is valid. `on`: it is, a zero included. Anything else (`off`, unavailable, unknown, missing): the reserve is *To check*, without its figure nor a low salt alert, and it is left out of the autonomy. It comes before *Salt to confirm*; an active `salt_alarm` comes first |
| `capacity_kg` | `input_number` max or `50` | Both: brine tank capacity (kg), used to derive `%` and update `salt_level` on refill. A reserve above it is pointed out: *Check the salt*, the weight instead of 100 %, and *Tank: 42 kg max* on its tile |
| `bag_size` | `25` | Both: bag weight in kg for the refill drawer presets |
| `autonomy` | Auto from history | Both: remaining autonomy sensor (days) |
| `next_refill` | Auto from autonomy | Both: next refill date sensor |
| `regenerations` | Auto from 30d history | Both: total regenerations `counter` or `sensor` |
| `regeneration_active` | Auto from `power` | Both: `binary_sensor` / `input_boolean` indicating active regeneration |
| `regeneration_overdue` | — | Both: `binary_sensor` indicating overdue regeneration |
| `last_regeneration` | Auto from history | Both: optional explicit last regeneration timestamp/date sensor |
| `avg_interval` | Auto from history | Both: optional explicit average interval between regenerations (days) |
| `overdue_days` | — | Both: mark regeneration overdue if last regeneration exceeds this many days |
| `water` | — | Both: treated water sensor (`L` or `m³`) |
| `water_period` | — | Both: period represented by `water` (`since_regen`, `today`, or `total` cumulative index) |
| `water_today` | — | Both: optional pre-calculated treated water today sensor |
| `water_7d` | — | Both: optional pre-calculated treated water over 7 days sensor |
| `water_30d` | — | Both: optional pre-calculated treated water over 30 days sensor |
| `show_water_chart` | `true` | Both: show the 14-day daily water bar chart when `water_today` or `water_period: today`/`total` has history |
| `hardness_in` | — | Both: optional inlet water hardness sensor (displayed with its unit) |
| `hardness_out` | — | Both: optional outlet water hardness sensor (displayed with its unit) |
| `pressure` | — | Both: optional water pressure sensor (displayed with its unit) |
| `salt_consumption` | Auto when complete | Both: optional explicit salt consumption sensor (`kg/m³`); otherwise derived from complete salt & volume data excluding refills |
| `filters` | — | Both, **YAML only**: the water filters beside the softener, see [Water filters](#water-filters) |
| `ro_produced` | — | Both: optional reverse osmosis water produced sensor (displayed with its unit) |
| `tds_in` | — | Both: optional TDS sensor before the reverse osmosis unit (ppm) |
| `tds_out` | — | Both: optional TDS sensor after it (ppm); with `tds_in`, the share removed is shown |
| `power` | — | Both: smart plug power sensor (W) to detect regenerations and drive the animation |
| `power_threshold` | `5` | Both: power threshold (W) above which a smart-plug cycle counts as regenerating |
| `refill_action` | Update helpers directly | Both: action or script/button called on refill (`{ action: script.softener_refill }`; scripts receive `kg` and `bags` variables) |
| `thresholds` | `30` / `15` | Both: `{ warning: 30, critical: 15 }` salt % thresholds |
| `icon` | Water droplet | Both: custom MDI icon (e.g. `mdi:water-sync`) |
| `show_history` | `true` | Both: show the 30-day regeneration dot-strip timeline |
| `animations` | `true` | Both: animate water droplets and valve indicator during regeneration. `false` stops everything that moves in this card, its transitions too |
| `compact` | `false` | Full card: hide the 30-day strip for a shorter card |
| `illustration_theme` | `auto` | Both: `auto` (follow Home Assistant's theme), `day` or `night` |
| `language` | Home Assistant's | Both: override the card language (22 languages) |

### Water filters

Each entry of `filters` is one cartridge; give it a capacity and its litres, a lifetime and its fitting date, or both (the first to run out wins), or a life sensor:

```yaml
filters:
  - type: sediment            # sediment, carbon, membrane, remineralizer, uv or other
    capacity_l: 2000          # litres it filters before it must be changed
    flow: sensor.sediment_filter_litres   # litres filtered since it was fitted (L, m³ or gal)
    months: 6                 # and at the latest after 6 months
    installed: input_datetime.sediment_filter_installed
  - type: carbon
    name: Carbon block
    months: 6
    installed: "2025-11-10"
    action: script.carbon_filter_changed
  - type: membrane
    life: sensor.ro_membrane_life   # a sensor in % wins over the rest
```

| Key | Description |
|---|---|
| `type` | `sediment`, `carbon`, `membrane`, `remineralizer`, `uv` or `other`: its icon and default name |
| `name` | Its name (default: from its type) |
| `capacity_l` | The litres it filters before it must be changed: a number or an entity (`L`, `m³` or `gal`) |
| `flow` | A sensor, counter or number: the litres it filtered since it was fitted (`L`, `m³` or `gal`); a `counter` or a `utility_meter` sensor is reset to zero by **filter changed** |
| `days` | Its lifetime in days: a number or an entity |
| `months` | The same in months, without `days` |
| `installed` | The day it was fitted: `"YYYY-MM-DD"`, an `input_datetime` or a date sensor (read in Home Assistant's time zone) |
| `life` | A sensor of the life left in %, used instead of the above |
| `action` | Run by **filter changed**: a `button` / `input_button` (pressed) or a `script` (run with the `filter` variable, its name) |
| `stock` | The cartridges left: a number, an `input_number` or a `counter`. **Filter changed** takes one off, unless there is an `action`, which does it itself |
| `thresholds` | When it is soon to change and to change, in place of the usual ones: `soon_days` and `due_days` (days left), `soon_life` and `due_life` (% left), each a number or an entity. Only those given count; the end of its life always does |
| `icon` | A custom MDI icon |

**Without a softener**, `filters` alone turns the card into a filter card: no salt nor regeneration, the cartridge under the sink, and the figures of the first filter to change. The water, pressure and reverse osmosis entities can stay; any entity of the softener (salt, regenerations, hardness, `power`) brings the softener back.

```yaml
type: custom:water-softener-card
name: Drinking water
filters:
  - type: carbon
    name: Sink cartridge
    capacity_l: input_number.sink_filter_capacity
    days: 120
    flow: sensor.sink_filter_litres
    installed: input_datetime.sink_filter_installed
    stock: input_number.sink_filter_stock
    thresholds:
      soon_days: 15
```

A filter is **to change** (red, the banner at the top of the card, its cartridge red in the header and « Change 1 filter » in the header pill while the softener itself is fine) at 15 % of life or less, or once its date is reached; **soon** (amber, with its estimated date) at 50 % or less, or within 30 days. **Filter changed** shows the new cartridge at once and can be undone for 5 seconds; it is saved after that, or when the page is left. It shows for the first filter due or soon: when its `flow` is a `counter` (`counter.reset`) or a `utility_meter` sensor (`utility_meter.reset`), it goes back to zero; any other flow sensor is left as it is. Then the button runs its `action`, or else sets its `installed` `input_datetime` to today. The header draws one cartridge per filter (up to 4) and the reverse osmosis reservoir when one of `ro_produced`, `tds_in`, `tds_out` is set; on cards narrower than 400 px the scene fades behind the title. The water produced shows its utility meter cycle (« this week ») when it has one.

### Water Softener mini

`custom:water-softener-mini-card` accepts all options above plus:

| Option | Default | Description |
|---|---|---|
| `zoom` | `true` | Show the expand button in the top right to open the full card in place |

## Screenshots

### Animations

| State | Light | Dark |
|---|---|---|
| Active regeneration — flowing droplets and pulsing indicator | <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/regen.gif" alt="regeneration animation" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/regen-dark.gif" alt="regeneration animation, dark" width="400"> |

### Water Softener

| Light | Dark |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/card.png" alt="water softener card" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/card-dark.png" alt="water softener card, dark" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/card-warn.png" alt="water softener card warning" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/card-warn-dark.png" alt="water softener card warning, dark" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/card-crit.png" alt="water softener card critical" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/card-crit-dark.png" alt="water softener card critical, dark" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/card-declared.png" alt="declared salt reserve with a salt alarm" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/card-declared-dark.png" alt="declared salt reserve with a salt alarm, dark" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/card-confirm.png" alt="salt reserve read too long ago" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/card-confirm-dark.png" alt="salt reserve read too long ago, dark" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/card-regen.png" alt="water softener card regenerating" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/card-regen-dark.png" alt="water softener card regenerating, dark" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/card-filters.png" alt="water softener card with its filters and reverse osmosis" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/card-filters-dark.png" alt="water softener card with its filters and reverse osmosis, dark" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/card-narrow.png" alt="narrow card" width="240"> | <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/card-narrow-dark.png" alt="narrow card, dark" width="240"> |

### Filter-only mode

| Light | Dark |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/filter-only.png" alt="water filter card without a softener" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/filter-only-dark.png" alt="water filter card without a softener, dark" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/filter-only-soon.png" alt="water filter soon to change, no cartridge in stock" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/filter-only-soon-dark.png" alt="water filter soon to change, no cartridge in stock, dark" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/filter-only-mini.png" alt="water filter mini card" width="380"> | <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/filter-only-mini-dark.png" alt="water filter mini card, dark" width="380"> |

### Water Softener mini

| Light | Dark |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/mini-card.png" alt="mini card" width="380"> | <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/mini-card-dark.png" alt="mini card, dark" width="380"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/mini-card-zoom.png" alt="mini card expanded" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-water-softener-card/main/screenshots/mini-card-zoom-dark.png" alt="mini card expanded, dark" width="400"> |

## How it works

- **Regeneration detection**: reads `regeneration_active` directly, or detects smart-plug valve motor activity whenever `power` ≥ `power_threshold` (default `5 W`). Over the last 30 days (`history/history_during_period`, cached 5 minutes), rising events from `regeneration_active`, increments of `regenerations`, or `power` spikes (merged within 2 hours per cycle) populate the 30-day dot-strip timeline, last regeneration age, and average interval.
- **Salt & autonomy**: reads `salt_level` and `salt_weight` (deriving one from the other via `capacity_kg` when needed). If `autonomy` and `next_refill` are omitted, the card derives daily salt consumption from decreases in `salt_weight` / `salt_level` history (ignoring refills) to estimate remaining days and next refill date.
- **Salt unknown**: when neither the reserve nor `salt_alarm` answers, the status is *Salt unknown*, even if the water is still counted
- **Salt to confirm**: 0 kg read just now and 0 kg kept for days are not the same. With `salt_max_age`, an old reading no longer says *Out of salt*, only that it is to confirm
- **To check**: a gateway may publish a fresh zero when it failed to read the tank. With `salt_valid`, only a reading confirmed by that sensor counts, in the history too (readings older than the sensor's own history are kept)
- **Filters**: each filter's life left is the lower of `1 − flow / capacity_l` and `1 − days since installed / days` (`days`, else `months × 30.44`); its end date is the earlier of `installed` plus that lifetime and today plus the litres left at its average rate since it was fitted. Days are calendar days in Home Assistant's time zone.
- **Refill & more-info**: tapping the brine tank illustration, header badge or salt tile opens Home Assistant's `more-info` dialog for the salt entity. Tapping **I refilled** opens the inline kg/bag selector; confirming either calls `refill_action` (passing `{ kg, bags }` to scripts) or updates writable `input_number` helpers directly with a 5-second undo bar.

## Development

```bash
npm install
npm run build        # bundles src/ into dist/water-softener-card.js (+ one translation file per language)
npm run check        # builds and checks the card (run in CI)
npm test             # unit tests (node --test)
npm run screenshots  # renders the cards (and GIF animations, needs ffmpeg) with mock data into screenshots/
```

The source is split into ES modules under `src/` (entry `src/index.js`); `npm run build` assembles them (`scripts/bundle.mjs`) into the single file the Marketplace serves.

`dist/` is not committed: `npm run build` creates it locally, CI builds it on every push, and the release workflow attaches the built files to the release, which is where the Marketplace installs it from. The screenshots are rendered by the **Screenshots** workflow on pull requests and committed to the pull request's branch as `juju35-screenshots[bot]`: do not edit or commit them by hand.

### Releasing

1. Bump `version` in `package.json` (and `package-lock.json`, with `npm install`)
2. Add a `## <version>` section at the top of [CHANGELOG.md](https://github.com/juju35/ha-water-softener-card/blob/main/CHANGELOG.md)
3. Merge to `main`, then run the **Release** workflow by hand (`gh workflow run release.yml`): it builds the card, creates the tag and the GitHub release with the changelog sections as notes, and attaches `water-softener-card.js` and its translation files

## Translations

The cards auto-detect the language from your Home Assistant settings: the full locale when translated (`sr-Latn`), otherwise its base language (`fr-FR` → `fr`, `pt-BR` → `pt`, European Portuguese), otherwise English. Currently supported:

| Language | Code |
|---|---|
| English | `en` |
| Français | `fr` |
| Deutsch | `de` |
| Español | `es` |
| Српски | `sr` |
| Srpski (latinica) | `sr-Latn` |
| Italiano | `it` |
| Nederlands | `nl` |
| Português (European; also used for `pt-BR`) | `pt` |
| Polski | `pl` |
| Română | `ro` |
| Dansk | `da` |
| Svenska | `sv` |
| Български | `bg` |
| Русский | `ru` |
| Українська | `uk` |
| Magyar | `hu` |
| Slovenčina | `sk` |
| Čeština | `cs` |
| Slovenščina | `sl` |
| Latviešu | `lv` |
| Ελληνικά | `el` |

To force a specific language:

```yaml
type: custom:water-softener-card
salt_weight: input_number.softener_salt_kg
language: fr
```

Contributions for additional languages are welcome!

## Credits

Icons from [Material Design Icons](https://pictogrammers.com/library/mdi/).

## License

[MIT](https://github.com/juju35/ha-water-softener-card/blob/main/LICENSE)

## Support

If you find this project useful, you can support its development:

<a href="https://buymeacoffee.com/julienstep9"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="50"></a>
