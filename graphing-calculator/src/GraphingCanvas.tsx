import { useEffect, useRef, useState, useCallback } from 'react';
import * as math from 'mathjs';

interface GraphingCanvasProps {
  equations: { id: string; text: string; color: string }[];
}

export interface Bounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

interface GraphingCanvasProps {
  equations: { id: string; text: string; color: string }[];
  onBoundsChange?: (bounds: Bounds) => void;
}

export function GraphingCanvas({ equations, onBoundsChange }: GraphingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // State for panning and zooming
  const [bounds, setBounds] = useState<Bounds>({
    xMin: -10,
    xMax: 10,
    yMin: -10,
    yMax: 10
  });

  const [isDragging, setIsDragging] = useState(false);
  const [lastMousePos, setLastMousePos] = useState<{x: number, y: number} | null>(null);

  // State for tracing points
  const [tracePoint, setTracePoint] = useState<{x: number, y: number, color: string} | null>(null);
  const [mousePos, setMousePos] = useState<{x: number, y: number} | null>(null);

  // Notify parent of bounds changes
  useEffect(() => {
    if (onBoundsChange) {
      onBoundsChange(bounds);
    }
  }, [bounds, onBoundsChange]);

  // Helper to convert screen coordinates to math coordinates
  const screenToMath = useCallback((screenX: number, screenY: number, width: number, height: number, bounds: Bounds) => {
    const x = bounds.xMin + (screenX / width) * (bounds.xMax - bounds.xMin);
    const y = bounds.yMax - (screenY / height) * (bounds.yMax - bounds.yMin);
    return { x, y };
  }, []);

  // Helper to convert math coordinates to screen coordinates
  const mathToScreen = useCallback((mathX: number, mathY: number, width: number, height: number, bounds: Bounds) => {
    const x = ((mathX - bounds.xMin) / (bounds.xMax - bounds.xMin)) * width;
    const y = height - ((mathY - bounds.yMin) / (bounds.yMax - bounds.yMin)) * height;
    return { x, y };
  }, []);

  const drawGraph = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    // Clear canvas
    ctx.clearRect(0, 0, width, height);

    // Draw Grid
    ctx.lineWidth = 1;

    // Calculate grid spacing based on zoom level
    const xRange = bounds.xMax - bounds.xMin;
    const yRange = bounds.yMax - bounds.yMin;

    // A simple heuristic for grid spacing
    const spacingX = Math.pow(10, Math.floor(Math.log10(xRange / 5)));
    const spacingY = Math.pow(10, Math.floor(Math.log10(yRange / 5)));

    // Minor grid lines
    ctx.strokeStyle = '#f0f0f0';
    ctx.beginPath();

    // Vertical lines
    let startX = Math.floor(bounds.xMin / spacingX) * spacingX;
    for (let x = startX; x <= bounds.xMax; x += spacingX) {
      const screenX = mathToScreen(x, 0, width, height, bounds).x;
      ctx.moveTo(screenX, 0);
      ctx.lineTo(screenX, height);
    }

    // Horizontal lines
    let startY = Math.floor(bounds.yMin / spacingY) * spacingY;
    for (let y = startY; y <= bounds.yMax; y += spacingY) {
      const screenY = mathToScreen(0, y, width, height, bounds).y;
      ctx.moveTo(0, screenY);
      ctx.lineTo(width, screenY);
    }
    ctx.stroke();

    // Draw Axes
    ctx.strokeStyle = '#d1d5db'; // gray-300
    ctx.lineWidth = 2;
    ctx.beginPath();

    // Y axis
    if (bounds.xMin <= 0 && bounds.xMax >= 0) {
      const originX = mathToScreen(0, 0, width, height, bounds).x;
      ctx.moveTo(originX, 0);
      ctx.lineTo(originX, height);
    }

    // X axis
    if (bounds.yMin <= 0 && bounds.yMax >= 0) {
      const originY = mathToScreen(0, 0, width, height, bounds).y;
      ctx.moveTo(0, originY);
      ctx.lineTo(width, originY);
    }
    ctx.stroke();

    // Draw labels for axes (simple version)
    ctx.fillStyle = '#6b7280'; // gray-500
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    const originY = bounds.yMin <= 0 && bounds.yMax >= 0 ? mathToScreen(0, 0, width, height, bounds).y : height - 20;
    for (let x = startX; x <= bounds.xMax; x += spacingX) {
        if (Math.abs(x) > 1e-10) { // Don't label origin yet to avoid overlap
            const screenX = mathToScreen(x, 0, width, height, bounds).x;
            ctx.fillText(Number(x.toPrecision(3)).toString(), screenX, originY + 5);
        }
    }

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const originX = bounds.xMin <= 0 && bounds.xMax >= 0 ? mathToScreen(0, 0, width, height, bounds).x : 20;
    for (let y = startY; y <= bounds.yMax; y += spacingY) {
        if (Math.abs(y) > 1e-10) {
            const screenY = mathToScreen(0, y, width, height, bounds).y;
            ctx.fillText(Number(y.toPrecision(3)).toString(), originX - 5, screenY);
        }
    }


    // Draw Equations
    ctx.lineWidth = 2;

    // We'll evaluate points across the screen width
    const pointsCount = width; // One point per pixel

    equations.forEach(eq => {
      if (!eq.text.trim()) return;

      try {
        // Parse the equation. Assume 'y = ...' or just '...'
        let expressionStr = eq.text;
        if (expressionStr.startsWith('y =') || expressionStr.startsWith('y=')) {
          expressionStr = expressionStr.split('=')[1];
        }

        // Compile the expression for performance
        const compiled = math.compile(expressionStr);

        ctx.strokeStyle = eq.color;
        ctx.beginPath();
        let isDrawing = false;

        for (let i = 0; i <= pointsCount; i++) {
          const mathX = bounds.xMin + (i / pointsCount) * xRange;

          try {
            const mathY = compiled.evaluate({ x: mathX });

            // Basic handling for undefined/NaN/Infinity
            if (typeof mathY === 'number' && !isNaN(mathY) && isFinite(mathY)) {
                const screenY = mathToScreen(mathX, mathY, width, height, bounds).y;

                if (!isDrawing) {
                  ctx.moveTo(i, screenY);
                  isDrawing = true;
                } else {
                  // Prevent drawing lines across asymptotes (very steep jumps)
                  // This is a naive check. A robust one would analyze derivatives.
                  const prevMathX = bounds.xMin + ((i - 1) / pointsCount) * xRange;
                  const prevMathY = compiled.evaluate({x: prevMathX});

                  if (Math.abs(mathY - prevMathY) > yRange * 2) { // Jump threshold
                      ctx.moveTo(i, screenY); // Break line
                  } else {
                      ctx.lineTo(i, screenY);
                  }
                }
            } else {
                isDrawing = false; // Break line
            }
          } catch (e) {
             // Math evaluation error for this point
             isDrawing = false;
          }
        }
        ctx.stroke();

      } catch (e) {
        // Parse error for this equation, skip drawing
        console.warn(`Failed to parse/evaluate: ${eq.text}`);
      }
    });

    // Draw trace point
    if (tracePoint && !isDragging) {
      const screenPos = mathToScreen(tracePoint.x, tracePoint.y, width, height, bounds);

      // Draw point
      ctx.beginPath();
      ctx.arc(screenPos.x, screenPos.y, 5, 0, 2 * Math.PI);
      ctx.fillStyle = tracePoint.color;
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Draw label
      ctx.font = '14px sans-serif';
      ctx.fillStyle = '#374151'; // gray-700

      const label = `(${Number(tracePoint.x.toPrecision(4))}, ${Number(tracePoint.y.toPrecision(4))})`;
      const metrics = ctx.measureText(label);
      const padding = 6;

      let labelX = screenPos.x + 10;
      let labelY = screenPos.y - 10;

      // Keep label on screen
      if (labelX + metrics.width + padding * 2 > width) {
        labelX = screenPos.x - metrics.width - 20;
      }
      if (labelY - 20 - padding * 2 < 0) {
        labelY = screenPos.y + 20;
      }

      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.roundRect(labelX, labelY - 14 - padding, metrics.width + padding * 2, 20 + padding * 2, 4);
      ctx.fill();
      ctx.strokeStyle = '#e5e7eb'; // gray-200
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = tracePoint.color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, labelX + padding, labelY);
    }

  }, [bounds, equations, mathToScreen, tracePoint, isDragging]);

  // Handle Resize
  useEffect(() => {
    const handleResize = () => {
      if (canvasRef.current) {
        const parent = canvasRef.current.parentElement;
        if (parent) {
          canvasRef.current.width = parent.clientWidth;
          canvasRef.current.height = parent.clientHeight;
          drawGraph();
        }
      }
    };

    window.addEventListener('resize', handleResize);
    handleResize(); // Initial size

    return () => window.removeEventListener('resize', handleResize);
  }, [drawGraph]);

  // Redraw when bounds or equations change
  useEffect(() => {
    drawGraph();
  }, [drawGraph]);

  // Update trace point based on mouse hover
  useEffect(() => {
    if (!mousePos || isDragging || !canvasRef.current) {
      setTracePoint(null);
      return;
    }

    const width = canvasRef.current.width;
    const height = canvasRef.current.height;
    const mathPos = screenToMath(mousePos.x, mousePos.y, width, height, bounds);

    const TOLERANCE_PIXELS = 15;
    const yTolerance = (TOLERANCE_PIXELS / height) * (bounds.yMax - bounds.yMin);

    let closestPoint: {x: number, y: number, color: string, dist: number} | null = null;

    equations.forEach(eq => {
      if (!eq.text.trim()) return;
      try {
        let expressionStr = eq.text;
        if (expressionStr.startsWith('y =') || expressionStr.startsWith('y=')) {
          expressionStr = expressionStr.split('=')[1];
        }
        const compiled = math.compile(expressionStr);
        const mathY = compiled.evaluate({ x: mathPos.x });

        if (typeof mathY === 'number' && !isNaN(mathY) && isFinite(mathY)) {
          const yDist = Math.abs(mathY - mathPos.y);
          if (yDist < yTolerance) {
            if (!closestPoint || yDist < closestPoint.dist) {
              closestPoint = { x: mathPos.x, y: mathY, color: eq.color, dist: yDist };
            }
          }
        }
      } catch (e) {
        // Ignore evaluation errors
      }
    });

    if (closestPoint) {
      setTracePoint({ x: (closestPoint as any).x, y: (closestPoint as any).y, color: (closestPoint as any).color });
    } else {
      setTracePoint(null);
    }
  }, [mousePos, bounds, equations, isDragging, screenToMath]);


  // Panning
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    setIsDragging(true);
    setLastMousePos({ x: e.clientX, y: e.clientY });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (rect) {
      setMousePos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    }

    if (!isDragging || !lastMousePos || !canvasRef.current) return;

    const dx = e.clientX - lastMousePos.x;
    const dy = e.clientY - lastMousePos.y;

    const width = canvasRef.current.width;
    const height = canvasRef.current.height;

    // Convert pixel delta to math delta
    const xRange = bounds.xMax - bounds.xMin;
    const yRange = bounds.yMax - bounds.yMin;

    const dMathX = (dx / width) * xRange;
    const dMathY = (dy / height) * yRange;

    setBounds(prev => ({
      xMin: prev.xMin - dMathX,
      xMax: prev.xMax - dMathX,
      yMin: prev.yMin + dMathY, // + because screen Y is inverted
      yMax: prev.yMax + dMathY
    }));

    setLastMousePos({ x: e.clientX, y: e.clientY });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    setLastMousePos(null);
  };

  const handleMouseLeave = () => {
    setIsDragging(false);
    setLastMousePos(null);
    setMousePos(null);
  }

  // Zooming
  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
      if (!canvasRef.current) return;
      e.preventDefault();

      const zoomFactor = e.deltaY > 0 ? 1.1 : 0.9;

      const width = canvasRef.current.width;
      const height = canvasRef.current.height;
      const rect = canvasRef.current.getBoundingClientRect();

      // Mouse position relative to canvas
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      // Mouse position in math coordinates
      const mathPos = screenToMath(mouseX, mouseY, width, height, bounds);

      // Zoom keeping mouse position constant
      setBounds(prev => ({
          xMin: mathPos.x - (mathPos.x - prev.xMin) * zoomFactor,
          xMax: mathPos.x + (prev.xMax - mathPos.x) * zoomFactor,
          yMin: mathPos.y - (mathPos.y - prev.yMin) * zoomFactor,
          yMax: mathPos.y + (prev.yMax - mathPos.y) * zoomFactor
      }));
  };

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseLeave}
      onWheel={handleWheel}
      style={{ touchAction: 'none' }} // Prevent browser scrolling
    />
  );
}
