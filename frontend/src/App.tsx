import { useEffect, useRef, useState } from "react";
import fragShaderSource from "./shader.glsl?raw";

type BlockKey = "wool" | "wood" | "terracotta" | "endstone" | "glass" | "blastglass" | "obsidian";
type ToolTier = "wood" | "stone" | "iron" | "gold" | "diamond";

interface BlockMeta {
  name: string;
  color: string;
  shade: string;
  hardness: number;
  tool: "shears" | "axe" | "pickaxe" | "none";
  blastRes: number;
}

const BLOCKS: Record<BlockKey, BlockMeta> = {
  wool: { name: "Wool", color: "#3b82f6", shade: "#1d4ed8", hardness: 0.8, tool: "shears", blastRes: 0.8 },
  wood: { name: "Oak planks", color: "#b88446", shade: "#8a5c28", hardness: 2.0, tool: "axe", blastRes: 3.0 },
  terracotta: { name: "Terracotta", color: "#9a4d3b", shade: "#733426", hardness: 1.25, tool: "pickaxe", blastRes: 4.2 },
  endstone: { name: "End stone", color: "#e6df9c", shade: "#bfb66b", hardness: 3.0, tool: "pickaxe", blastRes: 9.0 },
  glass: { name: "Glass", color: "#bae6fd", shade: "#7dd3fc", hardness: 0.3, tool: "none", blastRes: 0.3 },
  blastglass: { name: "Blast-proof glass", color: "#64748b", shade: "#475569", hardness: 0.6, tool: "none", blastRes: 999 },
  obsidian: { name: "Obsidian", color: "#3b1d5e", shade: "#230f3b", hardness: 50.0, tool: "pickaxe", blastRes: 1200 },
};

const TIERS: { key: ToolTier; label: string; speed: number }[] = [
  { key: "wood", label: "Wooden", speed: 2 },
  { key: "stone", label: "Stone", speed: 4 },
  { key: "iron", label: "Iron", speed: 6 },
  { key: "gold", label: "Golden", speed: 12 },
  { key: "diamond", label: "Diamond", speed: 8 },
];

const ROMAN = ["None", "I", "II", "III", "IV", "V"];

function calcHand(key: BlockKey): number {
  if (key === "wool") return 1.2;
  if (key === "glass") return 0.45;
  if (key === "blastglass") return 0.9;
  if (key === "wood") return 3.0;
  return +(BLOCKS[key].hardness * 5).toFixed(2);
}

function calcTool(key: BlockKey, tier: ToolTier, eff: number): number {
  const b = BLOCKS[key];
  if (b.tool === "none") return calcHand(key);
  if (b.tool === "shears") return 0.25;
  if (key === "obsidian" && tier !== "diamond") return +(b.hardness * 5).toFixed(2);

  let speed = TIERS.find((t) => t.key === tier)?.speed ?? 8;
  if (eff > 0) speed += eff * eff + 1;
  const raw = (b.hardness * 1.5) / speed;
  return Math.max(0.05, +(Math.ceil(raw * 20) / 20).toFixed(2));
}

