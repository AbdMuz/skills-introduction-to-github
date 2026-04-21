import { useState } from 'react';
import * as math from 'mathjs';
import { X } from 'lucide-react';

interface AnalysisMenuProps {
  equations: { id: string; text: string; color: string }[];
  bounds: { xMin: number; xMax: number; yMin: number; yMax: number };
  onClose: () => void;
}

export function AnalysisMenu({ equations, bounds, onClose }: AnalysisMenuProps) {
  const [selectedEqId, setSelectedEqId] = useState<string>(equations[0]?.id || '');

  const analyzeEquation = (eqId: string) => {
    const eq = equations.find(e => e.id === eqId);
    if (!eq || !eq.text.trim()) return null;

    let expressionStr = eq.text;
    if (expressionStr.startsWith('y =') || expressionStr.startsWith('y=')) {
      expressionStr = expressionStr.split('=')[1];
    }

    try {
      const compiled = math.compile(expressionStr);

      // Y-intercept
      let yInt: number | null = null;
      try {
        const val = compiled.evaluate({ x: 0 });
        if (typeof val === 'number' && !isNaN(val) && isFinite(val)) {
          yInt = val;
        }
      } catch (e) {
        // Domain error at x=0
      }

      // X-intercepts (naive scan + refine)
      const xInts: number[] = [];
      const steps = 200;
      const dx = (bounds.xMax - bounds.xMin) / steps;
      let prevY: number | null = null;
      let prevX: number = bounds.xMin;

      for (let i = 0; i <= steps; i++) {
        const x = bounds.xMin + i * dx;
        try {
          const y = compiled.evaluate({ x });
          if (typeof y === 'number' && !isNaN(y) && isFinite(y)) {
             if (prevY !== null && prevY * y <= 0) {
                 // Found a root crossing.
                 // In a real app, use secant/Newton method here. Naive linear interp:
                 const root = prevX - prevY * (x - prevX) / (y - prevY);
                 // Prevent duplicates or asymptotes falsely flagged as roots
                 if (Math.abs(y - prevY) < (bounds.yMax - bounds.yMin) / 2) {
                     xInts.push(root);
                 }
             }
             prevY = y;
             prevX = x;
          } else {
             prevY = null;
          }
        } catch(e) {
          prevY = null;
        }
      }

      // Intersections (naive comparison with other equations)
      const intersections: { x: number; y: number; withEqId: string }[] = [];
      equations.forEach(otherEq => {
          if (otherEq.id === eq.id || !otherEq.text.trim()) return;
          let otherStr = otherEq.text;
          if (otherStr.startsWith('y =') || otherStr.startsWith('y=')) {
              otherStr = otherStr.split('=')[1];
          }
          try {
              const otherCompiled = math.compile(otherStr);
              let prevDiff: number | null = null;
              let prevXDiff: number = bounds.xMin;
              for (let i = 0; i <= steps; i++) {
                  const x = bounds.xMin + i * dx;
                  try {
                      const y1 = compiled.evaluate({ x });
                      const y2 = otherCompiled.evaluate({ x });
                      if (typeof y1 === 'number' && isFinite(y1) && typeof y2 === 'number' && isFinite(y2)) {
                          const diff = y1 - y2;
                          if (prevDiff !== null && prevDiff * diff <= 0) {
                              const root = prevXDiff - prevDiff * (x - prevXDiff) / (diff - prevDiff);
                              const rootY = compiled.evaluate({ x: root });
                              if(typeof rootY === 'number' && isFinite(rootY)) {
                                  intersections.push({ x: root, y: rootY, withEqId: otherEq.id });
                              }
                          }
                          prevDiff = diff;
                          prevXDiff = x;
                      } else {
                          prevDiff = null;
                      }
                  } catch(e) {
                      prevDiff = null;
                  }
              }
          } catch(e) {}
      });


      // Asymptotes & Holes (basic heuristics)
      const asymptotes: number[] = [];
      const holes: { x: number; y: number }[] = [];
       for (let i = 0; i <= steps; i++) {
        const x = bounds.xMin + i * dx;
        try {
          const y = compiled.evaluate({ x });
          if (typeof y !== 'number' || isNaN(y) || !isFinite(y)) {
              // Potential hole or asymptote
              try {
                 const limLeft = compiled.evaluate({ x: x - 1e-7 });
                 const limRight = compiled.evaluate({ x: x + 1e-7 });
                 if (typeof limLeft === 'number' && isFinite(limLeft) && typeof limRight === 'number' && isFinite(limRight)) {
                     if (Math.abs(limLeft - limRight) < 1e-3) {
                         holes.push({ x, y: (limLeft + limRight) / 2 });
                     } else {
                         asymptotes.push(x);
                     }
                 } else {
                     asymptotes.push(x);
                 }
              } catch(e) {}
          } else {
               // Calculate approx derivative to catch jump asymptotes
               const deltaX = 1e-5;
               const yPlus = compiled.evaluate({x: x + deltaX});
               if(typeof yPlus === 'number') {
                   const deriv = (yPlus - y) / deltaX;
                   if (Math.abs(deriv) > 1e6 && Math.abs(y) > Math.max(Math.abs(bounds.yMin), Math.abs(bounds.yMax))) {
                        asymptotes.push(x);
                   }
               }
           }
        } catch(e) {}
       }

       // End Behavior
       let endBehavior = '';
       try {
           const yInf = compiled.evaluate({ x: 1e6 });
           const yNegInf = compiled.evaluate({ x: -1e6 });
           if (typeof yInf === 'number' && typeof yNegInf === 'number') {
               const formatEnd = (val: number) => {
                   if (isNaN(val)) return 'DNE';
                   if (val > 1e4) return '∞';
                   if (val < -1e4) return '-∞';
                   return val.toPrecision(4);
               };
               endBehavior = `x→∞, y→${formatEnd(yInf)} | x→-∞, y→${formatEnd(yNegInf)}`;
           }
       } catch (e) {}

      return {
        yInt,
        xInts,
        asymptotes: [...new Set(asymptotes.map(a => Number(a.toPrecision(3))))], // Deduplicate roughly
        holes,
        endBehavior,
        intersections
      };

    } catch (e) {
      return null;
    }
  };

  const results = analyzeEquation(selectedEqId);

  return (
    <div className="absolute top-16 right-4 w-80 bg-white rounded-lg shadow-xl border border-gray-200 z-50 flex flex-col">
      <div className="p-4 border-b border-gray-200 flex justify-between items-center bg-gray-50 rounded-t-lg">
        <h2 className="text-lg font-bold text-gray-800">Analysis</h2>
        <button onClick={onClose} className="text-gray-500 hover:text-red-500">
          <X size={20} />
        </button>
      </div>

      <div className="p-4">
        <label className="block text-sm font-medium text-gray-700 mb-2">Select Equation:</label>
        <select
          className="w-full border border-gray-300 rounded-md p-2 mb-4 focus:outline-none focus:ring-2 focus:ring-blue-500"
          value={selectedEqId}
          onChange={(e) => setSelectedEqId(e.target.value)}
        >
          {equations.map((eq, i) => (
            <option key={eq.id} value={eq.id}>
              Eq {i + 1}: {eq.text}
            </option>
          ))}
        </select>

        {results ? (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-gray-600 border-b pb-1 mb-2">Y-Intercept</h3>
              <p className="text-gray-800 font-mono">
                {results.yInt !== null ? `(0, ${results.yInt.toPrecision(4)})` : 'None in domain'}
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-gray-600 border-b pb-1 mb-2">X-Intercepts (Visible)</h3>
              {results.xInts.length > 0 ? (
                <ul className="list-disc pl-5">
                  {results.xInts.map((x, i) => (
                    <li key={i} className="text-gray-800 font-mono">
                      ({x.toPrecision(4)}, 0)
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-gray-500 text-sm">None found in visible area.</p>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-gray-600 border-b pb-1 mb-2">Intersections</h3>
              {results.intersections.length > 0 ? (
                <ul className="list-disc pl-5">
                  {results.intersections.map((pt, i) => {
                      return (
                        <li key={i} className="text-gray-800 font-mono text-sm">
                          ({pt.x.toPrecision(4)}, {pt.y.toPrecision(4)}) with Eq {equations.findIndex(e => e.id === pt.withEqId) + 1}
                        </li>
                      );
                  })}
                </ul>
              ) : (
                <p className="text-gray-500 text-sm">None found in visible area.</p>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-gray-600 border-b pb-1 mb-2">Vertical Asymptotes</h3>
               {results.asymptotes.length > 0 ? (
                <ul className="list-disc pl-5">
                  {results.asymptotes.map((x, i) => (
                    <li key={i} className="text-gray-800 font-mono text-sm">
                      x ≈ {x}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-gray-500 text-sm">None detected.</p>
              )}
            </div>

             <div>
              <h3 className="text-sm font-semibold text-gray-600 border-b pb-1 mb-2">Holes</h3>
               {results.holes.length > 0 ? (
                <ul className="list-disc pl-5">
                  {results.holes.map((pt, i) => (
                    <li key={i} className="text-gray-800 font-mono text-sm">
                      ({pt.x.toPrecision(4)}, {pt.y.toPrecision(4)})
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-gray-500 text-sm">None detected.</p>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-gray-600 border-b pb-1 mb-2">End Behavior</h3>
              <p className="text-gray-800 font-mono text-sm">
                {results.endBehavior || 'Could not determine'}
              </p>
            </div>

          </div>
        ) : (
          <p className="text-red-500 text-sm">Could not analyze this equation. Ensure it is valid.</p>
        )}
      </div>
    </div>
  );
}
