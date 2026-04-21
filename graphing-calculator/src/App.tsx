import { useState } from 'react';
import './index.css';
import { Plus, Settings, X, Search, MoreVertical } from 'lucide-react';
import { GraphingCanvas, type Bounds } from './GraphingCanvas';
import { AnalysisMenu } from './AnalysisMenu';

interface Equation {
  id: string;
  text: string;
  color: string;
}

const COLORS = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'];

function App() {
  const [equations, setEquations] = useState<Equation[]>([
    { id: '1', text: 'y = sin(x)', color: COLORS[0] }
  ]);

  const addEquation = () => {
    const newId = Math.random().toString(36).substr(2, 9);
    setEquations([...equations, { id: newId, text: '', color: COLORS[equations.length % COLORS.length] }]);
  };

  const updateEquation = (id: string, text: string) => {
    setEquations(equations.map(eq => eq.id === id ? { ...eq, text } : eq));
  };

  const removeEquation = (id: string) => {
    setEquations(equations.filter(eq => eq.id !== id));
  };

  const [showAnalysis, setShowAnalysis] = useState(false);
  const [currentBounds, setCurrentBounds] = useState<Bounds>({
    xMin: -10,
    xMax: 10,
    yMin: -10,
    yMax: 10
  });

  return (
    <div className="flex h-screen w-screen bg-gray-50 overflow-hidden">
      {/* Main Canvas Area */}
      <div className="flex-1 relative">
        <div className="absolute inset-0 bg-white">
          <GraphingCanvas equations={equations} onBoundsChange={setCurrentBounds} />
        </div>

        {/* Toolbar overlay */}
        <div className="absolute top-4 right-4 bg-white rounded-lg shadow-md border border-gray-200 p-1 flex gap-1 z-20">
          <button
            className={`p-2 rounded-md transition-colors ${showAnalysis ? 'bg-blue-100 text-blue-600' : 'text-gray-600 hover:bg-gray-100'}`}
            title="Analyze Graph"
            onClick={() => setShowAnalysis(!showAnalysis)}
          >
            <Search size={20} />
          </button>
          <button className="p-2 text-gray-600 hover:bg-gray-100 rounded-md transition-colors">
            <MoreVertical size={20} />
          </button>
        </div>

        {/* Analysis Menu */}
        {showAnalysis && (
            <AnalysisMenu
                equations={equations}
                bounds={currentBounds}
                onClose={() => setShowAnalysis(false)}
            />
        )}
      </div>

      {/* Sidebar for Equations */}
      <div className="w-80 flex-shrink-0 bg-white border-l border-gray-200 flex flex-col shadow-sm z-10">
        <div className="p-4 border-b border-gray-200 flex justify-between items-center bg-gray-50">
          <h1 className="text-xl font-bold text-gray-800">Graphing Calc</h1>
          <button className="text-gray-500 hover:text-gray-700">
            <Settings size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {equations.map((eq, index) => (
            <div key={eq.id} className="border-b border-gray-100 flex group relative">
              <div className="w-12 flex-shrink-0 border-r border-gray-100 flex flex-col items-center py-3 bg-gray-50">
                <span className="text-sm font-semibold text-gray-400 mb-2">{index + 1}</span>
                <div
                  className="w-4 h-4 rounded-full shadow-sm cursor-pointer border border-white"
                  style={{ backgroundColor: eq.color }}
                />
              </div>
              <div className="flex-1 p-3 flex flex-col justify-center">
                <input
                  type="text"
                  value={eq.text}
                  onChange={(e) => updateEquation(eq.id, e.target.value)}
                  className="w-full bg-transparent border-none outline-none font-mono text-lg text-gray-800"
                  placeholder="Enter equation..."
                  autoFocus={index === equations.length - 1 && eq.text === ''}
                />
              </div>
              <button
                onClick={() => removeEquation(eq.id)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <X size={18} />
              </button>
            </div>
          ))}

          <button
            onClick={addEquation}
            className="w-full p-4 flex items-center text-gray-500 hover:text-blue-600 hover:bg-gray-50 transition-colors"
          >
            <Plus size={20} className="mr-2" />
            <span className="font-medium">Add Expression</span>
          </button>
        </div>
      </div>

    </div>
  );
}

export default App;
