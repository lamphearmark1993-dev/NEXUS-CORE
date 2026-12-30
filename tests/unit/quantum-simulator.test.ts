import { describe, expect, it } from "vitest";
import { simulateQuantumCircuit } from "../../src/quantum/simulator.js";

describe("NEXUS quantum state-vector simulator", () => {
  it("simulates Hadamard superposition", () => {
    const r=simulateQuantumCircuit({qubits:1,gates:[{gate:"H",target:0}],shots:2000});
    expect(r.stateDimension).toBe(2); expect(r.topOutcomes).toHaveLength(2);
    for(const x of r.topOutcomes) expect(x.frequency).toBeGreaterThan(0.35);
  });
  it("simulates a two-qubit Bell state", () => {
    const r=simulateQuantumCircuit({qubits:2,gates:[{gate:"H",target:0},{gate:"CNOT",control:0,target:1}],shots:2000});
    expect(r.topOutcomes.map(x=>x.bitstring).sort()).toEqual(["00","11"]);
  });
  it("preserves the zero state", () => {
    const r=simulateQuantumCircuit({qubits:3,gates:[],shots:20});
    expect(r.topOutcomes).toEqual([{bitstring:"000",count:20,frequency:1}]);
  });
  it("applies Y and SWAP gates to the expected basis states", () => {
    const y=simulateQuantumCircuit({qubits:1,gates:[{gate:"Y",target:0}],shots:10});
    expect(y.topOutcomes).toEqual([{bitstring:"1",count:10,frequency:1}]);
    const swapped=simulateQuantumCircuit({qubits:2,gates:[{gate:"X",target:0},{gate:"SWAP",control:0,target:1}],shots:10});
    expect(swapped.topOutcomes).toEqual([{bitstring:"10",count:10,frequency:1}]);
  });
  it("supports RX and RY rotations", () => {
    const rx=simulateQuantumCircuit({qubits:1,gates:[{gate:"RX",target:0,angle:Math.PI}],shots:10});
    const ry=simulateQuantumCircuit({qubits:1,gates:[{gate:"RY",target:0,angle:Math.PI}],shots:10});
    expect(rx.topOutcomes).toEqual([{bitstring:"1",count:10,frequency:1}]);
    expect(ry.topOutcomes).toEqual([{bitstring:"1",count:10,frequency:1}]);
  });
  it("supports rotations, phase and swap gates", () => {
    const r=simulateQuantumCircuit({qubits:2,gates:[{gate:"H",target:0},{gate:"RZ",target:1,angle:Math.PI/2},{gate:"CZ",control:0,target:1},{gate:"SWAP",control:0,target:1}],shots:100});
    expect(r.stateDimension).toBe(4);
  });
  it("supports the 20-qubit ceiling without returning internal amplitudes", () => {
    const r=simulateQuantumCircuit({qubits:20,gates:[],shots:10});
    expect(r.stateDimension).toBe(1_048_576);
    expect(r.topOutcomes).toEqual([{bitstring:"0".repeat(20),count:10,frequency:1}]);
    expect(r).not.toHaveProperty("stateVector");
  });
  it("rejects unsafe circuits", () => {
    expect(()=>simulateQuantumCircuit({qubits:21,gates:[]})).toThrow(/qubits/i);
    expect(()=>simulateQuantumCircuit({qubits:2,gates:[{gate:"CNOT",control:1,target:1}]})).toThrow(/differ/i);
    expect(()=>simulateQuantumCircuit({qubits:2,gates:[{gate:"RX",target:0,angle:Number.NaN}]})).toThrow(/angle/i);
    expect(()=>simulateQuantumCircuit({qubits:20,gates:Array.from({length:64},()=>({gate:"H" as const,target:0}))})).toThrow(/operation budget/i);
  });
});
