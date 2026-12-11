// SPDX-License-Identifier: GPL-2.0-or-later
'use strict';
'require baseclass';
'require rpc';
'require view.status.include.10_system as systemInclude';

var callHardwareStatus = rpc.declare({
	object: 'luci.rtl9617c-system',
	method: 'status',
	expect: { '': {} },
	reject: true
});

function formatTemperature(hardware) {
	if (hardware && hardware.temperature_error)
		return _('Temperature read error');

	if (!hardware || hardware.temperature_mC == null)
		return _('Temperature unavailable');

	var tempMc = Number(hardware.temperature_mC);
	if (!isFinite(tempMc))
		return _('Temperature unavailable');

	return (tempMc / 1000).toFixed(1) + '°C';
}

if (systemInclude && !systemInclude.__rtl9617cPatched &&
	typeof(systemInclude.load) === 'function' &&
	typeof(systemInclude.render) === 'function') {
	var origLoad = systemInclude.load;
	var origRender = systemInclude.render;

	systemInclude.__rtl9617cPatched = true;

	systemInclude.load = function() {
		return Promise.all([
			origLoad.call(this),
			callHardwareStatus().catch(function(error) {
				return { temperature_error: (error && error.message) || 'RPC error' };
			})
		]).then(function(results) {
			return {
				__rtl9617cWrapper: true,
				orig: results[0],
				hardware: results[1]
			};
		});
	};

	systemInclude.render = function(data) {
		var wrapped = (data && data.__rtl9617cWrapper === true);
		var origData = wrapped ? data.orig : data;
		var hardware = wrapped ? data.hardware : null;
		var table = origRender.call(this, origData);

		if (table && typeof(table.querySelectorAll) === 'function') {
			var label = _('Target Platform');
			var rows = table.querySelectorAll('tr, .tr');

			for (var i = 0; i < rows.length; i++) {
				var cells = rows[i].querySelectorAll('td, .td');
				if (cells.length >= 2 && cells[0].textContent.trim() === label) {
					cells[1].textContent = 'Realtek/RTL9617C (' + formatTemperature(hardware) + ')';
					break;
				}
			}
		}

		return table;
	};
}

return baseclass.extend({
	title: '',
	render: function() {
		return null;
	}
});
