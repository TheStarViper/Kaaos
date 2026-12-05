import { hexToRgb,toHex } from "../utils.mjs";

const DEFAULT_STOPS = [
    { pos: 0, color: "#f77fe9" },
    { pos: 1, color: "#2f7fe0" },
];

const MIN_STOPS = 2;
const DRAG_THRESHOLD = 4;
const MARKER_WIDTH = 24;
const REMOVE_DISTANCE = 40;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function initGradientBarEditor({root}){
    const track = root.querySelector(".gs-track");
    const bar = root.querySelector(".gs-bar");
    const mirrorInput = root.querySelector("#gs-mirror");
    const hoverLine = document.createElement("div");
    hoverLine.className = "gs-hover-line";
    track.append(hoverLine);

    let nextId = 1;
    let stops = DEFAULT_STOPS.map((s)=>({...s,id:nextId++}));

    const sorted = () => [...stops].sort((a,b)=>a.pos-b.pos);
    const pct = (v) =>`${(v * 100).toFixed(2)}%`;

    function colorAt(pos){
        const s = sorted();
        if (pos<=s[0].pos){
            return s[0].color.slice(0,7);
        }

        if(pos>=s[s.length-1].pos){
            return s[s.length-1].color.slice(0,7);
        }

        for(let i = 0; i<s.length-1; i++){
            const a = s[i];
            const b = s[i+1];
            if (pos>=a.pos&&pos<=b.pos){
                const t = b.pos===a.pos?0:(pos-a.pos)/(b.pos-a.pos);
                const ca = hexToRgb(a.color);
                const cb = hexToRgb(b.color);
                return `#${[0, 1, 2].map((k) => toHex(ca[k] + (cb[k] - ca[k]) * t)).join("")}`;
            }
        }
        return s[0].color;
    }

    function publish(){
        const list = sorted().map((s) => `${s.color} ${pct(s.pos)}`).join(", ");
        bar.style.backgroundImage = `linear-gradient(to right,${list})`;

        const half = sorted().map((s)=>`${s.color} ${pct(s.pos / 2)}`);
        const back = [...sorted()].reverse().map((s)=>`${s.color} ${pct(1 - s.pos / 2)}`);
        const conic = mirrorInput && mirrorInput.checked ? [...half,...back].join(", ") : list;
        const rootStyle = document.documentElement.style;
        rootStyle.setProperty("--gs",list);
        rootStyle.setProperty("--gs-conic",conic);
    }

    function removeStop(stop){
        if (stops.length <= MIN_STOPS){
            return;
        }

        customElements.get("color-picker-popover")?.openPicker?.togglePopover(false);
        stops = stops.filter((s)=>s!==stop);
        rebuild();
    }

    function createMarker(stop){
        const wrap = document.createElement("div");
        wrap.className = "gs-stop-wrap";

        const marker = document.createElement("button");
        marker.type = "button";
        marker.className = "gs-stop";
        marker.setAttribute("aria-label","Color stop. Drag to move, click to change color, backspace to delete");
        marker.style.setProperty("--stop",stop.color);

        const picker = document.createElement("color-picker-popover");
        picker.setAttribute("popover-only","");
        picker.setAttribute("value",stop.color);
        Object.assign(picker.style,{position:"absolute",left:"0",top: "16px",width: "0",height:"0",display:"block"});

        function syncFromPicker(){
            const value = picker.value;
            if (!value || value ===stop.color){
                return;
            }

            stop.color = value;
            marker.style.setProperty("--stop",value);
            publish();
        }

        for(const type of ["change","input","click","pointerup","keyup","focusout"]){
            picker.addEventListener(type,syncFromPicker);
        }

        function place(){
            wrap.style.left = pct(stop.pos);
            picker.classList.toggle("flip-x",stop.pos>0.5);
        }

        let drag = null;
        let swallowClick=false;

        marker.addEventListener("pointerdown",(e)=>{
            if (e.button !==0){
                return
            }

            swallowClick = false;
            const r = bar.getBoundingClientRect();
            drag = {
                startX: e.clientX,
                startY: e.clientY,
                offX: (r.left+stop.pos*r.width)-e.clientX,
                moved: false,
                removing: false,
            };
            marker.setPointerCapture(e.pointerId);
        });

        marker.addEventListener("pointermove",(e)=>{
            if(!drag){
                return;
            }
            if (!drag.moved){
                if (Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<DRAG_THRESHOLD){
                    return;
                }
                drag.moved = true;
                marker.classList.add("is-dragging");
                customElements.get("color-picker-popover")?.openPicker?.togglePopover(false);
            }

            const r = bar.getBoundingClientRect();
            stop.pos = clamp((e.clientX+drag.offX-r.left)/r.width,0,1);

            const away = e.clientY <r.top-REMOVE_DISTANCE||e.clientY>r.bottom+30+REMOVE_DISTANCE;
            drag.removing = away&&stops.length>MIN_STOPS;
            marker.classList.toggle("is-removing",drag.removing);
            
            place();
            publish();
        });

        const endDrag = (e) =>{
            if (!drag){
                return;
            }
            const {moved,removing} = drag;
            swallowClick = moved;
            drag = null;
            marker.classList.remove("is-dragging","is-removing");
            if (marker.hasPointerCapture(e.pointerId)){
                marker.releasePointerCapture(e.pointerId);
            }
            if (moved && removing){
                removeStop(stop);
            }
        };

        marker.addEventListener("pointerup",endDrag);
        marker.addEventListener("pointercancel",endDrag);

        marker.addEventListener("click",(e)=>{
            e.stopPropagation();
            if (swallowClick){
                swallowClick = false;
                return;
            }
            picker.togglePopover?.();
        });

        marker.addEventListener("keydown",(e)=>{
            if (e.key==="Delete"||e.key==="Backspace"){
                e.preventDefault();
                removeStop(stop);
                return;
            }

            const step = e.shiftKey ? 0.05 : 0.01;
            const delta = {ArrowLeft: -step, ArrowRight: step, ArrowDown: -step, ArrowUp: step}[e.key];
            if (delta ===undefined){
                return;
            }

            e.preventDefault();
            stop.pos = clamp(stop.pos + delta,0,1);
            place();
            publish();
        });

        wrap.append(marker,picker);
        track.append(wrap);
        place();
    }

    function rebuild(){
        track.querySelectorAll(".gs-stop-wrap").forEach((el)=>el.remove());
        track.append(hoverLine);
        stops.forEach(createMarker);
        publish();
    }

    bar.addEventListener("pointermove",(e)=>{
        const r = bar.getBoundingClientRect();
        const x = e.clientX - r.left;
        const tooClose = stops.some((s)=>Math.abs(s.pos*r.width-x)<MARKER_WIDTH/2);

        if (tooClose){
            hoverLine.style.display = "none";
            return;
        }
        const pos = clamp(x/r.width,0,1);
        hoverLine.style.display = "block";
        hoverLine.style.left = pct(pos);
        hoverLine.style.setProperty("--hover-color",colorAt(pos));
    });

    bar.addEventListener("pointerleave",()=>{
        hoverLine.style.display = "none";
    });

    bar.addEventListener("click",(e)=>{
        const r = bar.getBoundingClientRect();
        const x = e.clientX - r.left;
        if (stops.some((s)=> Math.abs(s.pos*r.width-x)<MARKER_WIDTH/2)){
            return;
        }

        const pos = clamp(x/r.width,0,1);
        stops.push({id: nextId++,pos,color: colorAt(pos)});
        rebuild();
    });

    if (mirrorInput){
        mirrorInput.addEventListener("change",publish);
    }
    rebuild();

    return{
        getStops: ()=> sorted().map(({pos,color})=>({pos,color})),
        getMirror: ()=> !!(mirrorInput&&mirrorInput.checked),
    };
}