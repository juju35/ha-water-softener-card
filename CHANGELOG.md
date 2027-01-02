# Changelog

## 1.7.0 - 2027-01-02

### Features
- **Validity of the salt reading**: with `salt_valid`, a `binary_sensor`, a reserve that it does not confirm is shown as *To check*, in place of its figure and of *Out of salt* or *Low salt*, and is left out of the autonomy. A confirmed zero stays *Out of salt*, and an active salt alarm still comes first. On both cards and in the visual editor (#21).

## 1.6.2 - 2027-01-01

### Fixes
- **`animations: false`** stops everything that moves in the card: its transitions too, and what still moved outside the illustrated header. Its states and its buttons stay.

## 1.6.1 - 2027-01-01

### Fixes
- **Header icon**: the card now shows a Material Design icon, as on the other cards.

## 1.6.0 - 2027-01-01

### Features
- **Age of the salt reading**: with `salt_max_age`, a reserve read too long ago is shown as *Salt to confirm*, with the date of the last reading, in place of *Out of salt* or *Low salt*; no autonomy is worked out from it. `salt_updated` takes the date from another entity. An active salt alarm still comes first. On both cards and in the visual editor (#21).

### Performance
- The JavaScript files of the release are minified: they are about a quarter smaller, so dashboards download and read them faster. Nothing else changes.

## 1.5.2 - 2026-12-30

### Fixes
- A reserve above `capacity_kg` no longer reads *Ready* and 100 % in the header, nor 100 % on the mini card: both say *Check the salt* and show the weight (#2).

## 1.5.1 - 2026-12-29

### Fixes
- **Salt unknown** instead of *Ready* when neither the salt reserve nor the salt alarm answers, while the water is still counted (#2).
- A reserve above `capacity_kg` is pointed out: the tile shows the weight and what the tank holds (*51 kg*, *Tank: 42 kg max*), no longer 100 % (#2).

## 1.5.0 - 2026-12-28

### Features
- **`salt_source`**: tell whether the salt reserve is `measured`, `estimated` or `declared`. A declared reserve down to zero says *Check the salt*, no longer that the tank is empty (#2).
- **`salt_alarm`**: the softener's own salt alarm, with a tile of its own, apart from the reserve (#2).
- The tiles without an entity nor a figure (autonomy, last regeneration…) are left out (#2).

## 1.4.0 - 2026-12-28

### Features
- **Filter-only mode**: with `filters` and no softener entity, both cards are about the filters, with the cartridge under the sink in the header, the life left, the date to change it, the litres filtered and the stock (#12).
- Filters: `days`, and entities for `capacity_l`, `days` and `months` (#12).
- Filters: `thresholds` (`soon_days`, `soon_life`, `due_days`, `due_life`) and `stock`, with a warning when no cartridge is left (#12).
- **Filter changed** can be undone for 5 seconds, and is saved after that (#12).

## 1.3.0 - 2026-12-22

### Features
- The illustrated header moves from a bare wall to a tiled basement: bags of salt, a glass of clear water on a stool, the water pipe along the ceiling down to the softener. The softener, its salt level, its filters and the reverse osmosis reservoir keep their drawing; water runs in the pipe during a regeneration.
- The basement fades in right of the text, so a long title stays readable.
- The status pill takes its own line under the subtitle when it would cover the basement.

## 1.2.0 - 2026-12-20

### Features
- **Water filters and reverse osmosis**: a `filters` list (YAML only) for the cartridges beside the softener — sediment, carbon, RO membrane, remineraliser, UV or other — each ranked by the life it has left, from the litres it filtered against its `capacity_l` (`flow`) and from the day it was fitted against its lifetime (`installed`, `months`), whichever ends first, or from a `life` sensor, with the estimated day to change it; the cartridges drawn beside the softener in the header (the one to change in red) with the reverse osmosis reservoir; a red banner at the top of the card and a « Change 1 filter » pill when one is due, its name on the mini card, and a **filter changed** button that zeroes its `flow` when it is a `counter` or a `utility_meter`, then runs its `action` or sets its `input_datetime` to today. Optional reverse osmosis tiles: water produced (with its utility meter cycle), TDS before and after and the share removed (`ro_produced`, `tds_in`, `tds_out`, also in the visual editor). Days are counted in Home Assistant's time zone.

## 1.1.0 - 2026-12-18

### Features
- **Treated water period & partial data handling**: added `water_period` (`since_regen`, `today`, `total`) to label what `water` measures; when any configured entity (such as a cloud `water` sensor) goes `unavailable`, the card preserves local/Bluetooth salt data and flags the missing tile as `Unavailable` (`—`) without showing `0 L` or stale values (#2).
- **Optional water totals, quality & salt efficiency**: added optional `water_today`, `water_7d`, `water_30d`, 14-day daily water bar chart (`show_water_chart`), `hardness_in`, `hardness_out`, `pressure`, and `salt_consumption` (`kg/m³`, or auto-derived excluding refills only when measurements are complete and volume is positive); unconfigured sections stay hidden (#2).

## 1.0.0 - 2026-12-17

### Features

- First release: the **Water Softener Card** (`custom:water-softener-card`) and **Water Softener Mini Card** (`custom:water-softener-mini-card`)
- Illustrated 90 px header showing a resin cylinder with valve head and a brine tank whose crystalline salt bed empties proportionally to the remaining level, adapting to day and night themes
- Full water softener tracking: salt level (%) and weight (kg), autonomy in days, estimated next refill date, last regeneration relative time and average interval, treated water (L / m³) and regeneration count
- Live status & alerts: active **Regenerating** animation (flowing droplets + pulsing indicator driven by `regeneration_active` or smart-plug `power` threshold), **Low salt** / **Salt critical**, and **Regen overdue**
- 30-day regeneration dot-strip timeline showing each regeneration day over the past month
- Autonomous history analytics: derives 30-day regeneration events, last regeneration, average interval and salt autonomy directly from Home Assistant history (`regeneration_active`, `regenerations`, `power`, `salt_weight`, `salt_level`) when optional sensors are omitted
- One-tap **I refilled** action with inline kg/bag picker (calls a configurable `refill_action` script/button with `kg` and `bags`, or updates `salt_weight` / `salt_level` `input_number` directly with 5-second **Undo**)
- Tap on the illustrated brine tank or salt gauge opens Home Assistant's `more-info` dialog for the salt entity
- Visual editor for both cards with device/smart-plug entity auto-detection, compact mode, 22 languages, zero external runtime dependencies
