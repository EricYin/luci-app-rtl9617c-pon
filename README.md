<div align="center">

# 🌐 luci-app-rtl9617c-pon

**Realtek RTL9617C (Taurus) 光猫 ONU 全栈管理、光模块 DDMI 遥测与 CPU 动态调频 LuCI 面板**

**简体中文** | [English](README_EN.md)

[![License: GPL-2.0](https://img.shields.io/badge/License-GPL--2.0-blue.svg)](LICENSE)
[![Target: RTL9617C](https://img.shields.io/badge/Target-RTL9617C%20(Taurus)-brightgreen.svg)](https://github.com/crysister/rtl9617c-packages)
[![i18n: 中文 / EN](https://img.shields.io/badge/i18n-简体中文%20%7C%20English-blueviolet.svg)](#界面展示)
[![Themes: Argon / Vantage / Bootstrap](https://img.shields.io/badge/Themes-Argon%20%7C%20Vantage%20%7C%20Bootstrap-orange.svg)](#核心卖点)

*把专业光猫仪表盘、硬件转发引擎透视与 SoC 6–8 档 OPP 动态调频搬进原生 LuCI，无需刷新页面即可实时掌控每一路光信号与硬件流。*

</div>

---

## ✨ 核心卖点

- **🔬 光模块仪表级 DDMI 实时遥测**：直接读取 BOSA A2h 寄存器，实时刷新收/发光功率（dBm）、激光偏置电流（mA）、供电电压（V）、光模块温度（°C）及 TX/LOS 告警，5 秒无感轮询。
- **🧩 一站式 ONU 业务与认证配置**：集成「状态总览」「硬件身份」「线路与认证（LOID / SN / MAC / 协议切换）」「上网配置」「IPTV 与组播」「网络诊断」六大功能页，小白也能轻松完成换猫上线。
- **⚡ 硬件转发与芯片资源透视**：实时查看 L2/L3 FE 硬件流表数、NAT/FDB 槽位使用率、DeepQ 缓冲状态、硬件熵源（`taurus-trng` 256-bit）、网口 MTU / Baby Jumbo 及 PE0/PE1 协处理器协同概况。
- **🌡️ SoC CPU 动态调频与热管理**：内置「系统 → CPU 频率」独立可视化页面，支持 `schedutil` / `ondemand` / `performance` / `powersave` / `conservative` / `userspace` 6 种策略，实时呈现硬件 OPP 档位进度条、频点驻留分布与片上 `cpu-thermal` 温度。
- **🎨 现代暗黑/浅色多主题原生适配**：深度适配 Argon（深色/浅色）、Vantage 与 Bootstrap 桌面/移动端，原生简体中文与英文双语支持。

---

## 🖼️ 实机界面展示

### 1. ONU 实时光链路状态与 BOSA DDMI 遥测
> 实机展示 10G EPON（非对称）注册上线、OLT CTC 配置下发、光功率 `-19.43 dBm / 3.44 dBm`、光学校准状态与 `taurus-trng` 硬件熵源：

<div align="center">
  <img src="docs/images/pon-status.png" alt="ONU 实时光链路状态与 DDMI 遥测" width="95%" />
</div>

### 2. SoC CPU 实时频率、多档硬件 OPP 与片上温控
> 实机展示四核共享时钟域 `400 MHz ~ 1200 MHz` 动态升降频、硬件 OPP 档位高亮与 `cpu-thermal` 实时温度监控：

<div align="center">
  <img src="docs/images/pon-cpu.png" alt="CPU 频率与动态调频" width="95%" />
</div>

---

## 🧭 菜单功能一览

| 菜单路径 | 页面名称 | 核心能力 |
| :--- | :--- | :--- |
| `ONU → 状态` | 光链路与硬件总览 | 协议识别、O5 / OAM 认证状态、A2h 光功率 DDMI、L2/L3 FE 硬件转发、网口速率、PE 与熵源概览 |
| `ONU → 硬件身份` | 硬件身份与校准 | 出厂 MAC、ITU-T SN、BOSA 型号识别与硬件只读身份核验 |
| `ONU → 线路与认证` | 协议与 LOID 认证 | 切换 10G EPON（非对称）/ XG-PON，配置 LOID、Password 与 SN |
| `ONU → 上网配置` | 宽带接口引导 | 直观管理桥接 / PPPoE 拨号、VLAN ID 与上行接口绑定 |
| `ONU → IPTV 与组播` | IPTV 组播加速 | VLAN 透传、IGMP Snooping 与硬件组播转发状态联动 |
| `ONU → 网络诊断` | 深度协议诊断 | 查看原始 OAM / OMCI 报文会话、PUC / PDC / LLID 表项与故障排错信息 |
| `系统 → CPU 频率` | CPU 动态调频与温控 | 6 种调频策略热切换、上下限频点约束、硬件 OPP 进度条与 SoC 温度监测 |

---

## 🚀 安装与编译

> [!IMPORTANT]
> **主仓库要求**：编译 **OpenWrt** 请务必使用 [**lyq1996/rtl9617c-openwrt**](https://github.com/lyq1996/rtl9617c-openwrt)（`refactor` 分支），编译 **ImmortalWrt** 请使用 [**crysister/rtl9617c-immortalwrt**](https://github.com/crysister/rtl9617c-immortalwrt)（两者均已内置 RTL9617C 内核驱动与 `rtl9617c-packages` 源；原版上游 OpenWrt 尚未包含 `rtl9617c` 平台）。

将统一软件源添加到 `feeds.conf.default`：

```text
src-git rtl9617c https://github.com/crysister/rtl9617c-packages.git
```

更新并安装：

```sh
./scripts/feeds update rtl9617c
./scripts/feeds install -a -p rtl9617c
```

在 `make menuconfig` 中勾选 `LuCI → Applications → luci-app-rtl9617c-pon`（会自动勾选配套的 `rtl9617c-pon-control` 与中文语言包 `luci-i18n-rtl9617c-pon-zh-cn`）。

> **可选增强**：在 `make menuconfig` 中额外勾选 `LuCI → Applications → luci-app-rtl9617c-status-temp`（或运行期 `apk add` / `opkg install` 安装），即可在 LuCI「状态 → 总览」首页显示 RTL9617C SoC 实时温度（对齐 ImmortalWrt 主线样式：若 `autocore` / `tempinfo` 已展示温度则自动去重，否则在「架构」与「目标平台」之间插入「温度」行）；无需修改 `feeds/luci`，OpenWrt 与 ImmortalWrt 通用。

---

## 🔗 关联仓库

- 📦 统一软件源集合：[crysister/rtl9617c-packages](https://github.com/crysister/rtl9617c-packages)
- 📡 底层 PON 控制套件：[crysister/rtl9617c-pon-control](https://github.com/crysister/rtl9617c-pon-control)
- ⚙️ PE 协处理器看板：[crysister/luci-app-rtl9617c-pe](https://github.com/crysister/luci-app-rtl9617c-pe)
- 🚀 智能硬件流控 v2：[crysister/luci-app-rtl9617c-qos-v2](https://github.com/crysister/luci-app-rtl9617c-qos-v2)

---

## 📄 开源协议

本项目基于 **GNU General Public License v2.0** 协议开源，详见 [LICENSE](LICENSE)。
