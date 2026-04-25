import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { BrainCircuit, Info, Target, FunctionSquare } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { motion } from 'framer-motion';

function AIInsights({ domain }) {
  const [data, setData] = useState(null);

  const domainNarrative = {
    DISASTER: {
      title: 'Disaster XAI Engine',
      subtitle: 'Explainable logic behind disaster-relief prioritization',
      formula: 'Priority Score = Predicted Relief Demand + (Vulnerability Weight) + (Infrastructure Damage Weight)'
    },
    HEALTHCARE: {
      title: 'Healthcare XAI Engine',
      subtitle: 'Explainable logic behind medical-supply prioritization',
      formula: 'Priority Score = Predicted Clinical Demand + (Disease Severity Weight) + (Patient Density Weight)'
    },
    FOOD: {
      title: 'Food Security XAI Engine',
      subtitle: 'Explainable logic behind equitable ration distribution',
      formula: 'Priority Score = Predicted Food Demand + (Starvation Weight) + (Logistics and Spoilage Risk Weight)'
    }
  };
  const copy = domainNarrative[domain] || domainNarrative.DISASTER;

  useEffect(() => {
    setData(null);
    axios.get('/api/allocation/priority-ranking')
      .then(res => setData(res.data))
      .catch(err => console.error(err));
  }, [domain]);

  if (!data) return <div style={{color: 'white', fontSize: '1.5rem', textAlign: 'center', marginTop: '50px'}}>Loading AI Model Interpretations...</div>;

  const featureImpData = Object.keys(data.feature_importance).map(key => ({
    name: key.replace('_', ' ').toUpperCase(),
    importance: Math.round(data.feature_importance[key] * 100)
  })).sort((a,b) => b.importance - a.importance);

  return (
    <div>
      <h1 className="title">{copy.title}</h1>
      <p className="subtitle">{copy.subtitle}</p>
      
      <div className="info-box">
        <Info color="#8b5cf6" size={24} style={{flexShrink: 0}} />
        <div>
          <strong style={{color: '#fff', fontSize: '1.05rem'}}>Why Transparency Matters</strong>
          <p className="info-text" style={{marginTop: '4px'}}>
            We believe AI should never operate in the shadows, especially when human lives are at stake. This page transparently maps exactly how EquiFlow calculates its decisions, preventing historical "status quo" biasing.
          </p>
        </div>
      </div>

      <div className="grid-2">
        <motion.div className="glass-panel" whileHover={{boxShadow: '0 12px 40px rgba(6, 182, 212, 0.2)'}}>
          <div style={{display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px'}}>
            <BrainCircuit color="#06b6d4" size={28} />
            <h3 style={{margin: 0, fontSize: '1.4rem'}}>Feature Importance Map</h3>
          </div>
          <p style={{color: '#a1a1aa', marginBottom: '20px', fontSize: '0.9rem', lineHeight: '1.6'}}>
            This chart isolates the Random Forest Regressor's logic tree, illustrating exactly which data parameters wield the highest influence over the region's final demand calculations.
          </p>
          <div style={{height: '350px'}}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart layout="vertical" data={featureImpData} margin={{left: 40}}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" horizontal={false} />
                <XAxis type="number" stroke="#94a3b8" />
                <YAxis dataKey="name" type="category" stroke="#f8fafc" width={150} tick={{fontSize: 12, fill: '#cbd5e1'}} />
                <Tooltip contentStyle={{backgroundColor: '#09090b', border: '1px solid #06b6d4', borderRadius: '8px'}} />
                <Bar dataKey="importance" fill="url(#colorGlow)" radius={[0, 6, 6, 0]} />
                <defs>
                  <linearGradient id="colorGlow" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#06b6d4" />
                    <stop offset="100%" stopColor="#8b5cf6" />
                  </linearGradient>
                </defs>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
        
        <motion.div className="glass-panel" style={{display: 'flex', flexDirection: 'column'}}>
          <div style={{display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px'}}>
            <Target color="#ef4444" size={28} />
            <h3 style={{margin: 0, fontSize: '1.4rem'}}>Priority Calculation & Rankings</h3>
          </div>
          <p style={{color: '#a1a1aa', marginBottom: '16px', fontSize: '0.9rem', lineHeight: '1.6'}}>
            The engine intentionally penalizes regions with pre-existing excellent infrastructure when a smaller, highly vulnerable region is requesting aid.
          </p>
          
          <div className="equation-box" style={{fontFamily: 'monospace', fontSize: '1.1rem', color: '#38bdf8'}}>
             {copy.formula}
          </div>
          
          <div style={{flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', paddingRight: '8px'}}>
            {data.ranking.slice(0, 10).map((r, idx) => (
              <motion.div 
                key={idx} 
                whileHover={{scale: 1.02, backgroundColor: 'rgba(6, 182, 212, 0.1)'}}
                style={{background: 'rgba(0,0,0,0.4)', padding: '16px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}
              >
                <div>
                  <div style={{fontWeight: '800', color: idx < 3 ? '#f59e0b' : '#fff'}}>Rank #{idx + 1} &bull; {r.region_id}</div>
                  <div style={{fontSize: '0.85rem', color: '#cbd5e1', marginTop: '4px'}}>Demand Scope: {Math.round(r.predicted_demand).toLocaleString()}</div>
                </div>
                <div style={{textAlign: 'right'}}>
                  <div style={{color: '#06b6d4', fontWeight: 'bold', fontSize: '1.2rem'}}>{Math.round(r.priority_score).toLocaleString()}</div>
                  <div style={{fontSize: '0.75rem', color: '#a1a1aa', letterSpacing: '1px', textTransform: 'uppercase'}}>Score</div>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}

export default AIInsights;
