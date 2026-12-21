'use strict';
'require view';
'require form';
'require rtl9617c.ui as ui';
'require uci';
'require rtl9617c.status as status';

/* Line protocols come from the backend board profile (factory_identity in
 * status RPC). The view is board-agnostic; this list is only a safe fallback
 * when the RPC is unavailable. Keep it in sync with defaultModes in
 * root/usr/share/rpcd/ucode/luci.rtl9617c-pon. */
var defaultModes = ['epon-d10g', 'xgpon', 'xgspon'];
var eponModes = ['epon', 'epon-d10g', 'epon-bi10g'];
var ituModes = ['gpon', 'xgpon', 'xgspon'];

function byteLimit(limit) {
	return function(section, text) {
		if (/[\x00-\x1f\x7f]/.test(text)) return _('Control characters are not allowed.');
		return new TextEncoder().encode(text).length <= limit || _('Maximum %d bytes.').format(limit);
	};
}

function parseOmccVersion(text) {
	var t = String(text || '').trim();
	if (!t) return null;
	var n;
	if (/^0x[0-9a-f]{2}$/i.test(t))
		n = parseInt(t.slice(2), 16);
	else if (/^[0-9]+$/.test(t))
		n = parseInt(t, 10);
	else
		return null;
	if (!isFinite(n) || n < 0x80 || n > 0xb4)
		return null;
	return '0x' + n.toString(16).padStart(2, '0');
}

function vendorFromSerial(sn) {
	var s = String(sn || '').trim();
	if (/^[\x21-\x7e]{4}[0-9a-fA-F]{8}$/.test(s))
		return s.slice(0, 4);
	if (/^[0-9a-fA-F]{16}$/.test(s)) {
		var out = '';
		for (var i = 0; i < 4; i++) {
			var b = parseInt(s.slice(i * 2, i * 2 + 2), 16);
			if (b < 0x21 || b > 0x7e)
				return '';
			out += String.fromCharCode(b);
		}
		return out;
	}
	return '';
}

function bindFactoryField(opt, key, fac, defs, opts) {
	opts = opts || {};
	var facVal = String((fac && fac[key]) || '').trim();
	var defVal = String((defs && defs[key]) || '').trim();
	var ci = !!opts.caseInsensitive;
	var norm = opts.normalize || function(v) { return v; };
	var facNorm = facVal ? norm(facVal) : '';

	function sameAsFactory(val) {
		if (!facNorm) return false;
		var nv = norm(String(val || '').trim());
		return ci ? nv.toLowerCase() === facNorm.toLowerCase() : nv === facNorm;
	}

	opt.rmempty = true;
	opt.retain = true;
	opt.cfgvalue = function(section_id) {
		var uciVal = uci.get('pon', section_id, key);
		if (uciVal != null && String(uciVal).trim() !== '')
			return String(uciVal);
		return facVal || '';
	};
	opt.write = function(section_id, value) {
		var v = String(value || '').trim();
		if (!v || sameAsFactory(v))
			uci.unset('pon', section_id, key);
		else
			uci.set('pon', section_id, key, norm(v));
	};
	opt.remove = function(section_id) {
		uci.unset('pon', section_id, key);
	};
	if (facVal)
		opt.placeholder = facVal;
	else if (defVal)
		opt.placeholder = _('Fallback: %s').format(defVal);
	else if (opts.placeholder)
		opt.placeholder = opts.placeholder;

	var curUci = uci.get('pon', 'pon', key);
	var hasOverride = curUci != null && String(curUci).trim() !== '' && !sameAsFactory(curUci);
	var sourceNote = hasOverride
		? (facVal
			? _('Custom override (Factory: %s). Clear or restore factory value to use the factory partition.').format(facVal)
			: (defVal ? _('Custom override (Fallback: %s). Clear to restore default.').format(defVal) : _('Custom override.')))
		: (facVal
			? _('Loaded from factory partition (%s). Edit to override.').format(facVal)
			: (defVal
				? _('Not present in factory partition; using fallback: %s.').format(defVal)
				: (opts.emptyNote || '')));
	var notes = [sourceNote, opts.extraDesc].filter(Boolean);
	if (notes.length)
		opt.description = notes.join(' ');
	return facVal;
}

