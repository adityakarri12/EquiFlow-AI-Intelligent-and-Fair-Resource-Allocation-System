import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as PieTooltip, Legend } from 'recharts';
import { ClipboardList, DownloadCloud, Info, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { motion } from 'framer-motion';

function Analytics({ domain }) {
  const [data, setData] = useState(null);

  const domainCopy = {
    DISASTER: {
      title: 'Disaster Analytics and Reporting',
      subtitle: 'Audit regional risk clusters and logistics readiness for relief operations.'
    },
    HEALTHCARE: {
      title: 'Healthcare Analytics and Reporting',
      subtitle: 'Audit treatment-pressure clusters and medical logistics readiness.'
    },
    FOOD: {
      title: 'Food Security Analytics and Reporting',
      subtitle: 'Audit hunger-risk clusters and ration logistics performance.'
    }
  };
  const copy = domainCopy[domain] || domainCopy.DISASTER;

  useEffect(() => {
    setData(null);
    axios.get('/api/analytics/overview')
      .then(res => setData(res.data))
      .catch(err => console.error(err));
  }, [domain]);

  const clusterData = Object.keys(data?.cluster_demand || {}).map(key => ({
    name: `Cluster Level ${key}`,
    value: Math.round(data?.cluster_demand?.[key] || 0)
  }));

  const COLORS = ['#06b6d4', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444'];

  const planningItems = useMemo(() => {
    const sorted = [...clusterData].sort((a, b) => b.value - a.value);
    const topClusters = sorted.slice(0, 3);

    return topClusters.map((cluster, index) => {
      const urgency = index === 0 ? 'Critical' : index === 1 ? 'High' : 'Moderate';
      const rationale = domain === 'DISASTER'
        ? `Prioritize rapid relief dispatch and infrastructure support to ${cluster.name}.`
        : domain === 'HEALTHCARE'
          ? `Increase medical inventory and staff surge buffers for ${cluster.name}.`
          : `Increase ration routing frequency and cold-chain stabilization for ${cluster.name}.`;

      return {
        id: cluster.name,
        urgency,
        projectedLoad: cluster.value,
        rationale,
      };
    });
  }, [clusterData, domain]);

  if (!data) return <div style={{color: '#06b6d4', fontSize: '1.5rem', textAlign: 'center', marginTop: '50px'}} className="pulse-anim">Aggregating Logistical History...</div>;

  const exportAnalyticsSnapshot = () => {
    const rows = [
      ['domain', domain],
      ['total_demand', data.total_demand],
      ['avg_indicator', data.avg_vulnerability],
      ['high_risk_regions', data.high_risk_regions],
      ['region_count', data.region_count],
      [],
      ['cluster', 'demand'],
      ...clusterData.map((c) => [c.name, c.value]),
      [],
      ['kpi_label', 'kpi_value', 'kpi_unit'],
      ...(data.domain_kpis || []).map((kpi) => [kpi.label, kpi.value, kpi.unit]),
    ];

    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `equiflow_${domain.toLowerCase()}_analytics_snapshot.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <motion.div initial={{opacity:0}} animate={{opacity:1}}>
      <h1 className="title">{copy.title}</h1>
      <p className="subtitle">{copy.subtitle}</p>
      
      <div className="info-box">
        <Info color="#8b5cf6" size={24} style={{flexShrink: 0}} />
        <div>
          <strong style={{color: '#fff', fontSize: '1.05rem'}}>Why K-Means Clusters?</strong>
          <p className="info-text" style={{marginTop: '4px'}}>
            We group regions automatically into clusters (Level 0 through 3). Instead of treating every settlement uniquely when planning macro-logistics, the AI clusters regions that have identical vulnerability profiles and historical demands. This allows rapid macro-planning before micro-allocation.
          </p>
        </div>
      </div>

      {Array.isArray(data.domain_kpis) && data.domain_kpis.length > 0 && (
        <div className="grid-3 mb-4">
          {data.domain_kpis.map((kpi, idx) => (
            <div key={idx} className="glass-panel">
              <p style={{ color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em', fontSize: '0.74rem', marginBottom: '8px' }}>
                Domain Insight
              </p>
              <p style={{ margin: 0, color: '#cbd5e1', fontWeight: 700 }}>{kpi.label}</p>
              <p style={{ margin: '8px 0 0 0', color: '#f8fafc', fontWeight: 800, fontSize: '1.8rem' }}>
                {kpi.value}
                <span style={{ marginLeft: '8px', color: '#7dd3fc', fontSize: '0.9rem' }}>{kpi.unit}</span>
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="grid-2">
        <motion.div className="glass-panel" whileHover={{boxShadow: '0 12px 40px rgba(6, 182, 212, 0.15)'}}>
          <h3 style={{marginBottom: '20px', fontSize: '1.4rem'}}>Demand Proportion by Group</h3>
          <div style={{height: '350px'}}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={clusterData}
                  cx="50%"
                  cy="50%"
                  innerRadius={70}
                  outerRadius={120}
                  paddingAngle={6}
                  dataKey="value"
                  stroke="none"
                >
                  {clusterData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <PieTooltip contentStyle={{backgroundColor: '#09090b', border: '1px solid #06b6d4', borderRadius: '8px'}} />
                <Legend verticalAlign="bottom" height={36}/>
              </PieChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
        
        <motion.div className="glass-panel" style={{display: 'flex', flexDirection: 'column', gap: '20px'}}>
          <h3 style={{display: 'flex', alignItems: 'center', gap: '12px', fontSize: '1.4rem'}}> 
            <ClipboardList color="#10b981" /> Allocation Action Planner
          </h3>
          <p style={{color: '#a1a1aa', fontSize: '0.95rem', lineHeight: '1.6'}}>
            Live recommendation engine from current analytics state. It highlights highest-load clusters and gives domain-specific action guidance.
          </p>
          
          <div style={{display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '10px'}}>
            {planningItems.map((plan, i) => (
              <motion.div 
                whileHover={{scale: 1.02, backgroundColor: 'rgba(255,255,255,0.08)'}}
                key={i} style={{background: 'rgba(0,0,0,0.3)', padding: '20px', borderRadius: '12px', border: `1px solid rgba(255,255,255,0.05)`, borderLeft: `4px solid ${plan.urgency === 'Critical' ? '#ef4444' : plan.urgency === 'High' ? '#f59e0b' : '#06b6d4'}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}
              >
                <div>
                  <div style={{fontWeight: '800', color: '#fff', fontSize: '1.1rem'}}>{plan.id}</div>
                  <div style={{fontSize: '0.85rem', color: '#cbd5e1', marginTop: '4px'}}>{plan.rationale}</div>
                </div>
                <div style={{textAlign: 'right'}}>
                  <div style={{fontSize: '0.8rem', color: '#94a3b8'}}>Projected Load</div>
                  <div style={{fontWeight: '800', color: '#f8fafc'}}>{plan.projectedLoad.toLocaleString()}</div>
                  <div style={{fontSize: '0.78rem', color: plan.urgency === 'Critical' ? '#fca5a5' : '#93c5fd', marginTop: '3px'}}>{plan.urgency}</div>
                </div>
              </motion.div>
            ))}

            <div style={{display: 'flex', gap: '12px', marginTop: '4px'}}>
              <motion.button
                className="glow-btn"
                style={{padding: '10px 16px', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '8px'}}
                whileHover={{scale: 1.02}}
                onClick={exportAnalyticsSnapshot}
              >
                <DownloadCloud size={16} /> Export Analytics Snapshot (CSV)
              </motion.button>
              <div style={{display: 'inline-flex', alignItems: 'center', gap: '8px', color: '#a1a1aa', fontSize: '0.8rem'}}>
                {planningItems[0]?.urgency === 'Critical' ? <AlertTriangle size={14} color="#ef4444" /> : <CheckCircle2 size={14} color="#10b981" />}
                Auto-generated from current domain matrix
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}

export default Analytics;
