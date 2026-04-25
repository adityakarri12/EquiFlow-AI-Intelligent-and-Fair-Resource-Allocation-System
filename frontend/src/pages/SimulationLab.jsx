import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Settings, Play, Database, ShieldAlert, Crosshair, Map as MapIcon, Activity, Thermometer } from 'lucide-react';
import { motion } from 'framer-motion';

function SimulationLab({ domain }) {
  const [params, setParams] = useState({
    disaster_spike_multiplier: 1.5,
    resources_available: 500000,
    focus_vulnerable: true,
    compare_with_baseline: true
  });
  
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  
  // Wipe results when domain changes
  useEffect(() => {
     setResults(null);
  }, [domain]);

  const runSimulation = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await axios.post('/api/simulation/run', params);
      if (res.data.error) {
        setError(res.data.error);
      } else {
        setResults(res.data);
      }
    } catch (err) {
      console.error(err);
      setError("Failed to run scenario in backend");
    }
    setLoading(false);
  };
  
  const getDomainWording = () => {
      switch(domain) {
          case "HEALTHCARE": return { spikeName: "Disease Outbreak Spread Multiplier", desc: "Test hospital collapse points by spiking the disease severity vector.", icon: <Thermometer size={18} color="#06b6d4" /> };
          case "FOOD": return { spikeName: "Famine & Starvation Multiplier", desc: "Simulate extreme logistical food failures during high malnutrition scaling.", icon: <Activity size={18} color="#06b6d4" /> };
          default: return { spikeName: "Catastrophic Hazard Multiplier", desc: "Simulate massive infrastructure collapse via Hurricane/Cyclone escalations.", icon: <Crosshair size={18} color="#06b6d4" /> };
      }
  }
  const dt = getDomainWording();

  return (
    <motion.div initial={{opacity:0, y:20}} animate={{opacity:1, y:0}}>
      <h1 className="title">What-If Simulation Engine</h1>
      <p className="subtitle">Execute hyper-parameter stress tests against the {domain} environment.</p>

      <div className="grid-2 mt-4" style={{gap: '30px'}}>
        <div className="glass-panel" style={{display: 'flex', flexDirection: 'column'}}>
          <div style={{display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '20px'}}>
            <Settings color="#06b6d4" size={28} />
            <h3 style={{fontSize: '1.4rem'}}>Scenario Override Knobs</h3>
          </div>
          
          <div style={{display: 'flex', flexDirection: 'column', gap: '20px', flex: 1}}>
            <div>
              <label style={{display: 'flex', justifyContent: 'space-between', color: '#cbd5e1', marginBottom: '8px'}}>
                 <span style={{display: 'flex', gap: '8px', alignItems:'center'}}>
                    {dt.icon} {dt.spikeName}
                 </span>
                <span style={{color: '#06b6d4', fontWeight: 'bold'}}>{params.disaster_spike_multiplier}x</span>
              </label>
              <input 
                type="range" 
                min="1" max="5" step="0.5" 
                value={params.disaster_spike_multiplier}
                onChange={(e) => setParams({...params, disaster_spike_multiplier: parseFloat(e.target.value)})}
                style={{width: '100%', accentColor: '#06b6d4'}}
              />
              <p style={{fontSize: '0.8rem', color: '#94a3b8', margin: '4px 0 0 0'}}>{dt.desc}</p>
            </div>
            
            <div>
               <label style={{display: 'flex', justifyContent: 'space-between', color: '#cbd5e1', marginBottom: '8px'}}>
                <span style={{display: 'flex', gap: '8px', alignItems:'center'}}>
                    <Database size={18} color="#10b981" /> Target Deployment Resources
                </span>
                <span style={{color: '#10b981', fontWeight: 'bold'}}>{params.resources_available.toLocaleString()}</span>
              </label>
              <input 
                type="range" 
                min="10000" max="10000000" step="50000" 
                value={params.resources_available}
                onChange={(e) => setParams({...params, resources_available: parseInt(e.target.value)})}
                style={{width: '100%', accentColor: '#10b981'}}
              />
            </div>
            
            <div style={{background: 'rgba(0,0,0,0.3)', padding: '16px', borderRadius: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
               <div>
                 <strong style={{color: '#fff', display: 'block'}}>Override Ethical Constraint Protocol</strong>
                 <span style={{fontSize: '0.8rem', color: '#94a3b8'}}>Force 1.5x multiplier to structurally vulnerable zones</span>
               </div>
               <label className="switch">
                  <input type="checkbox" checked={params.focus_vulnerable} onChange={(e) => setParams({...params, focus_vulnerable: e.target.checked})} />
                  <span className="slider round"></span>
               </label>
            </div>

            <div style={{background: 'rgba(0,0,0,0.3)', padding: '16px', borderRadius: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
              <div>
                <strong style={{color: '#fff', display: 'block'}}>Baseline Compare Mode</strong>
                <span style={{fontSize: '0.8rem', color: '#94a3b8'}}>Compare scenario output against stable baseline assumptions</span>
              </div>
              <label className="switch">
                <input type="checkbox" checked={params.compare_with_baseline} onChange={(e) => setParams({...params, compare_with_baseline: e.target.checked})} />
                <span className="slider round"></span>
              </label>
            </div>
          </div>
          
          <motion.button 
            className="glow-btn" 
            style={{marginTop: '30px', display: 'flex', gap: '8px', justifyContent: 'center', alignItems: 'center', background: '#06b6d4', color: '#000'}} 
            onClick={runSimulation}
            whileHover={{ scale: 1.02, backgroundColor: '#22d3ee' }}
            whileTap={{ scale: 0.98 }}
            disabled={loading}
          >
            {loading ? <span className="pulse-anim">Generating Scenario...</span> : <><Play size={20} /> Execute {domain} Stress Test</>}
          </motion.button>
          
          {error && <div style={{color: '#ef4444', marginTop: '10px'}}>{error}</div>}
        </div>

        {/* Results Graph Area */}
        <div className="glass-panel" style={{position: 'relative', overflow: 'hidden'}}>
          <h3 style={{fontSize: '1.4rem', marginBottom: '8px'}}>Simulation Output Matrices</h3>
          {!results && !loading ? (
             <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '300px', color: '#64748b'}}>
                <MapIcon size={48} style={{marginBottom: '16px', opacity: 0.5}} />
                Run the simulation to generate predicted {domain} collapse points
             </div>
          ) : results ? (
             <motion.div initial={{opacity: 0}} animate={{opacity: 1}} style={{display: 'flex', flexDirection: 'column', gap: '20px'}}>
               
               <div style={{display: 'flex', gap: '20px', marginTop: '20px'}}>
                 <div style={{background: 'rgba(6, 182, 212, 0.1)', border: '1px solid #06b6d4', padding: '16px', borderRadius: '12px', flex: 1}}>
                    <div style={{fontSize: '0.85rem', color: '#06b6d4', textTransform: 'uppercase', letterSpacing: '1px'}}>Theoretical Demand</div>
                    <div style={{fontSize: '2rem', fontWeight: 'bold', color: '#fff'}}>{results.simulated_total_demand.toLocaleString()}</div>
                 </div>
                 
                 <div style={{background: 'rgba(16, 185, 129, 0.1)', border: '1px solid #10b981', padding: '16px', borderRadius: '12px', flex: 1}}>
                    <div style={{fontSize: '0.85rem', color: '#10b981', textTransform: 'uppercase', letterSpacing: '1px'}}>Demand Met</div>
                    <div style={{fontSize: '2rem', fontWeight: 'bold', color: '#fff'}}>{results.average_demand_met}%</div>
                 </div>
               </div>

               {results.comparison && (
                 <div style={{display: 'flex', gap: '20px'}}>
                   <div style={{background: 'rgba(14, 116, 144, 0.15)', border: '1px solid #0ea5e9', padding: '12px', borderRadius: '10px', flex: 1}}>
                      <div style={{fontSize: '0.75rem', color: '#38bdf8', textTransform: 'uppercase', letterSpacing: '1px'}}>Demand Delta vs Baseline</div>
                      <div style={{fontSize: '1.3rem', fontWeight: 'bold', color: '#fff'}}>{results.comparison.delta_total_demand.toLocaleString()}</div>
                   </div>
                   <div style={{background: 'rgba(22, 163, 74, 0.15)', border: '1px solid #22c55e', padding: '12px', borderRadius: '10px', flex: 1}}>
                      <div style={{fontSize: '0.75rem', color: '#4ade80', textTransform: 'uppercase', letterSpacing: '1px'}}>Demand Met Delta</div>
                      <div style={{fontSize: '1.3rem', fontWeight: 'bold', color: '#fff'}}>{results.comparison.delta_average_demand_met}%</div>
                   </div>
                 </div>
               )}
               
               <div>
                  <h4 style={{color: '#cbd5e1', marginBottom: '12px'}}>Critical Top 5 Allocations Triggers</h4>
                  <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
                     {results.scenario_results.slice(0, 5).map((r, i) => (
                        <div key={i} style={{background: 'rgba(0,0,0,0.5)', padding: '12px', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                            <div>
                              <strong style={{color: '#fff'}}>{r.region_id}</strong>
                              <div style={{fontSize: '0.8rem', color: '#94a3b8'}}>Met: {r.met_percentage}%</div>
                            </div>
                            <div style={{background: 'rgba(239, 68, 68, 0.2)', color: '#ef4444', padding: '4px 8px', borderRadius: '4px', fontSize: '0.8rem', fontWeight: 'bold'}}>
                              {r.allocated.toLocaleString()} Units
                            </div>
                        </div>
                     ))}
                  </div>
               </div>
               
             </motion.div>
          ) : null}
        </div>
      </div>
    </motion.div>
  );
}

export default SimulationLab;
