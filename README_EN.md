<div align="center">

# 🌐 luci-app-rtl9617c-pon

**Full-Stack ONU Management, BOSA Optical DDMI Telemetry & Dynamic CPU Frequency Scaling LuCI App for Realtek RTL9617C (Taurus)**

[简体中文](README.md) | **English**

[![License: GPL-2.0](https://img.shields.io/badge/License-GPL--2.0-blue.svg)](LICENSE)
[![Target: RTL9617C](https://img.shields.io/badge/Target-RTL9617C%20(Taurus)-brightgreen.svg)](https://github.com/crysister/rtl9617c-packages/blob/main/README_EN.md)
[![i18n: EN / 中文](https://img.shields.io/badge/i18n-English%20%7C%20%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-blueviolet.svg)](#live-screenshots)
[![Themes: Argon / Vantage / Bootstrap](https://img.shields.io/badge/Themes-Argon%20%7C%20Vantage%20%7C%20Bootstrap-orange.svg)](#key-highlights)

*Brings instrument-grade optical DDMI monitoring, hardware forwarding engine visibility, and 6–8 step SoC OPP CPU frequency scaling straight into native LuCI.*

</div>

---

## ✨ Key Highlights

- **🔬 Instrument-Grade BOSA DDMI Telemetry**: Reads A2h optical transceiver registers live with 5-second auto-refresh — RX/TX optical power (dBm), laser bias current (mA), supply voltage (V), optical module temperature (°C), and TX/LOS alarms.
- **🧩 All-in-One ONU Provisioning Suite**: Clean 6-page ONU menu covering Status, Hardware Identity, Line & Authentication (10G EPON Asymmetric / XG-PON + LOID/SN/MAC), Internet setup, IPTV & Multicast, and deep protocol Diagnostics.
- **⚡ Hardware Offload & Silicon Resource Visibility**: Live telemetry for L2/L3 FE hardware flow tables, NAT/FDB utilization, DeepQ buffers, hardware TRNG (`taurus-trng` 256-bit), Baby Jumbo MTU, and PE0/PE1 coprocessor activity.
- **🌡️ SoC Dynamic CPU Frequency & Thermal Control**: Dedicated `System → CPU Frequency` UI supporting `schedutil` / `ondemand` / `performance` / `powersave` / `conservative` / `userspace`, live OPP progress indicator, time-in-state stats, and on-die `cpu-thermal` monitoring.
- **🎨 Native Dark / Light & Mobile Theme Support**: First-class styling for Argon (Dark/Light), Vantage, and Bootstrap with full English and Simplified Chinese translations.

---

## 🖼️ Live Screenshots

### 1. ONU Live Optical Link Status & BOSA DDMI Telemetry
> Live capture on Youhua PT1500-H10 showing 10G EPON (Asymmetric) OLT registration, `-19.43 dBm / 3.44 dBm` optical power, optical calibration status, and `taurus-trng` 256-bit entropy:

<div align="center">
  <img src="docs/images/en/pon-status.png" alt="ONU Live Optical Link & DDMI Telemetry" width="95%" />
</div>

### 2. SoC Real-Time CPU Frequency, Hardware OPP Steps & Thermal Monitor
> Live capture showing quad-core shared clock domain (`400 MHz – 1200 MHz`), active OPP step bar, governor selection, and live `cpu-thermal` readout:

<div align="center">
  <img src="docs/images/en/pon-cpu.png" alt="SoC CPU Frequency & Dynamic Scaling" width="95%" />
</div>

---

## 🧭 Menu Overview

| LuCI Menu Path | Page | Highlights |
| :--- | :--- | :--- |
| `ONU → Status` | Optical & Offload Overview | Active protocol, O5/OAM registration, A2h DDMI telemetry, L2/L3 FE offload, port speeds, PE & TRNG summary |
| `ONU → Hardware Identity` | Hardware Identity | Factory MAC, ITU-T SN, BOSA identity, and calibration verification |
| `ONU → Line & Authentication` | Protocol & LOID Config | Switch between 10G EPON (Asymmetric) / XG-PON and configure LOID / Password / SN |
| `ONU → Internet` | WAN Setup Guide | Simplified bridge / PPPoE and VLAN binding |
| `ONU → IPTV & Multicast` | IPTV & IGMP | VLAN passthrough, IGMP snooping, and hardware multicast integration |
| `ONU → Diagnostics` | Protocol Diagnostics | Inspect raw OAM / OMCI session state, PUC / PDC / LLID tables, and fault counters |
| `System → CPU Frequency` | CPU Scaling & Thermal | Hot-switch 6 CPUFreq governors, min/max OPP bounds, live OPP bar, and SoC temperature |

---

## 🚀 Installation & Build

> [!IMPORTANT]
> **Required Main Tree**: To build **OpenWrt**, you **must** use [**lyq1996/rtl9617c-openwrt**](https://github.com/lyq1996/rtl9617c-openwrt) (`refactor` branch). To build **ImmortalWrt**, use [**crysister/rtl9617c-immortalwrt**](https://github.com/crysister/rtl9617c-immortalwrt). Both trees include the RTL9617C SoC kernel drivers and pre-configure `rtl9617c-packages` (vanilla upstream OpenWrt does not yet include the `rtl9617c` target).

```text
src-git rtl9617c https://github.com/crysister/rtl9617c-packages.git
```

```sh
./scripts/feeds update rtl9617c
./scripts/feeds install -a -p rtl9617c
```

Select `LuCI → Applications → luci-app-rtl9617c-pon` in `make menuconfig` (automatically selects `rtl9617c-pon-control`).

> **Optional LuCI Overview Enhancement**: Select `LuCI → Applications → luci-app-rtl9617c-status-temp` in `make menuconfig` (or install/remove at runtime via `apk`/`opkg`) to show live RTL9617C SoC temperature on LuCI Status → Overview (aligned with ImmortalWrt mainline: automatically deduplicates when `autocore`/`tempinfo` already shows temperature, otherwise inserts a dedicated `Temperature` row without altering `Target Platform`). Zero `feeds/luci` patching, compatible with both OpenWrt and ImmortalWrt.

---

## 🔗 Related Repositories

- 📦 Unified Package Feed: [crysister/rtl9617c-packages](https://github.com/crysister/rtl9617c-packages/blob/main/README_EN.md)
- 📡 Userspace PON Stack: [crysister/rtl9617c-pon-control](https://github.com/crysister/rtl9617c-pon-control/blob/main/README_EN.md)
- ⚙️ PE Coprocessor Dashboard: [crysister/luci-app-rtl9617c-pe](https://github.com/crysister/luci-app-rtl9617c-pe/blob/main/README_EN.md)
- 🚀 Smart Hardware SQM v2: [crysister/luci-app-rtl9617c-qos-v2](https://github.com/crysister/luci-app-rtl9617c-qos-v2/blob/main/README_EN.md)

---

## 📄 License

Licensed under the **GNU General Public License v2.0 (GPL-2.0)** — see [LICENSE](LICENSE) for full details.
