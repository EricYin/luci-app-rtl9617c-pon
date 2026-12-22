'use strict';
'require view';
'require form';
'require uci';
'require rpc';
'require rtl9617c.status as status';
'require rtl9617c.ui as ui';

var callIptvGet = rpc.declare({
	object: 'luci.rtl9617c-pon',
	method: 'iptv_get',
	expect: { '': {} },
	reject: true
});

var callIptvApply = rpc.declare({
	object: 'luci.rtl9617c-pon',
	method: 'iptv_apply',
	params: ['config'],
	expect: { '': {} },
	reject: true
});

function formatBytes(v) {
	if (v == null || !isFinite(Number(v))) return '—';
	var n = Number(v), units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'], i = 0;
	while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
	return n.toFixed(i ? 1 : 0) + ' ' + units[i];
}

function decodePortMask(hexStr, portMap) {
	if (!hexStr || typeof hexStr !== 'string') return '—';
	var b0 = parseInt(hexStr.slice(0, 2), 16);
	if (!isFinite(b0)) return hexStr;
	var map = portMap || { '1': 'lan2', '2': 'lan3', '3': 'lan4', '6': 'lan1', '7': 'pon0' };
	var names = [];
	for (var bit = 0; bit < 8; bit++) {
		if (b0 & (1 << bit))
			names.push(map[String(bit)] || ('P' + bit));
	}
	names.sort();
	return names.length ? names.join(', ') : ('0x' + hexStr.slice(0, 4));
}

