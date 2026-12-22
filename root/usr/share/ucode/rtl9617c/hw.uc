// SPDX-License-Identifier: GPL-2.0-or-later
'use strict';

import { readfile, glob } from 'fs';

let _soc_cache = null;
let _cpu_topo_cache = null;

/**
 * Read and trim a sysfs/procfs text file, returning null when absent.
 */
export function read_text(path) {
	let text = readfile(path);
	return text == null ? null : trim(text);
};

/**
 * Read a base-10 integer from a sysfs/procfs file, returning null when invalid.
 */
export function read_int(path) {
	let text = read_text(path);
	return text == null || !match(text, /^-?[0-9]+$/) ? null : +text;
};

/**
 * Parse whitespace-separated key=value tokens into an object.
 */
export function parse_fields(text) {
	if (text == null)
		return null;
	let result = {};
	for (let token in split(trim(text), /\s+/)) {
		let position = index(token, '=');
		if (position > 0)
			result[substr(token, 0, position)] = substr(token, position + 1);
	}
	return result;
};

/**
 * Inspect kernel hardware RNG and entropy pool state without side effects.
 */
export function read_entropy() {
	let hw = '/sys/class/misc/hw_random/';
	let current = read_text(hw + 'rng_current');
	let avail_raw = read_text(hw + 'rng_available');
	let available = [];

	if (avail_raw != null && avail_raw != '') {
		for (let item in split(avail_raw, /\s+/)) {
			if (item != '' && item != 'none')
				push(available, item);
		}
	}

	let active = current != null && current != '' && current != 'none';
	return {
		status: active ? 'active' : 'unavailable',
		active: active,
		current: active ? current : (current == 'none' ? 'none' : null),
		available: available,
		quality: active ? read_int(hw + 'rng_quality') : null,
		entropy_avail: read_int('/proc/sys/kernel/random/entropy_avail'),
		poolsize: read_int('/proc/sys/kernel/random/poolsize')
	};
};

/**
 * Detect actual silicon SoC identity from Linux soc_device sysfs (/sys/devices/soc0/*),
 * falling back to device-tree compatible (e.g. realtek,rtl9615c -> RTL9615C).
 */
export function read_soc_info() {
	if (_soc_cache != null)
		return _soc_cache;
	let machine = read_text('/sys/devices/soc0/machine');
	if (machine == null || machine == '' || machine == '<Unknown>') {
		machine = null;
		let compat = readfile('/proc/device-tree/compatible') || '';
		for (let c in split(compat, '\0')) {
			let m = match(c, /^realtek,(rtl[0-9a-z-]+|ca[0-9a-z-]+)$/i);
			if (m != null) {
				machine = uc(m[1]);
				break;
			}
		}
	}
	let family = read_text('/sys/devices/soc0/family');
	let revision = read_text('/sys/devices/soc0/revision');
	_soc_cache = {
		machine: machine || 'RTL9617C',
		family: (family != null && family != '') ? family : 'Taurus',
		revision: (revision != null && revision != '') ? revision : null
	};
	return _soc_cache;
};

/**
 * Count online/present CPU cores and detect ARM microarchitecture from /proc/cpuinfo.
 */
export function read_cpu_topology() {
	if (_cpu_topo_cache != null)
		return _cpu_topo_cache;
	let cores = 0;
	let online = read_text('/sys/devices/system/cpu/online');
	if (online != null && online != '') {
		for (let part in split(online, ',')) {
			let m = match(trim(part), /^([0-9]+)-([0-9]+)$/);
			if (m != null)
				cores += (+m[2] - +m[1] + 1);
			else if (match(trim(part), /^[0-9]+$/) != null)
				cores++;
		}
	}
	if (cores <= 0)
		cores = length(glob('/sys/devices/system/cpu/cpu[0-9]*'));

	let arch = 'Cortex-A55';
	let cpuinfo = readfile('/proc/cpuinfo') || '';
	for (let line in split(cpuinfo, '\n')) {
		let m = match(trim(line), /^CPU part\s*:\s*0x([0-9a-fA-F]+)$/);
		if (m != null) {
			let pid = lc(m[1]);
			if (pid == 'd05') arch = 'Cortex-A55';
			else if (pid == 'd03') arch = 'Cortex-A53';
			else if (pid == 'd07') arch = 'Cortex-A57';
			else if (pid == 'd08') arch = 'Cortex-A72';
			else if (pid == 'd04') arch = 'Cortex-A35';
			else if (pid == 'd0b') arch = 'Cortex-A76';
			else arch = 'ARMv8';
			break;
		}
	}

	let rel = read_text('/sys/devices/system/cpu/cpufreq/policy0/related_cpus');
	let shared_clock = true;
	if (rel != null && rel != '' && cores > 0)
		shared_clock = length(split(rel, /\s+/)) >= cores;

	_cpu_topo_cache = { cores, arch, shared_clock };
	return _cpu_topo_cache;
};
