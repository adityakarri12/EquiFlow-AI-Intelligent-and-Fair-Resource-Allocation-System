import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { PackageOpen, MapPin, Activity, Info, BarChart } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

function AllocationMap({ domain }) {
  const [allocations, setAllocations] = useState([]);
  const [fairnessScore, setFairnessScore] = useState(0);
  const [loading, setLoading] = useState(false);
  const [totalResources, setTotalResources] = useState(100000);

  const domainCopy = {
    DISASTER: {
      title: 'Disaster Resource Dispatch',
      subtitle: 'Execute AI-driven emergency relief dispatch with fairness constraints.',
      payloadLabel: 'Enter Total Relief Payload',
      dispatchLabel: 'Initialize Relief Dispatch',
      ruleLabel: 'Hazard Priority Rule',
      unitLabel: 'Relief Units'
    },
    HEALTHCARE: {
      title: 'Healthcare Allocation Command',
      subtitle: 'Execute AI-driven medical resource dispatch for treatment continuity.',
      payloadLabel: 'Enter Total Medical Supply Capacity',
      dispatchLabel: 'Initialize Medical Dispatch',
      ruleLabel: 'Clinical Priority Rule',
      unitLabel: 'Medical Units'
    },
    FOOD: {
      title: 'Food Distribution Command',
      subtitle: 'Execute AI-driven ration logistics to maximize hunger-impact fairness.',
      payloadLabel: 'Enter Total Ration Capacity',
      dispatchLabel: 'Initialize Ration Dispatch',
      ruleLabel: 'Food Security Priority Rule',
      unitLabel: 'Ration Units'
    }
  };
  const copy = domainCopy[domain] || domainCopy.DISASTER;

  const fetchAllocations = async (e) => {
    if(e) e.preventDefault();
    setLoading(true);
    try {
      const res = await axios.post('/api/allocation/allocate-resources', {
        total_resources: totalResources,
        resource_type: "General Supply"
      });
      setAllocations(res.data.allocations);
      setFairnessScore(res.data.fairness_score);
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchAllocations();
  }, [domain]);

  return (
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{duration: 0.5}}>
      <h1 className="title">{copy.title}</h1>
      <p className="subtitle">{copy.subtitle}</p>
      
      <div className="info-box">
        <Info color="#8b5cf6" size={24} style={{flexShrink: 0}} />
        <div>
          <strong style={{color: '#fff', fontSize: '1.05rem'}}>Distribution Matrix</strong>
          <p className="info-text" style={{marginTop: '4px'}}>
            Input the payload bounds (total resources) available in local warehouses. The neural engine instantly calculates the optimal Gini-based pathing and returns exactly which node should receive which amount, overriding historical biases.
          </p>
        </div>
      </div>
      
      <motion.div className="glass-panel mb-4" whileHover={{boxShadow: '0 12px 30px rgba(6, 182, 212, 0.15)'}}>
        <form onSubmit={fetchAllocations} style={{display: 'flex', gap: '20px', alignItems: 'flex-end', flexWrap: 'wrap'}}>
          <div className="input-group" style={{marginBottom: 0, flex: 1, minWidth: '300px'}}>
            <label className="input-label" style={{fontSize: '1.1rem'}}>{copy.payloadLabel}</label>
            <input 
              type="number" 
              className="glass-input" 
              value={totalResources} 
              style={{fontSize: '2rem', fontWeight: '800', height: 'auto', padding: '16px 20px', color: '#06b6d4'}}
              onChange={(e) => setTotalResources(Number(e.target.value))} 
            />
          </div>
          <motion.button 
            className="glow-btn" 
            type="submit" 
            disabled={loading}
            whileHover={{scale: 1.05}}
            whileTap={{scale: 0.95}}
            style={{height: '68px', fontSize: '1.2rem', minWidth: '200px'}}
          >
            {loading ? 'Routing...' : copy.dispatchLabel}
          </motion.button>
        </form>
      </motion.div>
      
      <div className="grid-3 mb-4">
        <motion.div className="glass-panel" style={{display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'hidden'}}
          initial={{x: -50}} animate={{x: 0}}
        >
          <div style={{position: 'absolute', top: '-50%', left: '-50%', width: '200%', height: '200%', background: `radial-gradient(circle, rgba(16,185,129,${fairnessScore/500}) 0%, transparent 50%)`, zIndex: 0}}></div>
          <h3 style={{color: '#cbd5e1', zIndex: 1, fontSize: '1.3rem'}}>Global Fairness Logic Score</h3>
          <h2 style={{fontSize: '5rem', color: '#10b981', margin: '20px 0', zIndex: 1, textShadow: '0 0 20px rgba(16,185,129,0.5)'}}>{fairnessScore}%</h2>
          <p style={{fontSize: '0.9rem', textAlign: 'center', zIndex: 1, color: '#a1a1aa'}}>
            Perfect scores indicate zero deviation from the mathematically ideal distribution parity.
          </p>
        </motion.div>
        
        <motion.div className="glass-panel" style={{gridColumn: 'span 2'}} initial={{x: 50}} animate={{x: 0}}>
          <h3 style={{marginBottom: '20px', fontSize: '1.4rem'}}>Secure Live Dispatch Feed</h3>
          <div style={{height: '350px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', paddingRight: '12px'}}>
            <AnimatePresence>
              {allocations.map((alloc, idx) => (
                <motion.div 
                  key={idx} 
                  initial={{opacity: 0, y: 20}} animate={{opacity: 1, y: 0}} transition={{delay: idx * 0.05}}
                  whileHover={{x: 10, backgroundColor: 'rgba(255,255,255,0.08)'}}
                  style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px', background: 'rgba(0,0,0,0.3)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)'}}
                >
                  <div style={{display: 'flex', alignItems: 'center', gap: '20px'}}>
                    <div style={{background: 'rgba(245, 158, 11, 0.2)', padding: '12px', borderRadius: '50%'}}>
                      <MapPin color="#f59e0b" size={24} />
                    </div>
                    <div>
                      <div style={{fontWeight: '800', fontSize: '1.2rem', color: '#fff'}}>{alloc.region_id} Target</div>
                      <div style={{fontSize: '0.9rem', color: '#a1a1aa', marginTop: '4px'}}>
                        <span style={{color: '#8b5cf6', fontWeight: 'bold'}}>{copy.ruleLabel}:</span> {alloc.reason}
                      </div>
                    </div>
                  </div>
                  
                  <div style={{textAlign: 'right'}}>
                    <div style={{color: '#06b6d4', fontWeight: '800', fontSize: '1.3rem'}}>{alloc.allocated.toLocaleString()} {copy.unitLabel}</div>
                    <div style={{fontSize: '0.9rem', fontWeight: 'bold', marginTop: '4px', color: alloc.met_percentage < 50 ? '#ef4444' : '#10b981'}}>
                      Demand Solved: {alloc.met_percentage}%
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            {allocations.length === 0 && !loading && (
              <div style={{textAlign: 'center', padding: '3rem', color: '#a1a1aa'}}>Awaiting matrix ignition.</div>
            )}
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}

export default AllocationMap;