function renderHardwareCard(ponData, activeMode) {
	var mc = (ponData && ponData.mcast) || {};
	var l3Flows = mc.l3_flows || [];
	var mdbGroups = mc.mdb_groups || [];
	var blockedByDrop = mc.wan_mcast_drop && activeMode && activeMode !== 'off';

	var badgeText = blockedByDrop
		? _('Blocked by WAN Idle Drop')
		: (mc.mcast_hw && mc.mce_ready)
			? _('HW Replication Ready')
			: mc.mcast_hw
				? _('MCE Table Pending')
				: _('Software Forwarding');
	var badgeTone = blockedByDrop ? 'danger' : (mc.mcast_hw && mc.mce_ready) ? 'good' : 'warn';

	var omcText = !mc.omcproxy_installed
		? _('Not Installed')
		: mc.omcproxy_running
			? _('Running')
			: _('Stopped');

	var l3Text = mc.l3_available
		? _('%d routes · %d HW flows').format(mc.l3_routes || 0, l3Flows.length)
		: _('Kernel L3 offload not loaded');

	var mceText = mc.mce_ready
		? _('In %s · Out %s · Drop %s').format(
			status.value(mc.mce_in), status.value(mc.mce_out), status.value(mc.mce_zero_drop))
		: _('Not ready');

	var children = [
		status.rows([
			[_('Hardware Multicast (mcast_hw)'), mc.mcast_hw ? _('Enabled (ASIC MCE)') : _('Disabled')],
			[_('NI_HV_MCE Hardware Counter'), mceText],
			[_('L2 Bridge Groups (MDB)'), _('%d groups').format(mdbGroups.length)],
			[_('L3 Multicast Offload (ipmr)'), l3Text],
			[_('omcproxy Service'), omcText]
		])
	];

	if (blockedByDrop) {
		children.push(E('div', { class: 'tyf-iptv-banner is-danger' }, [
			_('WAN idle multicast drop (CLS slot 111) is active and will drop incoming IPTV streams. Re-apply IPTV settings below or disable it in:'),
			' ',
			E('a', { href: L.url('admin', 'network', 'rtl9617c_offload') }, _('Network → Hardware Offload'))
		]));
	}

	if (l3Flows.length || mdbGroups.length) {
		var tbody = [];
		l3Flows.forEach(function(f) {
			tbody.push(E('tr', {}, [
				E('td', {}, [status.badge('L3 ' + (f.family || 'v4').toUpperCase(), 'good')]),
				E('td', {}, [f.src + ' → ' + f.dst]),
				E('td', {}, [f.in_dev + ' → ' + f.out_dev]),
				E('td', {}, ['MCE ' + f.mce + ' · ' + decodePortMask(f.ports, mc.port_map)]),
				E('td', {}, [String(f.pkts) + ' pkts · ' + formatBytes(f.bytes)])
			]));
		});
		mdbGroups.forEach(function(g) {
			var tone = (g.host || g.non_hw) ? 'warn' : (g.mce < 65535 ? 'good' : 'muted');
			var noteTxt = g.host ? _('Host fallback') : g.non_hw ? _('Non-NI port fallback') : ('MCE ' + g.mce);
			tbody.push(E('tr', {}, [
				E('td', {}, [status.badge('L2 MDB', tone)]),
				E('td', {}, [g.addr + (g.vid ? (' (VID ' + g.vid + ')') : '')]),
				E('td', {}, [noteTxt]),
				E('td', {}, [decodePortMask(g.ports, mc.port_map)]),
				E('td', {}, ['MCGID ' + g.mcgid])
			]));
		});
		children.push(E('details', { class: 'tyf-fe-details', 'data-tyf-fold': 'iptv-live-flows' }, [
			E('summary', {}, _('Active Hardware Multicast Streams & MDB (%d)').format(l3Flows.length + mdbGroups.length)),
			E('div', { class: 'tyf-fe-table-wrap' }, [
				E('table', { class: 'tyf-fe-table' }, [
					E('thead', {}, [E('tr', {}, [
						E('th', {}, _('Path')),
						E('th', {}, _('Stream / Group')),
						E('th', {}, _('Route / State')),
						E('th', {}, _('MCE / Egress Ports')),
						E('th', {}, _('Hardware Stats'))
					])]),
					E('tbody', {}, tbody)
				])
			])
		]));
	}

	return status.card(_('Hardware Multicast Engine'), status.badge(badgeText, badgeTone), children);
}

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('network'),
			status.callStatus().catch(function() { return null; }),
			callIptvGet().catch(function() { return null; })
		]);
	},

	render: function(data) {
		var ponInitial = data[1];
		var iptvInit = data[2] || {
			mode: 'off',
			upstream_tagged: true,
			upstream_vid: '',
			upstream_pcp: '',
			mcast_vid: '',
			lan_ports: [],
			downstream_vid: '',
			downstream_pcp: '',
			igmp_snooping: true,
			multicast_querier: true,
			mcast_hw: true,
			l3_proto: 'static',
			l3_ipaddr: '10.254.254.2/30',
			l3_vendorid: '',
			l3_hostname: '',
			l3_username: '',
			l3_password: '',
			l3_password_set: false,
			l3_query_interval: '30',
			wan_device: '',
			wan_vid: null,
			br_lan_ports: [],
			available_lan_ports: ['lan1', 'lan2', 'lan3', 'lan4'],
			omcproxy_installed: false,
			has_managed_config: false
		};

		/* Mutable wizard draft state */
		var state = {
			mode: iptvInit.mode || 'off',
			upstream_tagged: (iptvInit.mode && iptvInit.mode !== 'off')
				? (iptvInit.upstream_tagged !== false)
				: (iptvInit.upstream_vid ? iptvInit.upstream_tagged !== false : true),
			upstream_vid: iptvInit.upstream_vid || '',
			upstream_pcp: iptvInit.upstream_pcp || '',
			mcast_vid: iptvInit.mcast_vid || '',
			lan_ports: (iptvInit.lan_ports || []).slice(),
			downstream_vid: iptvInit.downstream_vid || '',
			downstream_pcp: iptvInit.downstream_pcp || '',
			igmp_snooping: iptvInit.igmp_snooping !== false,
			multicast_querier: iptvInit.multicast_querier !== false,
			mcast_hw: iptvInit.mcast_hw !== false,
			l3_proto: iptvInit.l3_proto || 'static',
			l3_ipaddr: iptvInit.l3_ipaddr || '10.254.254.2/30',
			l3_vendorid: iptvInit.l3_vendorid || '',
			l3_hostname: iptvInit.l3_hostname || '',
			l3_username: iptvInit.l3_username || '',
			l3_password: '',
			l3_password_clear: false,
			l3_query_interval: iptvInit.l3_query_interval != null ? String(iptvInit.l3_query_interval) : ''
		};

		var socName = (ponInitial && ponInitial.soc && ponInitial.soc.machine) || 'RTL9617C';
		var availPorts = (iptvInit.available_lan_ports && iptvInit.available_lan_ports.length)
			? iptvInit.available_lan_ports
			: ['lan1', 'lan2', 'lan3', 'lan4'];
		var portCarrier = {};
		((ponInitial && ponInitial.ports) || []).forEach(function(p) {
			if (p && p.device) portCarrier[p.device] = p.present && p.carrier === '1';
		});

		var wizardHost = E('div', {});
		var feedbackBox = E('div', { hidden: true });
		var busy = false;

		function setFeedback(tone, text) {
			if (!text) {
				feedbackBox.hidden = true;
				feedbackBox.textContent = '';
				return;
			}
			feedbackBox.hidden = false;
			feedbackBox.className = 'tyf-iptv-banner is-' + tone;
			feedbackBox.textContent = text;
		}

		function buildTopologyPreview() {
			var upStr = state.upstream_tagged
				? ('pon0.' + (state.upstream_vid || '<VID>'))
				: 'pon0 (Untagged)';
			if (state.upstream_tagged && state.upstream_pcp !== '')
				upStr += ' · P' + state.upstream_pcp;
			if (state.mcast_vid && state.mcast_vid !== state.upstream_vid) {
				upStr = state.mode === 'l3_proxy'
					? (upStr + ' (IGMP/IP) + pon0.' + state.mcast_vid + ' (Mcast)')
					: (upStr + ' + pon0.' + state.mcast_vid);
			}

			var midLabel = _('Forwarding Engine'), midVal = _('Disabled'), isHw = false;
			var outLabel = _('LAN Output'), outVal = '—';

			if (state.mode === 'off') {
				return E('div', { class: 'tyf-iptv-topo' }, [
					E('div', { class: 'tyf-iptv-node' }, [
						E('span', { class: 'tyf-iptv-node-lbl' }, _('Status')),
						E('span', { class: 'tyf-iptv-node-val' }, _('Manual / Native Interfaces Only'))
					])
				]);
			}

			if (state.mode === 'dedicated') {
				midVal = state.mcast_hw ? 'br-iptv · L2 HW MCE (~0% CPU)' : 'br-iptv · L2 Bridge';
				isHw = state.mcast_hw;
				outLabel = _('Dedicated STB Ports');
				outVal = state.lan_ports.length ? state.lan_ports.join(', ') : _('Select port(s)');
			} else if (state.mode === 'single_line') {
				midVal = state.mcast_hw ? 'br-iptv · L2 HW MCE + VLAN (~0% CPU)' : 'br-iptv · L2 VLAN Bridge';
				isHw = state.mcast_hw;
				outLabel = _('Single-Line Trunk (br-lan intact)');
				var dvid = state.downstream_vid || '<VID>';
				outVal = state.lan_ports.length
					? state.lan_ports.map(function(p) { return p + '.' + dvid; }).join(', ')
					: _('Select port(s)');
				if (state.downstream_pcp !== '')
					outVal += ' · P' + state.downstream_pcp;
			} else if (state.mode === 'l3_proxy') {
				midVal = state.mcast_hw ? 'omcproxy + L3FE MCE (~0% CPU)' : 'omcproxy (L3 Software)';
				isHw = state.mcast_hw;
				outLabel = _('LAN Multicast (No VLAN Needed)');
				outVal = state.igmp_snooping ? 'br-lan (IGMP Snooping)' : 'br-lan (All Active LAN)';
			}

			return E('div', { class: 'tyf-iptv-topo' }, [
				E('div', { class: 'tyf-iptv-node' }, [
					E('span', { class: 'tyf-iptv-node-lbl' }, _('PON Uplink')),
					E('span', { class: 'tyf-iptv-node-val' }, upStr)
				]),
				E('span', { class: 'tyf-iptv-arrow', 'aria-hidden': 'true' }, '──▶'),
				E('div', { class: 'tyf-iptv-node' + (isHw ? ' is-hw' : '') }, [
					E('span', { class: 'tyf-iptv-node-lbl' }, midLabel),
					E('span', { class: 'tyf-iptv-node-val' }, midVal)
				]),
				E('span', { class: 'tyf-iptv-arrow', 'aria-hidden': 'true' }, '──▶'),
				E('div', { class: 'tyf-iptv-node' }, [
					E('span', { class: 'tyf-iptv-node-lbl' }, outLabel),
					E('span', { class: 'tyf-iptv-node-val' }, outVal)
				])
			]);
		}

		function makePcpSelect(curVal, onChange) {
			var sel = E('select', { change: function(ev) { onChange(ev.target.value); } }, [
				E('option', { value: '', selected: curVal === '' ? '' : null }, _('Auto / Unchanged'))
			]);
			for (var p = 0; p <= 7; p++) {
				sel.appendChild(E('option', {
					value: String(p),
					selected: curVal === String(p) ? '' : null
				}, '802.1p ' + p + (p === 4 || p === 5 ? ' ' + _('(IPTV Common)') : '')));
			}
			return sel;
		}

		function validateClient() {
			if (state.mode === 'off') return null;
			if (state.upstream_tagged) {
				var uv = Number(state.upstream_vid);
				if (!/^[0-9]+$/.test(state.upstream_vid) || uv < 1 || uv > 4094)
					return _('Please enter a valid Upstream IPTV VLAN ID (1-4094).');
				if (iptvInit.wan_vid != null && uv === Number(iptvInit.wan_vid))
					return _('Upstream IPTV VLAN (%d) conflicts with Internet WAN (%s).').format(uv, iptvInit.wan_device);
			}
			if (state.mcast_vid !== '') {
				var mv = Number(state.mcast_vid);
				if (!/^[0-9]+$/.test(state.mcast_vid) || mv < 1 || mv > 4094)
					return _('Please enter a valid Separate Multicast VLAN ID (1-4094) or leave it blank.');
				if (iptvInit.wan_vid != null && mv === Number(iptvInit.wan_vid))
					return _('Separate Multicast VLAN (%d) conflicts with Internet WAN (%s).').format(mv, iptvInit.wan_device);
			}
			if (state.mode === 'dedicated') {
				if (!state.lan_ports.length)
					return _('Select at least one dedicated LAN port for IPTV.');
				if (state.lan_ports.length >= availPorts.length)
					return _('At least one LAN port must remain in br-lan to prevent management lockout.');
			}
			if (state.mode === 'single_line') {
				if (!state.lan_ports.length)
					return _('Select at least one LAN port for single-line multiplexing.');
				var dv = Number(state.downstream_vid);
				if (!/^[0-9]+$/.test(state.downstream_vid) || dv < 1 || dv > 4094)
					return _('Please enter a valid Downstream Single-Line VLAN ID (1-4094).');
			}
			if (state.mode === 'l3_proxy') {
				if (state.l3_proto === 'static' && !/^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/.test(state.l3_ipaddr.trim()))
					return _('Static IPv4 address must use CIDR format (e.g. 10.254.254.2/30).');
				if (state.l3_proto === 'pppoe' && !state.l3_username.trim())
					return _('Please enter the IPTV PPPoE username.');
				if (state.l3_query_interval !== '') {
					var qi = Number(state.l3_query_interval);
					if (!/^[0-9]+$/.test(state.l3_query_interval) || qi < 11 || qi > 31744)
						return _('Multicast rejoin / query interval must be 11–31744 seconds or left blank.');
				}
			}
			return null;
		}

		function applyConfig(overridePayload) {
			if (busy) return;
			var payload = overridePayload || state;
			if (!overridePayload) {
				var err = validateClient();
				if (err) {
					setFeedback('danger', err);
					return;
				}
			}
			busy = true;
			setFeedback('warn', _('Applying IPTV configuration and reloading network services...'));
			renderWizard();

			callIptvApply(payload).then(function(res) {
				busy = false;
				if (!res || !res.ok) {
					setFeedback('danger', (res && res.error) || _('Failed to apply IPTV configuration.'));
					renderWizard();
					return;
				}
				if (res.state) {
					iptvInit = res.state;
					Object.keys(state).forEach(function(k) {
						if (k === 'l3_password' || k === 'l3_password_clear')
							return;
						if (res.state[k] !== undefined)
							state[k] = Array.isArray(res.state[k]) ? res.state[k].slice() : res.state[k];
					});
					state.l3_password = '';
					state.l3_password_clear = false;
				}
				var msg = payload.mode === 'off'
					? _('Managed IPTV configuration cleared and LAN ports restored.')
					: _('IPTV configuration applied successfully.');
				if (res.warnings && res.warnings.length)
					msg += ' ' + res.warnings.join(' ');
				setFeedback(res.warnings && res.warnings.length ? 'warn' : 'good', msg);
				renderWizard();
			}).catch(function(e) {
				busy = false;
				setFeedback('danger', _('RPC apply failed: %s').format(e && e.message ? e.message : String(e)));
				renderWizard();
			});
		}

		function renderWizard() {
			var canEdit = L.hasViewPermission();
			var modeDefs = [
				{
					id: 'off',
					title: _('Disabled / Manual'),
					badge: _('Native'),
					desc: _('Leave IPTV unconfigured here and manage VLANs/bridges manually in Interfaces.')
				},
				{
					id: 'dedicated',
					title: _('Dedicated STB Port'),
					badge: 'L2 HW',
					desc: _('Bridge PON IPTV directly to dedicated LAN port(s) for ISP set-top boxes (~0% CPU).')
				},
				{
					id: 'single_line',
					title: _('Single-Line Multiplexing'),
					badge: 'VLAN+HW',
					desc: _('Keep Internet untagged on br-lan and add an IPTV VLAN tag on the same LAN cable (~0% CPU).')
				},
				{
					id: 'l3_proxy',
					title: _('LAN Fusion (L3 Proxy)'),
					badge: 'L3 HW',
					desc: _('Use omcproxy + %s L3 multicast hardware offload so all LAN devices play multicast without VLAN (~0% CPU).').format(socName)
				}
			];

			var modeGrid = E('div', { class: 'tyf-iptv-modes' }, modeDefs.map(function(m) {
				var active = state.mode === m.id;
				return E('button', {
					type: 'button',
					class: 'tyf-iptv-mode' + (active ? ' is-active' : ''),
					disabled: !canEdit || busy ? '' : null,
					click: function() {
						var prevMode = state.mode;
						state.mode = m.id;
						if (prevMode === 'off' && m.id !== 'off' && !state.upstream_vid && !iptvInit.has_managed_config)
							state.upstream_tagged = true;
						if (m.id === 'single_line' && !state.downstream_vid && state.upstream_vid)
							state.downstream_vid = state.upstream_vid;
						if ((m.id === 'dedicated' || m.id === 'single_line') && !state.lan_ports.length) {
							var fallbackPort = m.id === 'single_line'
								? availPorts[0]
								: (availPorts.length > 1 ? availPorts[availPorts.length - 1] : availPorts[0]);
							if (fallbackPort) state.lan_ports = [fallbackPort];
						}
						setFeedback(null, '');
						renderWizard();
					}
				}, [
					E('span', { class: 'tyf-iptv-mode-head' }, [
						E('span', {}, m.title),
						status.badge(m.badge, active ? 'good' : 'muted')
					]),
					E('span', { class: 'tyf-iptv-mode-desc' }, m.desc)
				]);
			}));

			var bodyNodes = [modeGrid, buildTopologyPreview()];

			if (state.mode !== 'off') {
				/* Uplink VLAN section */
				var upFields = [];
				upFields.push(E('div', { class: 'tyf-iptv-field' }, [
					E('label', {}, _('PON Uplink Tagging')),
					E('select', {
						disabled: !canEdit || busy ? '' : null,
						change: function(ev) {
							state.upstream_tagged = ev.target.value === '1';
							renderWizard();
						}
					}, [
						E('option', { value: '1', selected: state.upstream_tagged ? '' : null }, _('802.1Q Tagged VLAN (pon0.VID)')),
						E('option', { value: '0', selected: !state.upstream_tagged ? '' : null }, _('Untagged Raw PON (pon0)'))
					]),
					E('span', { class: 'tyf-iptv-hint' },
						iptvInit.wan_device
							? _('Current Internet WAN uses %s.').format(iptvInit.wan_device)
							: _('Select Untagged only if your ISP delivers IPTV without a VLAN tag (common on some EPON lines).'))
				]));

				if (state.upstream_tagged) {
					upFields.push(E('div', { class: 'tyf-iptv-field' }, [
						E('label', {}, _('Service VLAN ID (Auth / IGMP)')),
						E('input', {
							type: 'number', min: 1, max: 4094,
							placeholder: _('e.g. 40 / 43 / 85 / 3964'),
							value: state.upstream_vid,
							disabled: !canEdit || busy ? '' : null,
							input: function(ev) {
								state.upstream_vid = ev.target.value.trim();
								var topo = wizardHost.querySelector('.tyf-iptv-topo');
								if (topo) topo.replaceWith(buildTopologyPreview());
								var sameBtn = wizardHost.querySelector('.tyf-iptv-same-vid');
								if (sameBtn) sameBtn.disabled = !canEdit || busy || !state.upstream_vid;
							}
						}),
						E('span', { class: 'tyf-iptv-hint' },
							iptvInit.wan_vid != null
								? _('Service VLAN (1–4094) for DHCP/PPPoE/IGMP; must differ from WAN VLAN %d.').format(iptvInit.wan_vid)
								: _('ISP-assigned IPTV service VLAN ID (1–4094) for DHCP/PPPoE/IGMP.'))
					]));
				}
				upFields.push(E('div', { class: 'tyf-iptv-field' }, [
					E('label', {}, _('Separate Multicast VLAN ID (Optional)')),
					E('input', {
						type: 'number', min: 1, max: 4094,
						placeholder: _('Leave blank if single-VLAN (e.g. 4010)'),
						value: state.mcast_vid,
						disabled: !canEdit || busy ? '' : null,
						input: function(ev) {
							state.mcast_vid = ev.target.value.trim();
							var topo = wizardHost.querySelector('.tyf-iptv-topo');
							if (topo) topo.replaceWith(buildTopologyPreview());
						}
					}),
					E('span', { class: 'tyf-iptv-hint' },
						_('For dual-VLAN ISPs (e.g. service VLAN 40 for DHCP/IGMP + multicast VLAN 4010 for RTP streams). Leave blank when both share one VLAN.'))
				]));
				if (state.upstream_tagged) {
					upFields.push(E('div', { class: 'tyf-iptv-field' }, [
						E('label', {}, _('Upstream 802.1p Priority')),
						makePcpSelect(state.upstream_pcp, function(v) {
							state.upstream_pcp = v;
							renderWizard();
						}),
						E('span', { class: 'tyf-iptv-hint' }, _('Optional CoS priority for upstream IGMP/DHCP/PPPoE frames.'))
					]));
				}
				bodyNodes.push(E('div', { class: 'tyf-iptv-grid' }, upFields));

				/* LAN Ports + Single-Line VLAN section */
				if (state.mode === 'dedicated' || state.mode === 'single_line') {
					var portChips = E('div', { class: 'tyf-iptv-ports' }, availPorts.map(function(p) {
						var selected = state.lan_ports.indexOf(p) !== -1;
						var inBrLan = (iptvInit.br_lan_ports || []).indexOf(p) !== -1;
						return E('button', {
							type: 'button',
							class: 'tyf-iptv-port-chip' + (selected ? ' is-selected' : ''),
							disabled: !canEdit || busy ? '' : null,
							click: function() {
								var idx = state.lan_ports.indexOf(p);
								if (idx === -1) state.lan_ports.push(p);
								else state.lan_ports.splice(idx, 1);
								state.lan_ports.sort();
								renderWizard();
							}
						}, [
							E('span', { class: 'tyf-iptv-port-dot' + (portCarrier[p] ? ' is-up' : '') }),
							E('span', {}, p + (inBrLan ? ' (br-lan)' : ''))
						]);
					}));

					var lanGrid = [
						E('div', { class: 'tyf-iptv-field' }, [
							E('label', {}, state.mode === 'dedicated'
								? _('Dedicated IPTV LAN Port(s)')
								: _('Single-Line Multiplexing LAN Port(s)')),
							portChips,
							E('span', { class: 'tyf-iptv-hint' }, state.mode === 'dedicated'
								? _('Selected ports will be removed from br-lan and bridged exclusively to IPTV (keep at least 1 port in br-lan).')
								: _('Selected ports remain in br-lan for untagged Internet while carrying tagged IPTV VLAN on the same wire.'))
						])
					];

					if (state.mode === 'single_line') {
						lanGrid.push(E('div', { class: 'tyf-iptv-field' }, [
							E('label', {}, _('Downstream Single-Line VLAN ID')),
							E('div', { class: 'tyf-iptv-input-row' }, [
								E('input', {
									type: 'number', min: 1, max: 4094,
									placeholder: _('e.g. 85 / 4000'),
									value: state.downstream_vid,
									disabled: !canEdit || busy ? '' : null,
									input: function(ev) {
										state.downstream_vid = ev.target.value.trim();
										var topo = wizardHost.querySelector('.tyf-iptv-topo');
										if (topo) topo.replaceWith(buildTopologyPreview());
									}
								}),
								state.upstream_tagged
									? E('button', {
										type: 'button',
										class: 'cbi-button tyf-iptv-same-vid',
										disabled: !canEdit || busy || !state.upstream_vid ? '' : null,
										click: function() {
											if (!state.upstream_vid) return;
											state.downstream_vid = state.upstream_vid;
											renderWizard();
										}
									}, _('Same as Uplink'))
									: null
							]),
							E('span', { class: 'tyf-iptv-hint' },
								_('Set equal to Uplink VLAN for passthrough, or a custom VLAN ID for L3FE hardware VLAN translation.'))
						]));

						lanGrid.push(E('div', { class: 'tyf-iptv-field' }, [
							E('label', {}, _('Downstream 802.1p Priority')),
							makePcpSelect(state.downstream_pcp, function(v) {
								state.downstream_pcp = v;
								renderWizard();
							}),
							E('span', { class: 'tyf-iptv-hint' }, _('Optional 802.1p priority for downstream IPTV VLAN frames.'))
						]));
					}

					bodyNodes.push(E('div', { class: 'tyf-iptv-grid' }, lanGrid));
				}

				/* L3 Proxy settings */
				if (state.mode === 'l3_proxy') {
					if (!iptvInit.omcproxy_installed) {
						bodyNodes.push(E('div', { class: 'tyf-iptv-banner is-warn' },
							_('omcproxy is not installed yet. Applying will prepare the IPTV uplink interface, fw4 multicast rules, and hardware offload; install the omcproxy package to activate IGMPv3/MLDv2 proxying.')));
					}

					var l3Grid = [
						E('div', { class: 'tyf-iptv-field' }, [
							E('label', {}, _('IPTV Uplink Protocol')),
							E('select', {
								disabled: !canEdit || busy ? '' : null,
								change: function(ev) {
									state.l3_proto = ev.target.value;
									renderWizard();
								}
							}, [
								E('option', { value: 'static', selected: state.l3_proto === 'static' ? '' : null }, _('Static Private IP (No Auth / EPON Common)')),
								E('option', { value: 'dhcp', selected: state.l3_proto === 'dhcp' ? '' : null }, _('DHCP / IPoE (Auto Obtain IP)')),
								E('option', { value: 'pppoe', selected: state.l3_proto === 'pppoe' ? '' : null }, _('PPPoE Dial-Up'))
							]),
							E('span', { class: 'tyf-iptv-hint' }, _('Configured with defaultroute=0 & peerdns=0 so Internet routing is unaffected.'))
						])
					];

					if (state.l3_proto === 'static') {
						l3Grid.push(E('div', { class: 'tyf-iptv-field' }, [
							E('label', {}, _('Static IPv4 / CIDR')),
							E('input', {
								type: 'text',
								placeholder: '10.254.254.2/30',
								value: state.l3_ipaddr,
								disabled: !canEdit || busy ? '' : null,
								input: function(ev) { state.l3_ipaddr = ev.target.value; }
							}),
							E('span', { class: 'tyf-iptv-hint' }, _('Local source IP used by omcproxy when sending IGMP Join upstream.'))
						]));
					} else if (state.l3_proto === 'dhcp') {
						l3Grid.push(E('div', { class: 'tyf-iptv-field' }, [
							E('label', {}, _('DHCP Option 60 (Vendor Class ID)')),
							E('input', {
								type: 'text',
								placeholder: _('Optional, e.g. CTC / ISP vendor string'),
								value: state.l3_vendorid,
								disabled: !canEdit || busy ? '' : null,
								input: function(ev) { state.l3_vendorid = ev.target.value; }
							})
						]));
						l3Grid.push(E('div', { class: 'tyf-iptv-field' }, [
							E('label', {}, _('DHCP Option 12 (Hostname)')),
							E('input', {
								type: 'text',
								placeholder: _('Optional'),
								value: state.l3_hostname,
								disabled: !canEdit || busy ? '' : null,
								input: function(ev) { state.l3_hostname = ev.target.value; }
							})
						]));
					} else if (state.l3_proto === 'pppoe') {
						l3Grid.push(E('div', { class: 'tyf-iptv-field' }, [
							E('label', {}, _('IPTV PPPoE Username')),
							E('input', {
								type: 'text',
								value: state.l3_username,
								disabled: !canEdit || busy ? '' : null,
								input: function(ev) { state.l3_username = ev.target.value; }
							})
						]));
						var pwFieldNodes = [
							E('label', {}, _('IPTV PPPoE Password')),
							E('input', {
								type: 'password',
								autocomplete: 'new-password',
								placeholder: iptvInit.l3_password_set
									? _('Saved (leave blank to keep current)')
									: _('Optional'),
								value: state.l3_password,
								disabled: !canEdit || busy || state.l3_password_clear ? '' : null,
								input: function(ev) {
									state.l3_password = ev.target.value;
									if (state.l3_password)
										state.l3_password_clear = false;
								}
							})
						];
						if (iptvInit.l3_password_set) {
							pwFieldNodes.push(E('label', { class: 'tyf-iptv-check' }, [
								E('input', {
									type: 'checkbox',
									checked: state.l3_password_clear ? '' : null,
									disabled: !canEdit || busy ? '' : null,
									change: function(ev) {
										state.l3_password_clear = ev.target.checked;
										if (state.l3_password_clear)
											state.l3_password = '';
										renderWizard();
									}
								}),
								E('span', { class: 'tyf-iptv-hint' }, _('Clear saved password'))
							]));
						}
						l3Grid.push(E('div', { class: 'tyf-iptv-field' }, pwFieldNodes));
					}

					l3Grid.push(E('div', { class: 'tyf-iptv-field' }, [
						E('label', {}, _('Multicast Rejoin / Query Interval (s)')),
						E('input', {
							type: 'number', min: 11, max: 31744,
							placeholder: _('e.g. 30 (blank = 125s default)'),
							value: state.l3_query_interval,
							disabled: !canEdit || busy ? '' : null,
							input: function(ev) { state.l3_query_interval = ev.target.value.trim(); }
						}),
						E('span', { class: 'tyf-iptv-hint' },
							_('Sets omcproxy option query_interval (11–31744s). Lowering to 30–60s refreshes IGMP membership before the 260s bridge aging timeout to prevent playback freezes.'))
					]));

					bodyNodes.push(E('div', { class: 'tyf-iptv-grid' }, l3Grid));
				}

				/* Hardware Multicast & IGMP options */
				var checks = [
					E('label', { class: 'tyf-iptv-check' }, [
						E('input', {
							type: 'checkbox',
							checked: state.mcast_hw ? '' : null,
							disabled: !canEdit || busy ? '' : null,
							change: function(ev) {
								state.mcast_hw = ev.target.checked;
								renderWizard();
							}
						}),
						E('span', {}, [
							E('strong', {}, _('Enable %s Hardware Multicast Replication (mcast_hw)').format(socName)),
							E('br'),
							E('span', { class: 'tyf-iptv-hint' },
								_('Offloads multicast video streams to L3FE Hash + NI_HV_MCE (~0% CPU) and automatically disables QoS v2 WAN idle multicast drop.'))
						])
					]),
					E('label', { class: 'tyf-iptv-check' }, [
						E('input', {
							type: 'checkbox',
							checked: state.igmp_snooping ? '' : null,
							disabled: !canEdit || busy ? '' : null,
							change: function(ev) {
								state.igmp_snooping = ev.target.checked;
								renderWizard();
							}
						}),
						E('span', {}, [
							E('strong', {}, state.mode === 'l3_proxy'
								? _('Enable IGMP Snooping on br-lan (Recommended)')
								: _('Enable IGMP Snooping on br-iptv (Required for L2 HW MCE)')),
							E('br'),
							E('span', { class: 'tyf-iptv-hint' },
								_('Tracks per-port memberships via switchdev MDB so multicast replicates only to subscribed wired ports instead of flooding.'))
						])
					])
				];

				if (state.mode !== 'l3_proxy') {
					checks.push(E('label', { class: 'tyf-iptv-check' }, [
						E('input', {
							type: 'checkbox',
							checked: state.multicast_querier ? '' : null,
							disabled: !canEdit || busy || !state.igmp_snooping ? '' : null,
							change: function(ev) { state.multicast_querier = ev.target.checked; }
						}),
						E('span', {}, [
							E('strong', {}, _('Enable Bridge Multicast Querier')),
							E('br'),
							E('span', { class: 'tyf-iptv-hint' },
								_('Sends periodic IGMP queries on br-iptv when the upstream OLT does not send queries.'))
						])
					]));
				}

				bodyNodes.push(E('div', { class: 'tyf-iptv-checks' }, checks));
			}

			bodyNodes.push(feedbackBox);

			var footerBtns = [];
			if (canEdit) {
				footerBtns.push(E('button', {
					type: 'button',
					class: 'cbi-button cbi-button-apply',
					disabled: busy ? '' : null,
					click: function() { applyConfig(null); }
				}, busy ? _('Applying...') : _('Apply IPTV Configuration')));

				if (iptvInit.has_managed_config) {
					footerBtns.push(E('button', {
						type: 'button',
						class: 'cbi-button cbi-button-reset',
						disabled: busy ? '' : null,
						click: function() {
							applyConfig({ mode: 'off', mcast_hw: false, upstream_tagged: true, l3_password_clear: true });
						}
					}, _('Clear Managed IPTV & Restore Ports')));
				}
			}
			bodyNodes.push(E('div', { class: 'tyf-iptv-footer' }, footerBtns));

			wizardHost.replaceChildren(status.card(
				_('IPTV VLAN / Dedicated Port / Single-Line Multiplexing'),
				status.badge(
					state.mode === 'off' ? _('Unconfigured')
						: state.mode === 'dedicated' ? _('Dedicated Port')
							: state.mode === 'single_line' ? _('Single-Line VLAN')
								: _('L3 Proxy (omcproxy)'),
					state.mode === 'off' ? 'muted' : 'good'
				),
				bodyNodes
			));
		}

		renderWizard();

		/* Native bridge multicast editor (preserved for fine-grained tuning) */
		var m = new form.Map('network', _('Multicast Settings on Existing Bridges'),
			_('Fine-tune Linux bridge IGMP snooping and querier flags directly on any existing bridge device.'));
		if (!L.hasViewPermission()) m.readonly = true;
		var bridges = uci.sections('network', 'device').filter(function(device) { return device.type === 'bridge'; });
		if (!bridges.length) this.handleSaveApply = this.handleSave = this.handleReset = null;
		bridges.forEach(function(bridge) {
			var s = m.section(form.NamedSection, bridge['.name'], 'device', bridge.name), o;
			o = s.option(form.DummyValue, '_ports', _('Bridge Ports'));
			o.cfgvalue = function() { return L.toArray(bridge.ports).join(' · ') || _('Unconfigured'); };
			o = s.option(form.Flag, 'igmp_snooping', 'IGMP snooping'); o.default = '0';
			o.description = _('Forward multicast based on group membership to avoid flooding all ports.');
			o = s.option(form.Flag, 'multicast_querier', _('Multicast Querier')); o.rmempty = false;
			o.cfgvalue = function(section) {
				return uci.get('network', section, 'multicast_querier') || uci.get('network', section, 'igmp_snooping') || '0';
			};
			o.description = _('Enable only if this bridge needs to send multicast queries locally (keep off on br-lan when using omcproxy).');
		});

		return m.render().then(function(bridgeForm) {
			return ui.page(
				_('IPTV & Multicast'),
				_('Configure IPTV VLAN passthrough, dedicated set-top box ports, single-line multiplexing, or L3 multicast proxy with %s hardware MCE offload.').format(socName),
				ponInitial,
				status.callStatus,
				function(next) {
					return E('div', {}, [
						renderHardwareCard(next, state.mode),
						status.card(_('OLT Multicast Channels'), null, ui.services(next, true))
					]);
				},
				E('div', {}, [
					wizardHost,
					E('section', { class: 'tyf-config' },
						bridges.length ? bridgeForm : ui.note(_('No native device-type bridges found yet. Edit legacy interface bridge configs in Interfaces.'))),
					E('div', { class: 'tyf-actions' }, [
						ui.link(_('Network Interfaces'), 'admin/network/network'),
						ui.link(_('Hardware Offload Settings'), 'admin/network/rtl9617c_offload')
					])
				])
			);
		});
	}
});
