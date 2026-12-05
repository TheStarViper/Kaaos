import {hexToRgb, toHex} from "../utils.mjs";

const DEFAULT_STOPS = [
	{pos: 0, color: "#f77fe9"},
	{pos: 1, color: "#2f7fe0"},
];

const MIN_STOPS = 2;
const DRAG_THRESHOLD = 4;
const MARKER_WIDTH = 24;
const REMOVE_DISTANCE = 40;
const HOVER_DELETE_DELAY = 700; //700ms
const MARKER_GAP = 10;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const closeOpenPicker = () =>
	customElements.get("color-picker-popover")?.openPicker?.togglePopover(false);

export function initGradientBarEditor({root}) {
	const track = root.querySelector(".gs-track");
	const bar = root.querySelector(".gs-bar");
	const mirrorInput = root.querySelector("#gs-mirror");
	const hoverLine = document.createElement("div");
	hoverLine.className = "gs-hover-line";
	track.append(hoverLine);

	let nextId = 1;
	let stops = DEFAULT_STOPS.map((s) => ({...s, id: nextId++}));
	const wraps = new Map(); // stop -> wrapper element

	const sorted = () => [...stops].sort((a, b) => a.pos - b.pos);
	const pct = (v) => `${(v * 100).toFixed(2)}%`;

	function colorAt(pos) {
		const s = sorted();
		if (pos <= s[0].pos) return s[0].color.slice(0, 7);
		if (pos >= s[s.length - 1].pos) return s[s.length - 1].color.slice(0, 7);

		for (let i = 0; i < s.length - 1; i++) {
			const a = s[i];
			const b = s[i + 1];
			if (pos >= a.pos && pos <= b.pos) {
				const t = b.pos === a.pos ? 0 : (pos - a.pos) / (b.pos - a.pos);
				const ca = hexToRgb(a.color);
				const cb = hexToRgb(b.color);
				return `#${[0, 1, 2].map((k) => toHex(ca[k] + (cb[k] - ca[k]) * t)).join("")}`;
			}
		}
		return s[0].color;
	}

	function publish() {
		const list = sorted()
			.map((s) => `${s.color} ${pct(s.pos)}`)
			.join(", ");
		bar.style.backgroundImage = `linear-gradient(to right,${list})`;

		const half = sorted().map((s) => `${s.color} ${pct(s.pos / 2)}`);
		const back = [...sorted()]
			.reverse()
			.map((s) => `${s.color} ${pct(1 - s.pos / 2)}`);
		const conic =
			mirrorInput && mirrorInput.checked ? [...half, ...back].join(", ") : list;
		const rootStyle = document.documentElement.style;
		rootStyle.setProperty("--gs", list);
		rootStyle.setProperty("--gs-conic", conic);
	}

	function removeStop(stop) {
		if (stops.length <= MIN_STOPS) return;
		closeOpenPicker();
		stops = stops.filter((s) => s !== stop);
		wraps.get(stop)?.remove();
		wraps.delete(stop);
		publish();
	}

	function isNearStop(x, width) {
		return stops.some((s) => Math.abs(s.pos * width - x) < MARKER_WIDTH / 2 + MARKER_GAP);
	}

	function createMarker(stop, {isNew = false} = {}) {
		const wrap = document.createElement("div");
		wrap.className = "gs-stop-wrap";

		const marker = document.createElement("button");
		marker.type = "button";
		marker.className = "gs-stop" + (isNew ? " is-new" : "");
		marker.setAttribute(
			"aria-label",
			"Color stop. Drag to move, click to change color, backspace to delete",
		);
		marker.style.setProperty("--stop", stop.color);
		marker.addEventListener("animationend", () =>
			marker.classList.remove("is-new"),
		);

		const picker = document.createElement("color-picker-popover");
		picker.setAttribute("popover-only", "");
		picker.setAttribute("value", stop.color);
		Object.assign(picker.style, {
			position: "absolute",
			left: "0",
			top: "16px",
			width: "0",
			height: "0",
			display: "block",
		});

		function syncFromPicker() {
			const value = picker.value;
			if (!value || value === stop.color) return;
			stop.color = value;
			marker.style.setProperty("--stop", value);
			publish();
		}

		for (const type of [
			"change",
			"input",
			"click",
			"pointerup",
			"keyup",
			"focusout",
		]) {
			picker.addEventListener(type, syncFromPicker);
		}

		function place() {
			wrap.style.left = pct(stop.pos);
			picker.classList.toggle("flip-x", stop.pos > 0.5);
		}

		function openPicker() {
			closeOpenPicker();
			picker.togglePopover?.(true);
		}

		let drag = null;
		let swallowClick = false;

		function beginDrag(e, {openOnRelease = false} = {}) {
			swallowClick = false;
			const r = bar.getBoundingClientRect();
			drag = {
				startX: e.clientX,
				startY: e.clientY,
				offX: r.left + stop.pos * r.width - e.clientX,
				moved: false,
				removing: false,
				openOnRelease,
			};
			marker.setPointerCapture(e.pointerId);
		}

		marker.addEventListener("pointerdown", (e) => {
			if (e.button !== 0) return;
			beginDrag(e);
		});

		marker.addEventListener("pointermove", (e) => {
			if (!drag) return;
			if (!drag.moved) {
				if (
					Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) <
					DRAG_THRESHOLD
				)
					return;
				drag.moved = true;
				marker.classList.add("is-dragging");
				closeOpenPicker();
			}

			const r = bar.getBoundingClientRect();
			stop.pos = clamp((e.clientX + drag.offX - r.left) / r.width, 0, 1);

			const away =
				e.clientY < r.top - REMOVE_DISTANCE ||
				e.clientY > r.bottom + 30 + REMOVE_DISTANCE;
			drag.removing = away && stops.length > MIN_STOPS;
			marker.classList.toggle("is-removing", drag.removing);

			place();
			publish();
		});

		const endDrag = (e) => {
			if (!drag) return;
			const {moved, removing, openOnRelease} = drag;
			drag = null;
			marker.classList.remove("is-dragging", "is-removing");
			if (marker.hasPointerCapture(e.pointerId))
				marker.releasePointerCapture(e.pointerId);

			swallowClick = moved || openOnRelease;
			setTimeout(() => (swallowClick = false), 50);

			if (moved && removing) {
				removeStop(stop);
			} else if (!moved && openOnRelease && e.type === "pointerup") {
				setTimeout(openPicker, 0);
			}
		};

		marker.addEventListener("pointerup", endDrag);
		marker.addEventListener("pointercancel", endDrag);

		marker.addEventListener("click", (e) => {
			e.stopPropagation();
			if (swallowClick) {
				swallowClick = false;
				return;
			}
			picker.togglePopover?.();
		});

		marker.addEventListener("keydown", (e) => {
			if (e.key === "Delete" || e.key === "Backspace") {
				e.preventDefault();
				removeStop(stop);
				return;
			}

			const step = e.shiftKey ? 0.05 : 0.01;
			const delta = {
				ArrowLeft: -step,
				ArrowRight: step,
				ArrowDown: -step,
				ArrowUp: step,
			}[e.key];
			if (delta === undefined) return;

			e.preventDefault();
			stop.pos = clamp(stop.pos + delta, 0, 1);
			place();
			publish();
		});

		const del = document.createElement("button");
		del.type = "button";
		del.className = "gs-delete";
		del.tabIndex = -1;
		del.setAttribute("aria-label", "Delete color stop");
		del.textContent = "x";

		let hoverTimer = null;
		const hideDelete = () => {
			clearTimeout(hoverTimer);
			wrap.classList.remove("show-delete");
		};

		wrap.addEventListener("pointerenter", (e) => {
			if (e.pointerType === "touch") return;
			clearTimeout(hoverTimer);
			hoverTimer = setTimeout(() => {
				if (stops.length > MIN_STOPS && !drag)
					wrap.classList.add("show-delete");
			}, HOVER_DELETE_DELAY);
		});
		wrap.addEventListener("pointerleave", hideDelete);
		marker.addEventListener("pointerdown", hideDelete);

		del.addEventListener("pointerdown", (e) => e.stopPropagation());
		del.addEventListener("click", (e) => {
			e.stopPropagation();
			removeStop(stop);
		});

		wrap.append(marker, del, picker);
		track.append(wrap);
		wraps.set(stop, wrap);
		place();

		return {beginDrag};
	}

	bar.addEventListener("pointermove", (e) => {
		const r = bar.getBoundingClientRect();
		const x = e.clientX - r.left;

		if (isNearStop(x, r.width)) {
			hoverLine.classList.remove("is-visible");
			return;
		}
		const pos = clamp(x / r.width, 0, 1);
		hoverLine.classList.add("is-visible");
		hoverLine.style.left = pct(pos);
		hoverLine.style.setProperty("--hover-color", colorAt(pos));
	});

	bar.addEventListener("pointerleave", () =>
		hoverLine.classList.remove("is-visible"),
	);

	bar.addEventListener("pointerdown", (e) => {
		if (e.button !== 0) return;
		const r = bar.getBoundingClientRect();
		const x = e.clientX - r.left;
		if (isNearStop(x, r.width)) return;

		e.preventDefault();
		closeOpenPicker();
		hoverLine.classList.remove("is-visible");

		const pos = clamp(x / r.width, 0, 1);
		const stop = {id: nextId++, pos, color: colorAt(pos)};
		stops.push(stop);

		const m = createMarker(stop, {isNew: true});
		publish();
		m.beginDrag(e, {openOnRelease: true});
	});

	if (mirrorInput) mirrorInput.addEventListener("change", publish);

	stops.forEach((s) => createMarker(s));
	publish();

	return {
		getStops: () => sorted().map(({pos, color}) => ({pos, color})),
		getMirror: () => !!(mirrorInput && mirrorInput.checked),
	};
}
