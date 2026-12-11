import { mulberry32,renderToPng } from "../utils.mjs";

export async function renderPolkaPng({
    width,
    height,
    background,
    dotColor,
    amount = 30,
    variance = .3,
    overlap = false,
    seed,
}){
    const rand = mulberry32(seed??Math.floor(Math.random()*2**32));
    const area = width* height;
    
    const count = Math.max(1,Math.round((amount*5*area)/(800*600)));
    const r0 = 0.35*Math.sqrt(area/count);
    const radii = Array.from({length: count},()=>
        Math.max(0.5,r0*(1+variance*0.9*(rand()*2-1))),
    ).sort((a,b)=>b-a);

    const dots = [];
    if (overlap){
        for (const r of radii){
            dots.push({x:rand()*width,y:rand()*height,r});
        }
    } else{
        const cell = Math.max(1,radii[0]*2);
        const gw = Math.ceil(width/cell)+1;
        const gh = Math.ceil(height/cell)+1;
        const grid = new Array(gw*gh);

        for(const r of radii){
            for (let attempt = 0; attempt<40; attempt++){
                const x = rand()*width;
                const y = rand()*height;
                const cx = Math.floor(x/cell);
                const xy = Math.floor(y/cell);
                let clear = true;

                search: for (let j = cy-1; j<=cy+1;j++){
                    if (j<0||j>=gh)continue;
                    for (let i = cx -1; i<=cx+1;i++){
                        if (i<0||i>=gw) continue;
                        const bucket = grid[j*gw+i];
                        if (!bucket) continue;
                        for (const d of bucket){
                            if (Math.hypot(x-d.x,y-d.y)<r+d.r){
                                clear = false;
                                break search;
                            }
                        }
                    }
                }
                if (clear){
                    const dot = {x,y,r};
                    dots.push(dot);
                    (grid[cy*gw+cx]||=[]).push(dot);
                    break;
                }
            }
        }
    }

    return renderToPng(width,height,(ctx)=>{
        ctx.fillStyle = background;
        ctx.fillRect(0,0,width,height);

        ctx.fillStyle = dotColor;
        ctx.beginPath();
        for (const {x,y,r} of dots){
            ctx.moveTo(x+r,y);
            ctx.arc(x,y,r,0,Math.PI*2);
        }
        ctx.fill();
    });
}