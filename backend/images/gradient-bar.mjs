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
        
    }
}