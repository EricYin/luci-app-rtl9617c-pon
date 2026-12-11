include $(TOPDIR)/rules.mk

LUCI_TITLE:=RTL9617C PON configuration and live status
LUCI_DEPENDS:=@TARGET_rtl9617c +luci-base +luci-mod-network +luci-mod-status +luci-proto-ppp +luci-proto-ipv6 +rpcd-mod-ucode +ucode-mod-fs +ucode-mod-uci +rtl9617c-pon-control
LUCI_PKGARCH:=all
PKG_VERSION:=0.11.0
PKG_RELEASE:=30
PKG_LICENSE:=GPL-2.0-or-later
# CSSTidy 1.3 predates CSS variables and responsive grid expressions.
CONFIG_LUCI_CSSTIDY:=

include $(TOPDIR)/feeds/luci/luci.mk

define Package/luci-app-rtl9617c-status-temp
  SECTION:=luci
  CATEGORY:=LuCI
  SUBMENU:=3. Applications
  TITLE:=RTL9617C SoC temperature row for LuCI Status Overview
  DEPENDS:=@TARGET_rtl9617c +luci-mod-status +luci-app-rtl9617c-pon
  PKGARCH:=all
endef

define Package/luci-app-rtl9617c-status-temp/description
  Optional LuCI Status Overview enhancement that inserts a Temperature row
  (aligned with ImmortalWrt mainline) via the luci.rtl9617c-system ubus object
  when no temperature is already shown by autocore/tempinfo. Does not modify or
  conflict with luci-mod-status files and works on both OpenWrt and ImmortalWrt.
endef

define Package/luci-app-rtl9617c-status-temp/install
	$(INSTALL_DIR) $(1)$(HTDOCS)/luci-static/resources/view/status/include
	$(INSTALL_DATA) ./status-temp/htdocs/luci-static/resources/view/status/include/11_rtl9617c_temp.js \
		$(1)$(HTDOCS)/luci-static/resources/view/status/include/11_rtl9617c_temp.js
	$(if $(CONFIG_LUCI_JSMIN),$(call JsMin,$(1)$(HTDOCS)/luci-static/resources/view/status/include/),true)
	$(INSTALL_DIR) $(1)/usr/share/rpcd/acl.d
	$(INSTALL_DATA) ./status-temp/root/usr/share/rpcd/acl.d/luci-mod-status-rtl9617c.json \
		$(1)/usr/share/rpcd/acl.d/luci-mod-status-rtl9617c.json
endef

define Package/luci-app-rtl9617c-status-temp/postinst
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] || {
	rm -f /tmp/luci-indexcache.*
	rm -rf /tmp/luci-modulecache/
	/etc/init.d/rpcd reload 2>/dev/null
}
exit 0
endef

define Package/luci-app-rtl9617c-status-temp/postrm
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] || {
	rm -f /tmp/luci-indexcache.*
	rm -rf /tmp/luci-modulecache/
	/etc/init.d/rpcd reload 2>/dev/null
}
exit 0
endef

$(eval $(call BuildPackage,luci-app-rtl9617c-status-temp))

# call BuildPackage - OpenWrt buildroot signature
