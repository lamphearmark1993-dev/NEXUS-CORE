export type QuantumGate =
  | { gate: "H" | "X" | "Y" | "Z" | "S" | "T"; target: number }
  | { gate: "RX" | "RY" | "RZ"; target: number; angle: number }
  | { gate: "CNOT" | "CZ" | "SWAP"; control: number; target: number };

export interface QuantumSimulationInput { qubits: number; gates: QuantumGate[]; shots?: number; }
export interface QuantumSimulationResult {
  simulator: "nexus-state-vector-v1";
  qubits: number;
  stateDimension: number;
  gateCount: number;
  shots: number;
  topOutcomes: Array<{ bitstring: string; count: number; frequency: number }>;
  execution: "classical-state-vector-simulation";
  limitations: string[];
}

const MAX_QUBITS = 20, MAX_GATES = 64, MAX_SHOTS = 10_000, MAX_STATE_OPERATIONS = 50_000_000;
function assertInteger(value: number, min: number, max: number, label: string): void {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${label} must be an integer from ${min} to ${max}`);
}
function applySingle(real: Float64Array, imag: Float64Array, target: number,
  a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number): void {
  const stride = 2 ** target, period = stride * 2;
  for (let base = 0; base < real.length; base += period) for (let offset = 0; offset < stride; offset++) {
    const i0 = base + offset, i1 = i0 + stride;
    const r0 = real[i0]!, im0 = imag[i0]!, r1 = real[i1]!, im1 = imag[i1]!;
    real[i0] = a*r0 - b*im0 + c*r1 - d*im1;
    imag[i0] = a*im0 + b*r0 + c*im1 + d*r1;
    real[i1] = e*r0 - f*im0 + g*r1 - h*im1;
    imag[i1] = e*im0 + f*r0 + g*im1 + h*r1;
  }
}
function applyCnot(real: Float64Array, imag: Float64Array, control: number, target: number): void {
  const cm = 1 << control, tm = 1 << target;
  for (let i = 0; i < real.length; i++) {
    if ((i & cm) === 0 || (i & tm) !== 0) continue;
    const j = i | tm, r = real[i]!, im = imag[i]!;
    real[i] = real[j]!; imag[i] = imag[j]!; real[j] = r; imag[j] = im;
  }
}
function applySwap(real: Float64Array, imag: Float64Array, a: number, b: number): void {
  const am = 1 << a, bm = 1 << b;
  for (let i = 0; i < real.length; i++) {
    if ((i & am) !== 0 || (i & bm) === 0) continue;
    const j = i ^ am ^ bm, r = real[i]!, im = imag[i]!;
    real[i] = real[j]!; imag[i] = imag[j]!; real[j] = r; imag[j] = im;
  }
}
function applyGate(real: Float64Array, imag: Float64Array, op: QuantumGate): void {
  const t = op.target;
  if (op.gate === "CNOT") return applyCnot(real, imag, op.control, t);
  if (op.gate === "SWAP") return applySwap(real, imag, op.control, t);
  if (op.gate === "CZ") {
    const mask = (1 << op.control) | (1 << t);
    for (let i=0;i<real.length;i++) if ((i & mask) === mask) { real[i] = -real[i]!; imag[i] = -imag[i]!; }
    return;
  }
  const angle = "angle" in op ? op.angle : 0;
  switch (op.gate) {
    case "H": { const s=Math.SQRT1_2; applySingle(real,imag,t,s,0,s,0,s,0,-s,0); break; }
    case "X": applySingle(real,imag,t,0,0,1,0,1,0,0,0); break;
    case "Y": applySingle(real,imag,t,0,0,0,-1,0,1,0,0); break;
    case "Z": applySingle(real,imag,t,1,0,0,0,0,0,-1,0); break;
    case "S": applySingle(real,imag,t,1,0,0,0,0,0,0,1); break;
    case "T": { const s=Math.SQRT1_2; applySingle(real,imag,t,1,0,0,0,0,0,s,s); break; }
    case "RX": { const c=Math.cos(angle/2),s=Math.sin(angle/2); applySingle(real,imag,t,c,0,0,-s,0,-s,c,0); break; }
    case "RY": { const c=Math.cos(angle/2),s=Math.sin(angle/2); applySingle(real,imag,t,c,0,-s,0,s,0,c,0); break; }
    case "RZ": { const c=Math.cos(angle/2),s=Math.sin(angle/2); applySingle(real,imag,t,c,-s,0,0,0,0,c,s); break; }
  }
}
function bitstring(index: number, qubits: number): string { return index.toString(2).padStart(qubits,"0"); }

export function simulateQuantumCircuit(input: QuantumSimulationInput): QuantumSimulationResult {
  assertInteger(input.qubits,1,MAX_QUBITS,"qubits");
  if (!Array.isArray(input.gates) || input.gates.length>MAX_GATES) throw new Error(`gates must be an array with at most ${MAX_GATES} operations`);
  const shots=input.shots??1024; assertInteger(shots,1,MAX_SHOTS,"shots");
  const dimension=2**input.qubits;
  if (dimension*Math.max(1,input.gates.length)>MAX_STATE_OPERATIONS) throw new Error("Circuit exceeds the simulator's bounded state-operation budget");
  for (const op of input.gates) {
    assertInteger(op.target,0,input.qubits-1,"target qubit");
    if ("control" in op) { assertInteger(op.control,0,input.qubits-1,"control qubit"); if(op.control===op.target) throw new Error("Control and target qubits must differ"); }
    if ("angle" in op && (!Number.isFinite(op.angle)||Math.abs(op.angle)>1_000_000)) throw new Error("Rotation angle must be finite and within the supported range");
  }
  const real=new Float64Array(dimension), imag=new Float64Array(dimension); real[0]=1;
  for (const op of input.gates) applyGate(real,imag,op);
  const cumulative=new Float64Array(dimension); let total=0;
  for(let i=0;i<dimension;i++){total+=real[i]!*real[i]!+imag[i]!*imag[i]!;cumulative[i]=total;}
  if(!Number.isFinite(total)||Math.abs(total-1)>1e-7) throw new Error("Quantum state failed normalization validation");
  const counts=new Map<number,number>();
  for(let shot=0;shot<shots;shot++){
    const sample=Math.random()*total;let low=0,high=dimension-1;
    while(low<high){const mid=(low+high)>>>1;if(sample<cumulative[mid]!)high=mid;else low=mid+1;}
    counts.set(low,(counts.get(low)??0)+1);
  }
  const topOutcomes=[...counts.entries()].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,64)
    .map(([index,count])=>({bitstring:bitstring(index,input.qubits),count,frequency:count/shots}));
  return {simulator:"nexus-state-vector-v1",qubits:input.qubits,stateDimension:dimension,gateCount:input.gates.length,shots,topOutcomes,
    execution:"classical-state-vector-simulation",
    limitations:["Classical state-vector simulation only; no physical quantum hardware.","No noise model, error correction, pulse control, or hardware calibration.","Measurement outcomes are sampled from the simulated probability distribution."]};
}
