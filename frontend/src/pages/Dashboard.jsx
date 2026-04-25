import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from 'recharts';
import { Package, Users, ShieldAlert, ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';

function Dashboard({ domain }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    // In Omni Mode, when Domain changes, we re-fetch analytics immediately because backend auto-reloads the proper matrix file for us!
    const fetchAnalytics = async () => {
      try {
        const res = await axios.get('/api/analytics/overview');
        setData(res.data);
      } catch (error) {
        console.error(error);
      }
    };
    fetchAnalytics();
  }, [domain]);

  if (!data) return <div className="pulse-anim" style={{margin: '40px', fontSize: '1.2rem', color: '#06b6d4'}}>Initializing {domain} Matrix...</div>;

  const clusterData = Object.keys(data.cluster_demand || {}).map(key => ({
    name: `Cluster ${key}`,
    demand: data.cluster_demand[key]
  }));

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 100 } }
  };

  return (
    <div>
      <h1 className="title">{domain} Operational Command Center</h1>
      <p className="subtitle">Real-time macro-level snapshot of active crisis regions and supply vectors.</p>

      {/* KPI Stats */}
      <motion.div className="grid-4 mt-4" variants={containerVariants} initial="hidden" animate="show">
        <motion.div className="glass-panel" variants={itemVariants}>
          <div style={{display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px'}}>
            <div style={{background: 'rgba(6, 182, 212, 0.2)', padding: '10px', borderRadius: '50%'}}>
              <Package color="#06b6d4" size={24} />
            </div>
            <h3 style={{margin: 0, fontSize: '1.1rem', color: '#cbd5e1'}}>Total Global Target Payload</h3>
          </div>
          <p style={{fontSize: '2.4rem', fontWeight: '800', margin: 0, color: '#fff'}}>
            {data.total_demand.toLocaleString()}
          </p>
        </motion.div>
        
        <motion.div className="glass-panel" variants={itemVariants}>
          <div style={{display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px'}}>
            <div style={{background: 'rgba(16, 185, 129, 0.2)', padding: '10px', borderRadius: '50%'}}>
              <ShieldCheck color="#10b981" size={24} />
            </div>
            <h3 style={{margin: 0, fontSize: '1.1rem', color: '#cbd5e1'}}>Average {data.indicator_name || "Vulnerability"} Indicator</h3>
          </div>
          <p style={{fontSize: '2.4rem', fontWeight: '800', margin: 0, color: '#fff'}}>
             {data.avg_vulnerability}
          </p>
        </motion.div>

        <motion.div className="glass-panel" variants={itemVariants}>
          <div style={{display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px'}}>
            <div style={{background: 'rgba(239, 68, 68, 0.2)', padding: '10px', borderRadius: '50%'}}>
              <ShieldAlert color="#ef4444" size={24} />
            </div>
            <h3 style={{margin: 0, fontSize: '1.1rem', color: '#cbd5e1'}}>High Risk Regions</h3>
          </div>
          <p style={{fontSize: '2.4rem', fontWeight: '800', margin: 0, color: '#fff'}}>
            {data.high_risk_regions}
          </p>
        </motion.div>
        
        <motion.div className="glass-panel" variants={itemVariants}>
          <div style={{display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px'}}>
            <div style={{background: 'rgba(139, 92, 246, 0.2)', padding: '10px', borderRadius: '50%'}}>
              <Users color="#8b5cf6" size={24} />
            </div>
            <h3 style={{margin: 0, fontSize: '1.1rem', color: '#cbd5e1'}}>Total Tracked Nodes</h3>
          </div>
          <p style={{fontSize: '2.4rem', fontWeight: '800', margin: 0, color: '#fff'}}>
            {data.region_count}
          </p>
        </motion.div>
      </motion.div>

      {Array.isArray(data.domain_kpis) && data.domain_kpis.length > 0 && (
        <motion.div className="grid-3 mt-4" variants={containerVariants} initial="hidden" animate="show">
          {data.domain_kpis.map((kpi, idx) => (
            <motion.div key={idx} className="glass-panel" variants={itemVariants}>
              <p style={{ color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em', fontSize: '0.74rem', marginBottom: '10px' }}>
                Domain KPI
              </p>
              <h3 style={{ margin: 0, fontSize: '1rem', color: '#cbd5e1' }}>{kpi.label}</h3>
              <p style={{ fontSize: '2rem', fontWeight: '800', margin: '10px 0 0 0', color: '#f8fafc' }}>
                {kpi.value}
                <span style={{ fontSize: '0.9rem', marginLeft: '8px', color: '#7dd3fc' }}>{kpi.unit}</span>
              </p>
            </motion.div>
          ))}
        </motion.div>
      )}

      {/* Charts */}
      <motion.div 
        className="grid-2 mt-4"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3, duration: 0.5 }}
      >
        <div className="glass-panel chart-container">
          <h3 style={{marginBottom: '20px', fontSize: '1.2rem', color: '#fff'}}>K-Means K=4 Demand Density</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={clusterData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
              <XAxis dataKey="name" stroke="#94a3b8" />
              <YAxis stroke="#94a3b8" />
              <Tooltip 
                contentStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', border: '1px solid #334155', borderRadius: '8px' }}
                itemStyle={{ color: '#06b6d4' }}
              />
              <Bar dataKey="demand" fill="#06b6d4" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        
        <div className="glass-panel chart-container">
          <h3 style={{marginBottom: '20px', fontSize: '1.2rem', color: '#fff'}}>Volatility Simulation Curve</h3>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={clusterData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
              <XAxis dataKey="name" stroke="#94a3b8" />
              <YAxis stroke="#94a3b8" />
              <Tooltip 
                contentStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', border: '1px solid #334155', borderRadius: '8px' }}
              />
              <Area type="monotone" dataKey="demand" stroke="#8b5cf6" fill="rgba(139, 92, 246, 0.2)" strokeWidth={3} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </motion.div>
    </div>
  );
}

export default Dashboard;