function computeTntLocal(layers: BlockKey[]) {
  const remaining = [...layers];
  let count = 0;
  while (remaining.length > 0) {
    const outer = remaining[remaining.length - 1];
    if (outer === "blastglass" || outer === "obsidian") return { immune: true, count: 0 };
    count++;
    if (BLOCKS[outer].blastRes >= 9.0) {
      remaining.pop();
    } else {
      while (remaining.length > 0 && BLOCKS[remaining[remaining.length - 1]].blastRes < 9.0) {
        remaining.pop();
      }
    }
  }
  return { immune: false, count };
}
export default function App() {
  const [layers, setLayers] = useState<BlockKey[]>(["endstone", "wood", "wool"]);
  const [toolTier, setToolTier] = useState<ToolTier>("diamond");
  const [efficiency, setEfficiency] = useState<number>(0);
  const [blasting, setBlasting] = useState<boolean>(false);
  const [stats, setStats] = useState({ totalHand: 19.2, totalTool: 1.25, totalTnt: 2, immune: false });

  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const blastStampRef = useRef<number>(-10);

  useEffect(() => {
    const canvas = glCanvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl");
    if (!gl) return;

    const vertSrc = `attribute vec2 a_pos; void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`;
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };

    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vertSrc));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fragShaderSource));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const resLoc = gl.getUniformLocation(prog, "u_resolution");
    const timeLoc = gl.getUniformLocation(prog, "u_time");
    const blastLoc = gl.getUniformLocation(prog, "u_blastTime");

    let raf = 0;
    const render = (now: number) => {
      const sec = now * 0.001;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(resLoc, canvas.width, canvas.height);
      gl.uniform1f(timeLoc, sec);
      gl.uniform1f(blastLoc, blastStampRef.current);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    let active = true;
    const localHand = +layers.reduce((acc, k) => acc + calcHand(k), 0).toFixed(1);
    const localTool = +layers.reduce((acc, k) => acc + calcTool(k, toolTier, efficiency), 0).toFixed(2);
    const tnt = computeTntLocal(layers);
    setStats({ totalHand: localHand, totalTool: localTool, totalTnt: tnt.count, immune: tnt.immune });

    fetch("http://localhost:8000/api/calculate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ layers, tool_tier: toolTier, efficiency }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (active && typeof data.total_hand === "number") {
          setStats({
            totalHand: data.total_hand,
            totalTool: data.total_tool,
            totalTnt: data.total_tnt,
            immune: data.immune,
          });
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [layers, toolTier, efficiency]);
  const handleBlast = () => {
    blastStampRef.current = performance.now() * 0.001;
    setBlasting(true);
    setTimeout(() => setBlasting(false), 650);
  };

  const handleSelectBlock = (actualIdx: number, blockKey: BlockKey) => {
    setLayers((prev) => prev.map((item, idx) => (idx === actualIdx ? blockKey : item)));
  };

  const handleAddLayer = () => {
    setLayers((prev) => (prev.length < 5 ? [...prev, "wool"] : prev));
  };

  const handleRemoveLayer = () => {
    setLayers((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  };

  const blockSize = 32;
  const floorY = 235;
  const centerX = 230;
  const tierLabel = TIERS.find((t) => t.key === toolTier)?.label ?? "Diamond";

  return (
    <div className="min-h-screen flex justify-center py-10 px-5">
      <div className="w-full max-w-[1040px]">
        <header className="mb-7">
          <div className="text-xs font-extrabold tracking-[2px] text-sky-400 mb-1.5">08 · BED LAB</div>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-none">
            BUILD A BED DEFENCE
          </h1>
          <p className="text-[#7c8ba6] max-w-[640px] mt-3 leading-relaxed text-[15px]">
            Every Bedwars game starts the same way: wrap your bed in blocks before someone comes for it.
            I made this to work out how long a defence really holds. Stack up to five layers and see the
            time with bare hands, with tools, and how much TNT it takes.
          </p>
        </header>

        <main className="bg-[#090f1c] border border-[#19243b] rounded-2xl p-5 shadow-2xl">
          <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-4.5 mb-4.5">
            <div className="bg-[#060a14] border border-[#19243b] rounded-xl p-3.5 flex flex-col justify-between">
              <div className="relative border border-[#121c30] rounded-lg overflow-hidden h-[265px]">
                <canvas
                  ref={glCanvasRef}
                  width={460}
                  height={265}
                  className="absolute inset-0 w-full h-full pointer-events-none"
                />
                <svg viewBox="0 0 460 265" className="relative w-full h-full block pointer-events-none">
                  <rect x="26" y={floorY} width="408" height="3" rx="1.5" fill="#1e3a5f" />

                  {[...layers].reverse().map((_, revIdx) => {
                    const layerIdx = layers.length - 1 - revIdx;
                    const dist = layerIdx + 1;
                    const key = layers[layerIdx];
                    const block = BLOCKS[key];
                    const destructible = key !== "blastglass" && key !== "obsidian";
                    const cells = [];

                    for (let dy = 0; dy <= dist; dy++) {
                      for (let dx = -dist - 1; dx <= dist; dx++) {
                        const dLeft = Math.abs(dx - -1) + dy;
                        const dRight = Math.abs(dx - 0) + dy;
                        if (Math.min(dLeft, dRight) === dist) {
                          const px = centerX + dx * blockSize;
                          const py = floorY - (dy + 1) * blockSize;
                          const sx = blasting && destructible ? dx * 26 : 0;
                          const sy = blasting && destructible ? -(dy + 1) * 24 : 0;

                          cells.push(
                            <rect
                              key={`${layerIdx}-${dx}-${dy}`}
                              x={px + 1}
                              y={py + 1}
                              width={blockSize - 2}
                              height={blockSize - 2}
                              rx="2"
                              fill={block.color}
                              stroke={block.shade}
                              strokeWidth="2"
                              style={{
                                transition: "all 0.3s cubic-bezier(0.22, 1, 0.36, 1)",
                                transform: `translate(${sx}px, ${sy}px)`,
                                opacity: blasting && destructible ? 0 : 1,
                              }}
                            />
                          );
                        }
                      }
                    }
                    return cells;
                  })}

                  <rect x={centerX - blockSize + 1} y={floorY - 17} width="18" height="16" fill="#f8fafc" />
                  <rect x={centerX - blockSize + 19} y={floorY - 17} width={blockSize * 2 - 20} height="16" fill="#3b82f6" />
                  <rect x={centerX - blockSize + 1} y={floorY - 5} width={blockSize * 2 - 2} height="4" fill="#78350f" />
                </svg>
              </div>

              <div className="flex justify-between items-center mt-3.5 px-1 text-xs text-[#7c8ba6]">
                <span>
                  Cross-section · {layers.length} layer{layers.length > 1 ? "s" : ""}
                </span>
                <button
                  type="button"
                  onClick={handleBlast}
                  className="bg-gradient-to-r from-sky-500 to-sky-400 text-slate-950 font-extrabold px-4.5 py-1.5 rounded-full shadow-[0_0_20px_rgba(56,189,248,0.28)] hover:scale-105 active:scale-95 transition cursor-pointer"
                >
                  Blast it
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-3.5">
              <div className="bg-[#0c1322] border border-[#19243b] rounded-xl p-5 flex-1 flex flex-col justify-center">
                <div className="text-[11px] font-extrabold tracking-wider text-[#7c8ba6]">BARE HANDS</div>
                <div className="text-3xl font-black my-1">{stats.totalHand.toFixed(1)} S</div>
                <div className="text-xs text-[#7c8ba6]">Punching straight down, one block per layer</div>
              </div>

              <div className="bg-[#0c1322] border border-[#19243b] rounded-xl p-5 flex-1 flex flex-col justify-center">
                <div className="text-[11px] font-extrabold tracking-wider text-[#7c8ba6]">WITH TOOLS</div>
                <div className="text-3xl font-black my-1">{stats.totalTool.toFixed(2)} S</div>
                <div className="text-xs text-[#7c8ba6]">
                  {tierLabel} tier, {efficiency > 0 ? `Efficiency ${ROMAN[efficiency]}` : "no enchants"}, best tool per block
                </div>
              </div>

              <div className="bg-[#0c1322] border border-[#19243b] rounded-xl p-5 flex-1 flex flex-col justify-center">
                <div className="text-[11px] font-extrabold tracking-wider text-[#7c8ba6]">TNT</div>
                <div className="text-3xl font-black my-1">
                  {stats.immune ? "IMMUNE" : `${stats.totalTnt} TNT`}
                </div>
                <div className="text-xs text-[#7c8ba6]">
                  {stats.immune
                    ? "Blast-proof glass or Obsidian blocks TNT"
                    : `${stats.totalTnt * 4} s of fuses (4 s each), one after another`}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-4.5">
            <div className="flex flex-col gap-3.5">
              {[...layers].reverse().map((_, displayIdx) => {
                const actualIdx = layers.length - 1 - displayIdx;
                const selected = layers[actualIdx];
                const b = BLOCKS[selected];
                let role = "Middle layer";
                if (layers.length === 1) role = "Only layer (touching the bed)";
                else if (displayIdx === 0) role = "Outer layer";
                else if (displayIdx === layers.length - 1) role = "Inner layer (touching the bed)";

                const bestToolText =
                  b.tool === "shears"
                    ? "Shears"
                    : b.tool === "none"
                    ? "Hand"
                    : `${tierLabel} ${b.tool}`;

                return (
                  <div key={actualIdx} className="bg-[#0c1322] border border-[#19243b] rounded-xl p-4">
                    <div className="flex items-center gap-2 text-sm font-bold mb-3">
                      <span className="text-sky-400 font-extrabold text-xs">0{displayIdx + 1}</span>
                      <span>{role}</span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(BLOCKS) as BlockKey[]).map((k) => {
                        const info = BLOCKS[k];
                        const active = k === selected;
                        return (
                          <button
                            type="button"
                            key={k}
                            onClick={() => handleSelectBlock(actualIdx, k)}
                            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                              active
                                ? "border-[1.5px] border-sky-400 bg-[#0b1c33] text-white shadow-[0_0_14px_rgba(56,189,248,0.28)]"
                                : "border border-[#1b2740] bg-[#080e1a] text-slate-300 hover:border-slate-500"
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-[2px] inline-block"
                              style={{ backgroundColor: info.color }}
                            />
                            {info.name}
                          </button>
                        );
                      })}
                    </div>

                    <div className="text-xs text-[#7c8ba6] mt-2.5">
                      Hand <strong className="text-slate-200 font-semibold">{calcHand(selected)} s</strong> ·{" "}
                      {bestToolText}{" "}
                      <strong className="text-slate-200 font-semibold">
                        {calcTool(selected, toolTier, efficiency)} s
                      </strong>{" "}
                      · Blast resistance <strong className="text-slate-200 font-semibold">{b.blastRes}</strong>
                    </div>
                  </div>
                );
              })}
              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={layers.length >= 5}
                  onClick={handleAddLayer}
                  className="bg-[#0c1322] border border-[#19243b] px-4 py-2 rounded-full text-xs font-bold hover:border-sky-400 hover:text-sky-400 disabled:opacity-40 cursor-pointer"
                >
                  + Add outer layer
                </button>
                <button
                  type="button"
                  disabled={layers.length <= 1}
                  onClick={handleRemoveLayer}
                  className="bg-[#0c1322] border border-[#19243b] px-4 py-2 rounded-full text-xs font-bold hover:border-sky-400 hover:text-sky-400 disabled:opacity-40 cursor-pointer"
                >
                  − Remove outer layer
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <div className="bg-[#0c1322] border border-[#19243b] rounded-xl p-4">
                <div className="text-xs font-bold mb-3 text-slate-200">Tool tier (pickaxe and axe)</div>
                <div className="flex flex-wrap gap-1.5">
                  {TIERS.map((t) => (
                    <button
                      type="button"
                      key={t.key}
                      onClick={() => setToolTier(t.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        toolTier === t.key
                          ? "border-[1.5px] border-sky-400 bg-[#0b1c33] text-white shadow-[0_0_14px_rgba(56,189,248,0.28)]"
                          : "border border-[#1b2740] bg-[#080e1a] text-slate-300"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[#0c1322] border border-[#19243b] rounded-xl p-4">
                <div className="text-xs font-bold mb-3 text-slate-200">Efficiency enchant</div>
                <div className="flex flex-wrap gap-1.5">
                  {ROMAN.map((label, idx) => (
                    <button
                      type="button"
                      key={label}
                      onClick={() => setEfficiency(idx)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        efficiency === idx
                          ? "border-[1.5px] border-sky-400 bg-[#0b1c33] text-white shadow-[0_0_14px_rgba(56,189,248,0.28)]"
                          : "border border-[#1b2740] bg-[#080e1a] text-slate-300"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <p className="text-xs text-[#7c8ba6] leading-relaxed px-1">
                Vanilla Java Edition numbers: block hardness and blast resistance, a 4-second TNT fuse, and an
                average-strength blast placed right against the defence. Shears are used on wool. ArchMC can
                tweak enchants and explosions, so treat it as a guide, not gospel.
              </p>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
