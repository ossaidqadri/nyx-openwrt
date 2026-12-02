# OpenWrt package for Nyx. Put this folder in a feed or in package/ of a buildroot or SDK.
# It installs the prebuilt static UI published as a release tarball (see .github/workflows/release.yml),
# so building the package needs no Node or Bun.
include $(TOPDIR)/rules.mk

PKG_NAME:=nyx
# x-release-please-start-version
PKG_VERSION:=0.1.0
# x-release-please-end
PKG_RELEASE:=1

PKG_SOURCE:=nyx-$(PKG_VERSION).tar.gz
PKG_SOURCE_URL:=https://github.com/ossaidqadri/nyx-openwrt/releases/download/v$(PKG_VERSION)
# Replace with the sha256 printed by the release workflow.
PKG_HASH:=skip

PKG_LICENSE:=MIT
PKG_LICENSE_FILES:=LICENSE

include $(INCLUDE_DIR)/package.mk

define Package/nyx
  SECTION:=admin
  CATEGORY:=Administration
  TITLE:=Nyx, a modern read-only admin UI
  URL:=https://github.com/ossaidqadri/nyx-openwrt
  DEPENDS:=+luci-base +rpcd-mod-rpcsys +rpcd-mod-iwinfo +rpcd-mod-file
  PKGARCH:=all
endef

define Package/nyx/description
  A read-only admin UI served as static files from /www/nyx and reached at
  https://<router>/nyx/. It talks to the router's ubus JSON-RPC and ships an
  rpcd ACL file that grants only read access. LuCI is not modified.
endef

define Build/Compile
endef

define Package/nyx/install
	$(INSTALL_DIR) $(1)/www/nyx
	$(CP) $(PKG_BUILD_DIR)/build/. $(1)/www/nyx/
	$(INSTALL_DIR) $(1)/usr/share/rpcd/acl.d
	$(INSTALL_DATA) $(PKG_BUILD_DIR)/router/nyx.json $(1)/usr/share/rpcd/acl.d/nyx.json
endef

define Package/nyx/postinst
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] || /etc/init.d/rpcd reload
exit 0
endef

define Package/nyx/postrm
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] || /etc/init.d/rpcd reload
exit 0
endef

$(eval $(call BuildPackage,nyx))
