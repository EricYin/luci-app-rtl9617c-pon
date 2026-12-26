include $(TOPDIR)/rules.mk

LUCI_TITLE:=Realtek Taurus (RTL9617C/9615C/9607DM) PON configuration and live status
LUCI_DEPENDS:=@(TARGET_taurus||TARGET_rtl9617c) +luci-base +luci-mod-network +luci-mod-status +luci-proto-ppp +luci-proto-ipv6 +rpcd-mod-ucode +ucode-mod-fs +ucode-mod-uci +rtl9617c-pon-control
LUCI_PKGARCH:=all
PKG_VERSION:=0.11.0
PKG_RELEASE:=41
PKG_LICENSE:=GPL-2.0-or-later
# CSSTidy 1.3 predates CSS variables and responsive grid expressions.
CONFIG_LUCI_CSSTIDY:=

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