return view.extend({
	load: function() {
		return Promise.all([uci.load('pon'), status.callStatus().catch(function() { return null; }), uci.load('network')]);
	},
	render: function(data) {
		var facInfo = (data[1] && data[1].factory_identity) || {};
		var fac = facInfo.factory || {};
		var defs = facInfo.defaults || {};
		var supportedModes = (defs.modes && defs.modes.length) ? defs.modes : defaultModes;
		var curMode = uci.get('pon', 'pon', 'mode') || supportedModes[0] || '';
		var curIsItu = ituModes.indexOf(curMode) !== -1;
		var m = new form.Map('pon', _('Line Configuration'), _('Enter only the parameters required by your ISP. Changes take effect after Save & Apply; the optical link may briefly reconnect.'));
		if (!L.hasViewPermission()) m.readonly = true;
		var s = m.section(form.NamedSection, 'pon', 'pon');
		s.tab('link', _('Optical Link'));
		s.tab('identity', _('ISP Authentication'), _('All authentication parameters are optional. Switching protocols only changes visible fields without clearing credentials for other protocols.'));
		s.tab('wan', _('WAN Interface'));
		s.tab('advanced', _('Advanced'));
		var o = s.taboption('link', form.Flag, 'enabled', _('Enable Optical Link'));
		o.rmempty = false;
		o = s.taboption('link', form.ListValue, 'mode', _('Line Protocol'));
		supportedModes.forEach(function(mode) { o.value(mode, status.modes[mode]); });
		o.rmempty = false;
		o.description = _('Select according to your ISP line; the banner above shows the actual active protocol and does not change until applied.');
		o = s.taboption('advanced', form.Value, 'omcc_version', _('OMCC Version'));
		[
			['0x80', '0x80 (G.984.4)'],
			['0x86', _('0x86 (Compatibility)')],
			['0x96', '0x96'],
			['0xa0', '0xa0 (G.988)'],
			['0xa3', '0xa3'],
			['0xb0', _('0xb0 (Default)')],
			['0xb2', '0xb2'],
			['0xb4', '0xb4']
		].forEach(function(item) { o.value(item[0], item[1]); });
		o.validate = function(section, text) {
			return text === '' || parseOmccVersion(text) !== null || _('Enter an OMCC version between 0x80 and 0xb4, or leave empty to use the factory/default value.');
		};
		bindFactoryField(o, 'omcc_version', fac, defs, {
			caseInsensitive: true,
			normalize: function(v) { return parseOmccVersion(v) || v; },
			extraDesc: _('Usually keep the factory or default value. Try 0x80 or 0x86 if the OLT rejects OMCI provisioning.')
		});
		ituModes.forEach(function(mode) { o.depends('mode', mode); });
		o = s.taboption('advanced', form.Flag, 'disable_enhanced_security', _('Disable OMCI Enhanced Security (Class 332)'));
		o.default = '0';
		o.rmempty = false;
		o.retain = true;
		o.description = _('Not disabled by default. Enable only if the line does not support enhanced security; independent of OMCC version.');
		ituModes.forEach(function(mode) { o.depends('mode', mode); });
		o = s.taboption('advanced', form.Value, 'llid_count', _('EPON Logical Links'));
		o.datatype = 'and(uinteger,range(1,32))';
		o.write = function(section, value) { uci.set('pon', section, 'llid_count', String(Number(value))); };
		o.default = '1';
		o.rmempty = false;
		o.retain = true;
		o.description = _('Usually 1.');
		eponModes.forEach(function(mode) { o.depends('mode', mode); });
		o = s.taboption('identity', form.Value, 'onu_mac', _('ONU MAC Address'));
		o.datatype = 'macaddr';
		o.validate = function(section, text) {
			return text === '' || /^[0-9a-f]{2}(?::[0-9a-f]{2}){5}$/i.test(text) &&
				!(parseInt(text.slice(0, 2), 16) & 1) && !/^00(?::00){5}$/.test(text) || _('Please enter a non-zero unicast MAC address, or leave empty to use the factory identity.');
		};
		bindFactoryField(o, 'onu_mac', fac, defs, {
			caseInsensitive: true,
			placeholder: _('Leave empty for factory MAC'),
			emptyNote: _('Leave blank to use the factory identity; clear any custom value and apply to restore the factory MAC.')
		});
		[
			['loid', 'LOID', 24, false, eponModes.concat(ituModes)],
			['loid_password', _('LOID Password'), 12, true, eponModes.concat(ituModes)],
			['serial_number', _('ONU Serial Number (SN)'), 16, false, ituModes],
			['registration_id', 'Registration ID', 36, true, ['xgpon', 'xgspon']],
			['ploam_password', _('PLOAM Password'), 10, true, ['gpon']],
			['vendor_id', _('Vendor ID'), 4, false, eponModes.concat(ituModes)],
			['oam_model', _('OAM Model ID'), 4, false, eponModes],
			['equipment_id', _('Equipment ID'), 20, false, eponModes.concat(ituModes)],
			['hardware_version', _('Hardware Version'), 16, false, eponModes.concat(ituModes)],
			['software_version', _('Software Version'), 16, false, eponModes.concat(ituModes)],
			['operator_id', _('OMCI Operator ID'), 4, false, ituModes]
		].forEach(function(field, index) {
			o = s.taboption(index < 5 ? 'identity' : 'advanced', form.Value, field[0], field[1]);
			o.validate = byteLimit(field[2]);
			o.password = field[3];
			o.retain = true;
			o.placeholder = index < 5 ? _('Optional') : _('Leave empty for default');
			field[4].forEach(function(mode) { o.depends('mode', mode); });
			if (field[0] === 'hardware_version' || field[0] === 'software_version') {
				var facVer = bindFactoryField(o, field[0], fac, defs, {
					extraDesc: _('Up to 14 bytes in ITU-T modes, up to 16 bytes in EPON modes.')
				});
				o.validate = function(section, text) {
					if (facVer && text === facVer) return true;
					var mode = this.section.formvalue(section, 'mode') || uci.get('pon', section, 'mode');
					return byteLimit(ituModes.indexOf(mode) !== -1 ? 14 : 16)(section, text);
				};
			} else if (field[0] === 'vendor_id') {
				var curVendorUci = String(uci.get('pon', 'pon', 'vendor_id') || '').trim();
				var facVendor = String((fac && fac.vendor_id) || '').trim();
				var activeSn = String(uci.get('pon', 'pon', 'serial_number') || '').trim() ||
					String((fac && fac.serial_number) || '').trim() ||
					String((data[1] && data[1].identity && data[1].identity.serial_number) || '').trim();
				var snVendor = vendorFromSerial(activeSn);
				var echoedFactory = !curIsItu && !curVendorUci && !!facVendor;
				if (curIsItu) {
					o.rmempty = true;
					o.retain = true;
					o.cfgvalue = function(section_id) {
						var uciVal = uci.get('pon', section_id, 'vendor_id');
						return (uciVal != null && String(uciVal).trim() !== '') ? String(uciVal) : '';
					};
					o.placeholder = snVendor
						? _('Follow SN (%s)').format(snVendor)
						: _('Leave empty to follow SN');
					o.description = curVendorUci
						? (snVendor
							? _('Custom override (SN prefix: %s). Clear to follow the first 4 bytes of ONU SN for OMCI ONU-G Vendor ID.').format(snVendor)
							: _('Custom override. Clear to follow the first 4 bytes of ONU SN for OMCI ONU-G Vendor ID.'))
						: (snVendor
							? _('Defaults to the first 4 bytes of ONU SN (%s) for OMCI ONU-G Vendor ID. Enter up to 4 bytes to override.').format(snVendor)
							: _('Defaults to the first 4 bytes of ONU SN for OMCI ONU-G Vendor ID. Enter up to 4 bytes to override.'));
				} else {
					bindFactoryField(o, 'vendor_id', fac, defs, {});
				}
				o.write = function(section_id, value) {
					var v = String(value || '').trim();
					var targetMode = this.section.formvalue(section_id, 'mode') || uci.get('pon', section_id, 'mode');
					var targetIsItu = ituModes.indexOf(targetMode) !== -1;
					if (!v) {
						uci.unset('pon', section_id, 'vendor_id');
					} else if (targetIsItu) {
						if (echoedFactory && v === facVendor)
							uci.unset('pon', section_id, 'vendor_id');
						else
							uci.set('pon', section_id, 'vendor_id', v);
					} else {
						if (facVendor && v === facVendor)
							uci.unset('pon', section_id, 'vendor_id');
						else
							uci.set('pon', section_id, 'vendor_id', v);
					}
				};
				o.remove = function(section_id) {
					uci.unset('pon', section_id, 'vendor_id');
				};
				var baseVendorValidate = byteLimit(field[2]);
				o.validate = function(section, text) {
					if (!curIsItu && facVendor && text === facVendor) return true;
					return baseVendorValidate(section, text);
				};
			} else if (field[0] === 'oam_model' || field[0] === 'equipment_id') {
				var facStr = bindFactoryField(o, field[0], fac, defs, {});
				var baseValidate = byteLimit(field[2]);
				o.validate = function(section, text) {
					if (facStr && text === facStr) return true;
					return baseValidate(section, text);
				};
			} else if (field[0] === 'operator_id') {
				o.placeholder = _('Leave empty for default');
				o.description = _('Enter if required by your ISP, up to 4 bytes.');
			} else if (field[0] === 'serial_number') {
				bindFactoryField(o, 'serial_number', fac, defs, {
					caseInsensitive: true,
					placeholder: 'ABCD12345678',
					extraDesc: _('Supports 12-char SN or 16-char hex.')
				});
				o.validate = function(section, text) { return text === '' || /^(?:[\x20-\x7e]{4}[0-9a-fA-F]{8}|[0-9a-fA-F]{16})$/.test(text) || _('Please enter a valid 12-char SN or 16-char hex SN.'); };
			}
		});
		o = s.taboption('identity', form.Value, 'omci_psk', _('OMCI Enhanced Auth PSK'));
		o.password = true;
		o.retain = true;
		o.placeholder = _('Optional');
		o.description = _('Enter the 32-char hex key when required by your ISP for enhanced security.');
		o.validate = function(section, text) { return text === '' || /^[0-9a-f]{32}$/i.test(text) || _('Please enter a 32-char hexadecimal key.'); };
		ituModes.forEach(function(mode) { o.depends('mode', mode); });
		if (uci.get('network', 'wan', '.type') === 'interface') {
			var protocol = uci.get('network', 'wan', 'proto');
			o = s.taboption('wan', form.DummyValue, '_wan_protocol', _('WAN Protocol'));
			o.cfgvalue = function() { return { dhcp: 'DHCP', pppoe: 'PPPoE' }[protocol] || protocol || _('Unconfigured'); };
			var device = uci.get('network', 'wan', 'device') || '';
			o = s.taboption('wan', form.DummyValue, '_wan_device', _('Configured WAN Device'));
			o.cfgvalue = function() { return device || _('Unconfigured'); };
		}
		o = s.taboption('wan', form.DummyValue, '_network_settings', _('Configure WAN Interface'));
		o.rawhtml = true;
		o.description = _('Only configured values are shown here, not live connection status. Configure dial-up, IPv6, VLANs, and bridging in Interfaces.');
		o.cfgvalue = function() { return E('a', { href: L.url('admin/network/network') }, _('Open Interfaces →')); };
		return m.render().then(function(form) {
			return ui.page(_('Line & Authentication'), _('Uses native device configuration. Modify only ISP-required parameters; the optical link may briefly reconnect when applied.'),
				data[1], status.callStatus, function(next) {
					return E('div', {}, [status.ponCard(next), ui.fold(_('Live Registration & Authentication'), 'auth', ui.authentication(next))]);
				}, E('section', { class: 'tyf-config' }, form));
		});
	}
});
